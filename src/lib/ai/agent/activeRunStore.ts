import {
  runAgentOrchestrator,
  type AgentRunParams,
  type AgentSSEEvent,
} from './orchestrator';

export type ActiveRunStatus = 'running' | 'completed' | 'failed' | 'cancelled';

export interface ActiveRunRecord {
  requestId: string;
  workspaceId: string;
  conversationId: string;
  status: ActiveRunStatus;
  events: AgentSSEEvent[];
  latestSeq: number;
  partialContent: string;
  error?: string;
  abortController: AbortController;
  subscribers: Set<(event: AgentSSEEvent) => void>;
  startedAt: number;
  updatedAt: number;
}

const MAX_BUFFERED_EVENTS = 15_000;
const RUN_RETENTION_MS = 15 * 60 * 1000;

function getRunMap(): Map<string, ActiveRunRecord> {
  const g = globalThis as unknown as { __dociumActiveAgentRuns?: Map<string, ActiveRunRecord> };
  if (!g.__dociumActiveAgentRuns) {
    g.__dociumActiveAgentRuns = new Map<string, ActiveRunRecord>();
  }
  return g.__dociumActiveAgentRuns;
}

function pruneExpiredRuns(): void {
  const map = getRunMap();
  const now = Date.now();
  for (const [id, rec] of map.entries()) {
    if (rec.status !== 'running' && now - rec.updatedAt > RUN_RETENTION_MS) {
      map.delete(id);
    }
  }
}

export function getActiveRun(requestId?: string | null): ActiveRunRecord | null {
  if (!requestId) return null;
  return getRunMap().get(requestId) || null;
}

export function getLatestRunForConversation(conversationId?: string | null): ActiveRunRecord | null {
  if (!conversationId) return null;
  let latest: ActiveRunRecord | null = null;
  for (const rec of getRunMap().values()) {
    if (rec.conversationId === conversationId) {
      if (!latest || rec.startedAt > latest.startedAt) {
        latest = rec;
      }
    }
  }
  return latest;
}

export function cancelActiveRun(requestId?: string | null): boolean {
  const rec = getActiveRun(requestId);
  if (!rec) return false;
  if (rec.status === 'running') {
    rec.status = 'cancelled';
    rec.updatedAt = Date.now();
    try {
      rec.abortController.abort('User cancelled generation');
    } catch {
      // ignore
    }
    const cancelEvt: AgentSSEEvent = {
      type: 'task_cancelled',
      taskId: rec.requestId,
      seq: rec.latestSeq + 1,
      requestId: rec.requestId,
      conversationId: rec.conversationId,
    };
    rec.latestSeq = cancelEvt.seq!;
    rec.events.push(cancelEvt);
    for (const sub of rec.subscribers) {
      try {
        sub(cancelEvt);
      } catch {
        // ignore subscriber error
      }
    }
  }
  return true;
}

export function startTrackedAgentRun(params: Omit<AgentRunParams, 'signal'>): ActiveRunRecord {
  pruneExpiredRuns();
  const map = getRunMap();
  const requestId = params.requestId || `req-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
  const conversationId = params.conversationId || `conv-${params.workspaceId}-1`;

  const abortController = new AbortController();
  const rec: ActiveRunRecord = {
    requestId,
    workspaceId: params.workspaceId,
    conversationId,
    status: 'running',
    events: [],
    latestSeq: 0,
    partialContent: '',
    abortController,
    subscribers: new Set(),
    startedAt: Date.now(),
    updatedAt: Date.now(),
  };

  map.set(requestId, rec);

  const pushEvent = (rawEvt: AgentSSEEvent) => {
    const seq = typeof rawEvt.seq === 'number' && rawEvt.seq > rec.latestSeq
      ? rawEvt.seq
      : rec.latestSeq + 1;
    rec.latestSeq = seq;
    const evt: AgentSSEEvent = {
      ...rawEvt,
      seq,
      requestId,
      conversationId,
    };

    if (evt.type === 'delta' && evt.text) {
      rec.partialContent += evt.text;
    } else if (evt.type === 'replace_content' && typeof evt.text === 'string') {
      rec.partialContent = evt.text;
    } else if (evt.type === 'error' && evt.message) {
      rec.error = evt.message;
      rec.status = 'failed';
    } else if (evt.type === 'task_cancelled') {
      rec.status = 'cancelled';
    } else if (evt.type === 'done' && rec.status === 'running') {
      rec.status = 'completed';
    }

    rec.updatedAt = Date.now();
    rec.events.push(evt);
    if (rec.events.length > MAX_BUFFERED_EVENTS) {
      rec.events.splice(0, rec.events.length - MAX_BUFFERED_EVENTS);
    }

    for (const sub of rec.subscribers) {
      try {
        sub(evt);
      } catch {
        // ignore closed subscriber
      }
    }
  };

  void (async () => {
    try {
      for await (const event of runAgentOrchestrator({
        ...params,
        requestId,
        conversationId,
        signal: abortController.signal,
      })) {
        pushEvent(event);
      }
      if (rec.status === 'running') {
        rec.status = 'completed';
        pushEvent({
          type: 'done',
          messageId: `msg-${Date.now()}`,
        });
      }
    } catch (err: unknown) {
      const isAbort = abortController.signal.aborted;
      const message = err instanceof Error ? err.message : 'Orchestration error';
      if (isAbort) {
        if (rec.status === 'running') {
          rec.status = 'cancelled';
          pushEvent({ type: 'task_cancelled', taskId: requestId });
        }
      } else {
        rec.status = 'failed';
        rec.error = message;
        pushEvent({ type: 'error', message });
      }
    } finally {
      rec.updatedAt = Date.now();
    }
  })();

  return rec;
}

export function createSSEReplayAndLiveStream(
  rec: ActiveRunRecord,
  afterSeq = 0
): ReadableStream<Uint8Array> {
  const encoder = new TextEncoder();
  let unsubscribe: (() => void) | null = null;
  let closed = false;

  return new ReadableStream<Uint8Array>({
    start(controller) {
      const send = (evt: AgentSSEEvent) => {
        if (closed) return;
        try {
          controller.enqueue(encoder.encode(`data: ${JSON.stringify(evt)}\n\n`));
          if (evt.type === 'done' || evt.type === 'error' || evt.type === 'task_cancelled') {
            closed = true;
            unsubscribe?.();
            controller.close();
          }
        } catch {
          closed = true;
          unsubscribe?.();
        }
      };

      // 1. Replay buffered events newer than afterSeq
      let lastSent = afterSeq;
      for (const evt of rec.events) {
        const s = evt.seq ?? 0;
        if (s > afterSeq) {
          lastSent = s;
          send(evt);
          if (closed) return;
        }
      }

      // 2. If already finished before replay caught a terminal event, close cleanly
      if (rec.status !== 'running') {
        if (!closed) {
          if (rec.status === 'failed' && rec.error) {
            send({ type: 'error', message: rec.error, seq: rec.latestSeq + 1, requestId: rec.requestId, conversationId: rec.conversationId });
          } else if (rec.status === 'cancelled') {
            send({ type: 'task_cancelled', taskId: rec.requestId, seq: rec.latestSeq + 1, requestId: rec.requestId, conversationId: rec.conversationId });
          } else {
            send({ type: 'done', messageId: `msg-${Date.now()}`, seq: rec.latestSeq + 1, requestId: rec.requestId, conversationId: rec.conversationId });
          }
        }
        return;
      }

      // 3. Subscribe for live events with seq > lastSent
      const listener = (evt: AgentSSEEvent) => {
        const s = evt.seq ?? 0;
        if (s > lastSent) {
          lastSent = s;
          send(evt);
        }
      };
      rec.subscribers.add(listener);
      unsubscribe = () => {
        rec.subscribers.delete(listener);
      };
    },
    cancel() {
      // Important: client disconnect/page refresh does NOT cancel the server run!
      closed = true;
      unsubscribe?.();
    },
  });
}

