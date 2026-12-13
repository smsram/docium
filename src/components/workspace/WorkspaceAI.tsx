'use client';

import React, { useState, useRef, useEffect, useCallback, useMemo } from 'react';
import Image from 'next/image';
import { useWorkspaceStore } from '@/lib/store';
import { useShallow } from 'zustand/react/shallow';
import {
  AiChatMessage,
  ResearchSource,
  StructuredContentBlock,
  AgentActivityEvent,
  ProviderId,
  WorkspaceFileRecord,
  ActiveDocumentContext,
  EditorActionResult,
  GeneratedImageMetadata,
  DocumentItem,
} from '@/lib/types';
import {
  isSearchConfiguredInSettings,
  isImageGenConfiguredInSettings,
  resolveConfiguredSearchProvider,
  resolveConfiguredImageGenProvider,
} from '@/lib/ai/capabilityAvailability';
import { AgentSSEEvent } from '@/lib/ai/agent/orchestrator';
import { editorRegistry } from '@/lib/editor/editorRegistry';
import { sheetRegistry } from '@/lib/sheets/sheetRegistry';
import { slideRegistry } from '@/lib/slides/slideRegistry';
import {
  computeSafeAiUndoHtml,
  computeSafeLayoutRevert,
  normalizeHtmlForUndoComparison,
  type UndoableDocumentLayout,
} from '@/lib/editor/safeAiUndo';
import { ChatHeader } from './ai-chat/ChatHeader';
import { ChatEmptyState } from './ai-chat/ChatEmptyState';
import { ChatMessageList } from './ai-chat/ChatMessageList';
import { ChatComposer, ComposerAttachmentItem } from './ai-chat/ChatComposer';
import { SourcesPanel } from './ai-chat/SourcesPanel';
import { ArtifactsPanel, type WorkspaceArtifactItem } from './ai-chat/ArtifactsPanel';
import { ingestSource } from '@/lib/ai/ingestion';
import {
  clearPersistedActiveRun,
  getPersistedActiveRun,
  streamingSessionManager,
  useStreamingStatus,
  type StreamConsumerCallbacks,
} from '@/lib/ai/streamingSession';
import { flushWorkspaceSyncNow } from '@/lib/storage/backendSync';
import { AiAvatar } from './ai-chat/AiAvatar';
import { showAppAlert } from '@/components/ui/AppDialog';
import { Maximize2, X, Send } from 'lucide-react';

function createMessageId(prefix: string): string {
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

function appendBlockDeduplicated(blocks: StructuredContentBlock[], block: StructuredContentBlock): boolean {
  if (block.type === 'image' && block.image?.url) {
    const targetUrl = block.image.url.trim();
    if (blocks.some((b) => b.type === 'image' && b.image?.url?.trim() === targetUrl)) {
      return false;
    }
  } else if (block.type === 'chart' && block.chart) {
    if (
      blocks.some(
        (b) => b.type === 'chart' && b.chart?.title === block.chart?.title && b.chart?.type === block.chart?.type
      )
    ) {
      return false;
    }
  }
  blocks.push(block);
  return true;
}

function formatReadableStreamError(rawMsg: string): string {
  const msg = (rawMsg || '').trim();
  if (!msg) return 'Generation interrupted. Click Continue to resume from where it stopped.';
  if (/failed to fetch|networkerror|load failed|err_connection_refused/i.test(msg)) {
    return 'Could not reach the local Docium server (Failed to fetch). Previous text and searched images are saved — click Continue to resume.';
  }
  return msg;
}

export type { EditorActionResult };

function extractDocLayout(doc?: Partial<DocumentItem> | null): UndoableDocumentLayout {
  if (!doc) return {};
  return {
    title: doc.title,
    pageSize: doc.pageSize,
    orientation: doc.orientation,
    margins: doc.margins,
    marginPreset: doc.marginPreset,
    columns: doc.columns,
    headerText: doc.headerText,
    footerText: doc.footerText,
    headerAlign: doc.headerAlign,
    footerAlign: doc.footerAlign,
    firstPageHeaderText: doc.firstPageHeaderText,
    firstPageFooterText: doc.firstPageFooterText,
    showHeaderLine: doc.showHeaderLine,
    showFooterLine: doc.showFooterLine,
    showPageNumbers: doc.showPageNumbers,
    pageNumberPosition: doc.pageNumberPosition,
    differentFirstPage: doc.differentFirstPage,
    watermarkText: doc.watermarkText,
    pageColor: doc.pageColor,
    pageBorder: doc.pageBorder,
    pageBorderColor: doc.pageBorderColor,
    pageBorderWidth: doc.pageBorderWidth,
    pageBorderOffset: doc.pageBorderOffset,
  };
}

interface WorkspaceAiProps {
  workspaceId: string;
  documentFormat: 'doc' | 'sheet' | 'slide' | 'pdf' | 'chat';
  availableEditorTools?: string[];
  onApplyAction?: (actionType: string, payload: any) => void;
  onApplyEditorAction?: (action: string, payload: Record<string, unknown>) => EditorActionResult | Promise<EditorActionResult> | void;
  getActiveDocumentContext?: () => Partial<ActiveDocumentContext>;
  fullWidth?: boolean;
  hideMinimize?: boolean;
  onToggleHistory?: () => void;
  historyOpen?: boolean;
}

export const WorkspaceAI = React.memo(function WorkspaceAI({
  workspaceId,
  documentFormat,
  fullWidth = false,
  hideMinimize = false,
  onToggleHistory,
  historyOpen = false,
  onApplyAction,
  onApplyEditorAction,
  getActiveDocumentContext,
}: WorkspaceAiProps) {
  const isGeneralChat = workspaceId === 'general' || documentFormat === 'chat';
  const {
    ensureDocumentConversation,
    getActiveConversation,
    getConversationsForDocument,
    setActiveConversation,
    createNewDocumentConversation,
    addMessageToConversation,
    updateMessageInConversation,
    replaceAndTruncateFromMessage,
    truncateConversationFromMessage,
    removeMessageFromConversation,
    setConversationRunStatus,
    setConversationModel,
    renameConversation,
    deleteConversation,
    setConversationScratchpad,
    setConversationToolFlag,
    getDocumentSources,
    addDocumentSource,
    removeDocumentSource,
    documentSources,
    itemSources,
    sources: workspaceSources,
    getAiPanelState,
    updateAiPanelState,
    embeddingConfig,
    providers,
    defaultProvider,
    apiKeys,
    activeModel,
    cloudflareConfig,
    specializedModels,
    integrations,
    updateIntegration,
    disconnectIntegration,
    createDocument,
    updateDocument,
    backendStatus,
    // Subscribe ONLY to slices this chat panel renders (NEVER documents/sheets/slides)
    // so editing the canvas, undo/redo, or saving never re-renders the AI chat panel.
  } = useWorkspaceStore(
    useShallow((s) => ({
      backendStatus: s.backendStatus,
      ensureDocumentConversation: s.ensureDocumentConversation,
      getActiveConversation: s.getActiveConversation,
      getConversationsForDocument: s.getConversationsForDocument,
      setActiveConversation: s.setActiveConversation,
      createNewDocumentConversation: s.createNewDocumentConversation,
      addMessageToConversation: s.addMessageToConversation,
      updateMessageInConversation: s.updateMessageInConversation,
      replaceAndTruncateFromMessage: s.replaceAndTruncateFromMessage,
      truncateConversationFromMessage: s.truncateConversationFromMessage,
      removeMessageFromConversation: s.removeMessageFromConversation,
      setConversationRunStatus: s.setConversationRunStatus,
      setConversationModel: s.setConversationModel,
      renameConversation: s.renameConversation,
      deleteConversation: s.deleteConversation,
      setConversationScratchpad: s.setConversationScratchpad,
      setConversationToolFlag: s.setConversationToolFlag,
      getDocumentSources: s.getDocumentSources,
      addDocumentSource: s.addDocumentSource,
      removeDocumentSource: s.removeDocumentSource,
      documentSources: s.documentSources,
      itemSources: s.itemSources,
      sources: s.sources,
      getAiPanelState: s.getAiPanelState,
      updateAiPanelState: s.updateAiPanelState,
      panelStateForScope: s.aiPanelState?.[workspaceId],
      embeddingConfig: s.embeddingConfig,
      providers: s.providers,
      defaultProvider: s.defaultProvider,
      apiKeys: s.apiKeys,
      activeModel: s.activeModel,
      cloudflareConfig: s.cloudflareConfig,
      specializedModels: s.specializedModels,
      integrations: s.integrations,
      updateIntegration: s.updateIntegration,
      disconnectIntegration: s.disconnectIntegration,
      createDocument: s.createDocument,
      updateDocument: s.updateDocument,
      // Subscribe to active conversation updates for this workspace/general chat
      activeConvScope:
        workspaceId === 'general' ? s.generalConversations : s.documentConversations?.[workspaceId],
      lastSelectedForScope: s.lastSelectedChatId?.[workspaceId],
    }))
  );

  const [input, setInput] = useState('');
  const [editingMessageId, setEditingMessageId] = useState<string | null>(null);
  const [savedDraftBeforeEdit, setSavedDraftBeforeEdit] = useState('');
  const [sourcesOpen, setSourcesOpen] = useState(false);
  const [artifactsOpen, setArtifactsOpen] = useState(false);
  const [composerAttachments, setComposerAttachments] = useState<ComposerAttachmentItem[]>([]);
  const [isUploadingFiles, setIsUploadingFiles] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [isResizing, setIsResizing] = useState(false);
  const [streamingMessageId, setStreamingMessageId] = useState<string | null>(null);

  const fileInputRef = useRef<HTMLInputElement>(null);
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const abortControllerRef = useRef<AbortController | null>(null);
  const triggeredInitialPromptRef = useRef<string | null>(null);
  const resumedSessionKeysRef = useRef<Set<string>>(new Set());
  const isUnmountedRef = useRef(false);
  const inputRef = useRef(input);
  inputRef.current = input;
  const editingMessageIdRef = useRef(editingMessageId);
  editingMessageIdRef.current = editingMessageId;

  // Idempotent initialization of workspace conversation
  useEffect(() => {
    if (workspaceId) {
      ensureDocumentConversation(workspaceId);
    }
  }, [workspaceId, ensureDocumentConversation]);

  // Retrieve active conversation strictly for this workspace
  const activeConversation = getActiveConversation(workspaceId);
  const workspaceConversations = getConversationsForDocument(workspaceId);
  const panelState = getAiPanelState(workspaceId);

  // Subscribe to isolated streaming status (zero re-renders on token deltas)
  const streamStatus = useStreamingStatus(activeConversation?.id);

  const convProviderId = (activeConversation?.selectedProvider || defaultProvider) as ProviderId;
  const currentProviderConfig = providers[convProviderId];
  const convModelId =
    activeConversation?.selectedModel ||
    currentProviderConfig?.selectedModel ||
    activeModel;

  const handleSelectModel = (providerId: ProviderId, modelId: string) => {
    if (activeConversation) {
      setConversationModel(workspaceId, activeConversation.id, providerId, modelId);
    }
  };

  // Active generation status per conversation (isolated from token-by-token state churn)
  const isGenerating =
    streamStatus.isGenerating ||
    activeConversation?.runStatus === 'preparing' ||
    activeConversation?.runStatus === 'executing_tool' ||
    activeConversation?.runStatus === 'generating';

  // Active sources: merge conversation-specific sources and reactive workspace document sources (deduped by id, contentHash, and title+size)
  const wsDocSources = documentSources?.[workspaceId];
  const wsItemSources = itemSources?.[workspaceId];
  const activeSources = React.useMemo(() => {
    const merged: ResearchSource[] = [];
    const byId = new Map<string, number>();
    const byHash = new Map<string, number>();
    const byTitleSize = new Map<string, number>();

    const combined = [
      ...(wsDocSources || []),
      ...(wsItemSources || []),
      ...workspaceSources.filter((s) => s.workspaceId === workspaceId),
      ...(activeConversation?.sources || []),
    ];

    for (const s of combined) {
      if (!s || !s.id) continue;
      const hashKey = s.contentHash ? s.contentHash.toLowerCase() : '';
      const titleKey = s.title ? `${s.title.toLowerCase()}::${(s.fileSize || '').toLowerCase()}` : '';
      const titleOnly = s.title ? s.title.toLowerCase() : '';

      const existingIdx =
        byId.get(s.id) ??
        (hashKey ? byHash.get(hashKey) : undefined) ??
        (titleKey ? byTitleSize.get(titleKey) : undefined) ??
        (titleOnly && !s.fileSize ? byTitleSize.get(`${titleOnly}::`) : undefined);

      if (existingIdx !== undefined) {
        const existing = merged[existingIdx];
        // Prefer richer server-indexed record over lightweight placeholder
        if (!existing.extractedText && s.extractedText) {
          merged[existingIdx] = { ...existing, ...s };
        }
        continue;
      }

      const idx = merged.length;
      merged.push(s);
      byId.set(s.id, idx);
      if (hashKey) byHash.set(hashKey, idx);
      if (titleKey) byTitleSize.set(titleKey, idx);
    }
    return merged;
  }, [activeConversation?.sources, wsDocSources, wsItemSources, workspaceSources, workspaceId]);

  const isSearchConfigured = isSearchConfiguredInSettings(providers);
  const isImageGenConfigured = isImageGenConfiguredInSettings(providers, cloudflareConfig);
  const isGithubConnected = Boolean(integrations?.github?.connected);
  const isGdriveConnected = Boolean(integrations?.gdrive?.connected);

  // Sync integration status on mount so OAuth completions in Settings are reflected cleanly
  useEffect(() => {
    let cancelled = false;
    fetch('/api/integrations/status', { cache: 'no-store' })
      .then((r) => r.json())
      .then((data: { ok?: boolean; integrations?: Record<string, { connected?: boolean; accountLabel?: string; connectedAt?: string }> }) => {
        if (cancelled || !data?.ok || !data.integrations) return;
        for (const id of ['github', 'gdrive'] as const) {
          const srv = data.integrations[id];
          if (!srv) continue;
          const cur = useWorkspaceStore.getState().integrations?.[id];
          if (srv.connected && (!cur?.connected || cur.accountLabel !== srv.accountLabel)) {
            updateIntegration(id, {
              connected: true,
              accountLabel: srv.accountLabel || undefined,
              connectedAt: srv.connectedAt || new Date().toISOString(),
            });
          } else if (!srv.connected && cur?.connected) {
            disconnectIntegration(id);
          }
        }
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [updateIntegration, disconnectIntegration]);

  const sessionToolsKey = `docium:session-tools:${workspaceId || 'global'}`;

  const readSessionTools = useCallback(() => {
    let parsed: Record<string, unknown> | null = null;
    if (typeof window !== 'undefined') {
      try {
        const raw = window.sessionStorage.getItem(sessionToolsKey);
        if (raw) {
          parsed = JSON.parse(raw) as Record<string, unknown>;
        }
      } catch {
        // Ignore storage read errors
      }
    }

    const convSel = activeConversation?.selectedTools;
    const prefSearch =
      typeof convSel?.internetSearch === 'boolean'
        ? convSel.internetSearch
        : typeof parsed?.internetSearch === 'boolean'
          ? parsed.internetSearch
          : true;
    const prefImage =
      typeof convSel?.imageGeneration === 'boolean'
        ? convSel.imageGeneration
        : typeof parsed?.imageGeneration === 'boolean'
          ? parsed.imageGeneration
          : true;
    const prefCharts =
      typeof convSel?.chartsAndData === 'boolean'
        ? convSel.chartsAndData
        : typeof parsed?.chartsAndData === 'boolean'
          ? parsed.chartsAndData
          : true;
    const prefGithub =
      typeof convSel?.github === 'boolean'
        ? convSel.github
        : typeof parsed?.github === 'boolean'
          ? parsed.github
          : true;
    const prefGdrive =
      typeof convSel?.gdrive === 'boolean'
        ? convSel.gdrive
        : typeof parsed?.gdrive === 'boolean'
          ? parsed.gdrive
          : true;

    return {
      internetSearch: isSearchConfigured && prefSearch,
      imageGeneration: isImageGenConfigured && prefImage,
      chartsAndData: prefCharts,
      github: isGithubConnected && prefGithub,
      gdrive: isGdriveConnected && prefGdrive,
    };
  }, [
    sessionToolsKey,
    activeConversation?.selectedTools,
    isSearchConfigured,
    isImageGenConfigured,
    isGithubConnected,
    isGdriveConnected,
  ]);

  // Enabled tools state (re-synced automatically after SQLite backend hydration and settings updates)
  const [enabledTools, setEnabledTools] = useState(readSessionTools);

  useEffect(() => {
    setEnabledTools(readSessionTools());
  }, [readSessionTools]);

  const effectiveEnabledTools = {
    internetSearch: isSearchConfigured && enabledTools.internetSearch,
    imageGeneration: isImageGenConfigured && enabledTools.imageGeneration,
    chartsAndData: enabledTools.chartsAndData,
    github: isGithubConnected && (enabledTools.github ?? true),
    gdrive: isGdriveConnected && (enabledTools.gdrive ?? true),
  };

  // Sync tools when active conversation or workspace changes
  const [prevConversationId, setPrevConversationId] = useState(activeConversation?.id);
  if (prevConversationId !== activeConversation?.id) {
    setPrevConversationId(activeConversation?.id);
    setEnabledTools(readSessionTools());
  }

  const handleToggleTool = (
    toolKey: 'internetSearch' | 'imageGeneration' | 'chartsAndData' | 'github' | 'gdrive',
    val: boolean
  ) => {
    if (toolKey === 'internetSearch' && val && !isSearchConfigured) return;
    if (toolKey === 'imageGeneration' && val && !isImageGenConfigured) return;
    if (toolKey === 'github' && val && !isGithubConnected) return;
    if (toolKey === 'gdrive' && val && !isGdriveConnected) return;

    const next = { ...effectiveEnabledTools, [toolKey]: val };
    setEnabledTools(next);
    if (typeof window !== 'undefined') {
      try {
        const raw = window.sessionStorage.getItem(sessionToolsKey);
        const existing = raw ? (JSON.parse(raw) as Record<string, unknown>) : {};
        // Only record explicit user toggles so other un-toggled tools keep their auto-enabled defaults
        window.sessionStorage.setItem(sessionToolsKey, JSON.stringify({ ...existing, [toolKey]: val }));
      } catch {
        // Ignore storage write errors
      }
    }
    if (activeConversation && workspaceId) {
      setConversationToolFlag(workspaceId, activeConversation.id, toolKey, val);
    }
  };

  // Hand off initial prompt & attached files from Home directly into the chat composer input
  // (never dumping the prompt onto the document/slide canvas or throwing auto-send errors).
  useEffect(() => {
    if (!workspaceId || !activeConversation?.id) return;
    if (triggeredInitialPromptRef.current === workspaceId) return;

    const storeState = useWorkspaceStore.getState();
    const currentItem =
      storeState.documents.find((d) => d.id === workspaceId) ||
      storeState.sheets.find((s) => s.id === workspaceId) ||
      storeState.slides.find((sl) => sl.id === workspaceId);

    const pendingPrompt = currentItem?.initialPrompt?.trim() || '';

    // ONLY the AI-seeded creation flow (initialPrompt) may pre-attach its seed
    // sources into the composer. Workspace sources that exist independently
    // (added earlier, persisted across refreshes) must never be auto-attached —
    // previously any existing sources were force-attached on every refresh
    // while the conversation was still empty.
    if (!pendingPrompt) return;
    if (activeConversation.messages && activeConversation.messages.length > 0) return;

    const preAttachedSources = storeState.getDocumentSources(workspaceId) || [];
    const fallbackAttached = currentItem?.attachedSources || [];
    const initialSources = preAttachedSources.length > 0 ? preAttachedSources : fallbackAttached;
    if (initialSources.length === 0) {
      if (pendingPrompt) {
        triggeredInitialPromptRef.current = workspaceId;
        storeState.updateDocument(workspaceId, { initialPrompt: undefined });
        storeState.updateSpreadsheet(workspaceId, { initialPrompt: undefined });
        storeState.updateSlide(workspaceId, { initialPrompt: undefined });
        setInput(pendingPrompt);
      }
      return;
    }

    triggeredInitialPromptRef.current = workspaceId;

    // Clear initialPrompt from store across all formats so refreshing does not re-populate it
    if (pendingPrompt) {
      if (documentFormat === 'doc') {
        storeState.updateDocument(workspaceId, { initialPrompt: undefined });
      } else if (documentFormat === 'sheet') {
        storeState.updateSpreadsheet(workspaceId, { initialPrompt: undefined });
      } else if (documentFormat === 'slide') {
        storeState.updateSlide(workspaceId, { initialPrompt: undefined });
      }
      setInput(pendingPrompt);
    }

    if (initialSources.length > 0) {
      const seen = new Set<string>();
      const mappedAttachments: ComposerAttachmentItem[] = [];
      for (const s of initialSources) {
        if (!s || !s.id || seen.has(s.id)) continue;
        seen.add(s.id);
        mappedAttachments.push({
          id: s.id,
          name: s.title || 'Attached file',
          size: s.fileSize || '',
          type: s.type || 'txt',
          url: s.sourceUrl,
        });
      }
      if (mappedAttachments.length > 0) {
        setComposerAttachments((prev) => {
          const existingIds = new Set(prev.map((p) => p.id));
          return [...prev, ...mappedAttachments.filter((a) => !existingIds.has(a.id))];
        });
      }
    }

    // Ensure AI panel is docked and ready so the user immediately sees their prompt & attachments in chat
    storeState.updateAiPanelState(workspaceId, { mode: 'docked' });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [workspaceId, activeConversation?.id]);

  // ==========================================
  // SHARED STREAM CALLBACK FACTORY & RECOVERY
  // ==========================================
  const createStreamCallbacks = (opts: {
    targetConversationId: string;
    assistantMessageId: string;
    requestId: string;
    generationStartTime: number;
    accumulatedEvents: AgentActivityEvent[];
    accumulatedBlocks: StructuredContentBlock[];
    accumulatedCitations: Array<{ sourceId: string; sourceTitle: string; page?: number; snippet: string; url?: string }>;
    processedActionIds: Set<string>;
    fallbackContent?: string;
    preUndoHtml?: string;
    preUndoLayout?: UndoableDocumentLayout;
    preUndoSheets?: ReturnType<typeof useWorkspaceStore.getState>['sheets'][number]['sheets'];
    preUndoSlides?: ReturnType<typeof useWorkspaceStore.getState>['slides'][number]['slides'];
  }): StreamConsumerCallbacks => {
    const {
      targetConversationId,
      assistantMessageId,
      requestId,
      generationStartTime,
      accumulatedEvents,
      accumulatedBlocks,
      accumulatedCitations,
      processedActionIds,
      fallbackContent = '',
      preUndoHtml,
      preUndoLayout,
      preUndoSheets,
      preUndoSlides,
    } = opts;

    let checkpointTimer: ReturnType<typeof setTimeout> | null = null;
    let lastCheckpointAt = 0;

    const flushCheckpointToStore = () => {
      if (checkpointTimer) {
        clearTimeout(checkpointTimer);
        checkpointTimer = null;
      }
      lastCheckpointAt = Date.now();
      const snap = streamingSessionManager.getSession(targetConversationId);
      const partialText = (snap?.content ?? fallbackContent).trimEnd();
      const mergedBlocks = [...accumulatedBlocks];
      if (snap?.blocks) {
        for (const blk of snap.blocks) appendBlockDeduplicated(mergedBlocks, blk);
      }
      updateMessageInConversation(workspaceId, targetConversationId, assistantMessageId, {
        content: partialText,
        activityEvents: [...accumulatedEvents],
        contentBlocks: mergedBlocks,
        citations: [...accumulatedCitations],
      });
    };

    const scheduleCheckpointPersist = (immediate = false) => {
      if (immediate) {
        flushCheckpointToStore();
        return;
      }
      const elapsed = Date.now() - lastCheckpointAt;
      if (elapsed >= 650) {
        flushCheckpointToStore();
        return;
      }
      if (!checkpointTimer) {
        checkpointTimer = setTimeout(flushCheckpointToStore, Math.max(120, 650 - elapsed));
      }
    };

    return {
      onDelta: () => {
        scheduleCheckpointPersist(false);
      },
      onReplaceContent: () => {
        scheduleCheckpointPersist(false);
      },
      onActivity: (evt) => {
        const existingIdx = accumulatedEvents.findIndex(
          (e) => (evt.id && e.id === evt.id) || (evt.stepId && e.stepId === evt.stepId)
        );
        if (existingIdx !== -1) {
          const prev = accumulatedEvents[existingIdx];
          const mergedUpdates = [...(prev.updates || [])];
          if (evt.updates && evt.updates.length > 0) {
            for (const u of evt.updates) {
              const uTrim = (u.content || '').trim();
              const uIdx = mergedUpdates.findIndex(
                (x) => x.id === u.id || (uTrim && (x.content || '').trim() === uTrim)
              );
              if (uIdx !== -1) {
                mergedUpdates[uIdx] = { ...mergedUpdates[uIdx], ...u };
              } else {
                mergedUpdates.push(u);
              }
            }
            mergedUpdates.sort((a, b) => a.sequence - b.sequence);
          }
          accumulatedEvents[existingIdx] = {
            ...prev,
            ...evt,
            updates: mergedUpdates.length > 0 ? mergedUpdates : prev.updates,
          };
        } else {
          accumulatedEvents.push(evt);
        }
      },
      onWorkingProgressUpdate: (stepId, update) => {
        const existingIdx = accumulatedEvents.findIndex(
          (e) => (stepId && e.id === stepId) || (stepId && e.stepId === stepId)
        );
        if (existingIdx !== -1) {
          const prev = accumulatedEvents[existingIdx];
          const mergedUpdates = [...(prev.updates || [])];
          const uTrim = (update.content || '').trim();
          const uIdx = mergedUpdates.findIndex(
            (x) => x.id === update.id || (uTrim && (x.content || '').trim() === uTrim)
          );
          if (uIdx !== -1) {
            mergedUpdates[uIdx] = update;
          } else {
            mergedUpdates.push(update);
          }
          mergedUpdates.sort((a, b) => a.sequence - b.sequence);
          accumulatedEvents[existingIdx] = {
            ...prev,
            updates: mergedUpdates,
            safeSummary: update.content || prev.safeSummary,
          };
        }
      },
      onFinalResponseStarted: () => {
        for (let i = 0; i < accumulatedEvents.length; i++) {
          if (accumulatedEvents[i].status === 'running') {
            accumulatedEvents[i] = {
              ...accumulatedEvents[i],
              status: 'completed',
              safeSummary: accumulatedEvents[i].safeSummary || 'Completed',
            };
          }
        }
      },
      onBlock: (block) => {
        if (appendBlockDeduplicated(accumulatedBlocks, block)) {
          scheduleCheckpointPersist(true);
        }
      },
      onCitation: (citation) => {
        const key = citation.url
          ? `url:${citation.url}`
          : `src:${(citation.sourceId || citation.sourceTitle || '').toLowerCase()}`;
        const existingIdx = accumulatedCitations.findIndex((c) => {
          const cKey = c.url
            ? `url:${c.url}`
            : `src:${(c.sourceId || c.sourceTitle || '').toLowerCase()}`;
          return cKey === key;
        });
        if (existingIdx === -1) {
          accumulatedCitations.push(citation);
        } else if (citation.page && !accumulatedCitations[existingIdx].page) {
          accumulatedCitations[existingIdx] = {
            ...accumulatedCitations[existingIdx],
            page: citation.page,
          };
        }
      },
      onStatus: (status) => {
        setConversationRunStatus(workspaceId, targetConversationId, status);
      },
      onScratchpad: (notes) => {
        setConversationScratchpad(workspaceId, targetConversationId, notes);
      },
      onFileOp: (op) => {
        if (op.operation === 'update') {
          updateDocument(op.itemId, {
            title: op.title,
            content: op.content,
            updatedAt: new Date().toISOString(),
          });
          if (op.itemId === workspaceId && onApplyAction) {
            onApplyAction('insert_doc', op.content);
          }
        } else if (op.operation === 'create') {
          createDocument('doc', op.title, op.content);
        }
      },
      onEditorAction: async (event) => {
        const actionKey = event.actionId || `${event.action}-${JSON.stringify(event.payload)}`;
        if (processedActionIds.has(actionKey)) {
          return;
        }
        processedActionIds.add(actionKey);

        let actionResult: EditorActionResult | undefined;
        if (onApplyEditorAction) {
          const res = await onApplyEditorAction(event.action, event.payload);
          if (res) actionResult = res;
        }

        if (!actionResult) {
          const targetDoc = (event.payload?.documentId as string) || workspaceId;
          const regResult = await editorRegistry.executeAction(
            event.action,
            event.payload,
            targetDoc,
            (id, updates) => {
              updateDocument(id, updates);
            }
          );
          if (regResult) {
            actionResult = regResult;
          }
        }

        if (!actionResult && onApplyAction) {
          onApplyAction(event.action, event.payload as any);
        }

        if (actionResult) {
          const actId = `act-edit-${event.actionId || Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
          const act: AgentActivityEvent = actionResult.success
            ? {
                id: actId,
                eventType: 'editor_action_verified',
                label: 'Verifying the changes',
                status: 'completed',
                safeSummary: actionResult.summary || 'The document changes have been verified and applied to the active page.',
                timestamp: new Date().toISOString(),
              }
            : {
                id: actId,
                eventType: 'editor_action_failed',
                label: 'Verifying the changes',
                status: 'failed',
                safeSummary: actionResult.error || 'Failed to apply document changes.',
                timestamp: new Date().toISOString(),
              };

          const existingIdx = accumulatedEvents.findIndex(
            (e) => (event.actionId && e.id === event.actionId) || e.id === actId
          );
          if (existingIdx !== -1) {
            accumulatedEvents[existingIdx] = act;
          } else {
            accumulatedEvents.push(act);
          }

          if (!actionResult.success) {
            const failNotice = `\n\n> ⚠️ **Document Edit Failed**: ${actionResult.error || 'Failed to modify document'}`;
            const currentSessionContent = streamingSessionManager.getSnapshot(targetConversationId).content;
            if (!currentSessionContent.includes(failNotice)) {
              streamingSessionManager.appendDelta(targetConversationId, requestId, failNotice);
            }
          }

          streamingSessionManager.upsertActivityEvent(targetConversationId, requestId, act);
        }
      },
      onDone: async (finalContent) => {
        if (checkpointTimer) {
          clearTimeout(checkpointTimer);
          checkpointTimer = null;
        }
        const hasCompletedToolsOrActions =
          accumulatedBlocks.length > 0 ||
          accumulatedEvents.some(
            (e) =>
              e.status === 'completed' &&
              e.eventType !== 'phase'
          );

        let contentToCommit = finalContent;
        if (!contentToCommit.trim() && hasCompletedToolsOrActions) {
          const isDocEdit = accumulatedEvents.some(
            (e) =>
              e.eventType.startsWith('editor_action') ||
              e.eventType.startsWith('file_op') ||
              e.label.toLowerCase().includes('document') ||
              e.label.toLowerCase().includes('file')
          );
          contentToCommit = isDocEdit
            ? 'Applied updates directly to the active document.'
            : 'Completed the requested operations.';
        }

        const finalEvents = accumulatedEvents.map((e) =>
          e.status === 'running' ? { ...e, status: 'completed' as const, safeSummary: e.safeSummary || 'Completed' } : e
        );

        let documentUndoPayload: AiChatMessage['documentUndo'] | undefined = undefined;
        if (documentFormat === 'doc' && preUndoHtml !== undefined) {
          const livePostStoreDoc = useWorkspaceStore.getState().documents.find((d) => d.id === workspaceId);
          const livePostEditor = editorRegistry.getEditor(workspaceId);
          const postUndoHtml =
            livePostEditor && !livePostEditor.isDestroyed
              ? livePostEditor.getHTML()
              : livePostStoreDoc?.content || preUndoHtml;
          const postUndoLayout = livePostStoreDoc ? extractDocLayout(livePostStoreDoc) : undefined;
          const htmlChanged =
            normalizeHtmlForUndoComparison(postUndoHtml) !==
            normalizeHtmlForUndoComparison(preUndoHtml);
          const layoutChanged =
            Boolean(preUndoLayout && postUndoLayout) &&
            JSON.stringify(preUndoLayout) !== JSON.stringify(postUndoLayout);
          if (htmlChanged || layoutChanged) {
            documentUndoPayload = {
              documentId: workspaceId,
              preHtml: preUndoHtml,
              postHtml: postUndoHtml,
              preLayout: preUndoLayout as Record<string, unknown> | undefined,
              postLayout: postUndoLayout as Record<string, unknown> | undefined,
            };
          }
        }

        let sheetUndoPayload: AiChatMessage['sheetUndo'] | undefined = undefined;
        if (documentFormat === 'sheet' && preUndoSheets) {
          const livePostSheet = useWorkspaceStore.getState().sheets.find((s) => s.id === workspaceId);
          if (livePostSheet && livePostSheet.sheets !== preUndoSheets) {
            sheetUndoPayload = {
              sheetDocId: workspaceId,
              preSheets: preUndoSheets,
              postSheets: livePostSheet.sheets,
              activeSheetId: livePostSheet.activeSheetId,
            };
          }
        }

        let slideUndoPayload: AiChatMessage['slideUndo'] | undefined = undefined;
        if (documentFormat === 'slide' && preUndoSlides) {
          const livePostSlide = useWorkspaceStore.getState().slides.find((sl) => sl.id === workspaceId);
          if (livePostSlide && livePostSlide.slides !== preUndoSlides) {
            slideUndoPayload = {
              slideDocId: workspaceId,
              preSlides: preUndoSlides,
              postSlides: livePostSlide.slides,
            };
          }
        }

        setConversationRunStatus(workspaceId, targetConversationId, 'completed');
        updateMessageInConversation(workspaceId, targetConversationId, assistantMessageId, {
          content: contentToCommit,
          status: 'completed',
          runStatus: 'completed',
          error: undefined,
          activityEvents: finalEvents,
          contentBlocks: accumulatedBlocks,
          citations: accumulatedCitations,
          ...(documentUndoPayload ? { documentUndo: documentUndoPayload } : {}),
          ...(sheetUndoPayload ? { sheetUndo: sheetUndoPayload } : {}),
          ...(slideUndoPayload ? { slideUndo: slideUndoPayload } : {}),
          generationStartTime,
          generationEndTime: Date.now(),
        });
        void flushWorkspaceSyncNow(false);
      },
      onError: async (errorMsg) => {
        if (checkpointTimer) {
          clearTimeout(checkpointTimer);
          checkpointTimer = null;
        }
        const friendlyError = formatReadableStreamError(errorMsg);
        const finalEvents = accumulatedEvents.map((e) =>
          e.status === 'running' ? { ...e, status: 'failed' as const, safeSummary: friendlyError } : e
        );
        const snap = streamingSessionManager.getSnapshot(targetConversationId);
        const mergedBlocks = [...accumulatedBlocks];
        for (const blk of snap.blocks || []) appendBlockDeduplicated(mergedBlocks, blk);
        const preservedContent = (snap.content || fallbackContent || '').trimEnd();
        setConversationRunStatus(workspaceId, targetConversationId, 'failed');
        updateMessageInConversation(workspaceId, targetConversationId, assistantMessageId, {
          content: preservedContent,
          status: 'failed',
          runStatus: 'failed',
          error: friendlyError,
          activityEvents: finalEvents,
          contentBlocks: mergedBlocks,
          citations: accumulatedCitations,
          generationEndTime: Date.now(),
        });
        void flushWorkspaceSyncNow(false);
      },
    };
  };

  // Auto-reconnect/continue active AI response after a page refresh
  useEffect(() => {
    if (backendStatus !== 'ready' || !activeConversation) return;
    const convId = activeConversation.id;
    if (streamingSessionManager.isGenerating(convId)) return;

    const persisted = getPersistedActiveRun(convId);
    const pendingAssistant = [...(activeConversation.messages || [])]
      .reverse()
      .find(
        (m) =>
          m.role === 'assistant' &&
          (m.runStatus === 'preparing' ||
            m.runStatus === 'generating' ||
            m.runStatus === 'executing_tool' ||
            (persisted && m.id === persisted.assistantMessageId))
      );

    if (!pendingAssistant && !persisted) return;
    const assistantMsgId = persisted?.assistantMessageId || pendingAssistant?.id;
    if (!assistantMsgId) return;

    const resumeKey = `${convId}:${assistantMsgId}:${persisted?.requestId || 'conv'}`;
    if (resumedSessionKeysRef.current.has(resumeKey)) return;
    resumedSessionKeysRef.current.add(resumeKey);

    let cancelled = false;
    void (async () => {
      try {
        const probeQs = new URLSearchParams({ probe: '1', conversationId: convId });
        if (persisted?.requestId) probeQs.set('requestId', persisted.requestId);
        const probeRes = await fetch(`/api/ai/agent?${probeQs.toString()}`, { cache: 'no-store' });
        if (cancelled) return;

        if (!probeRes.ok) {
          clearPersistedActiveRun(convId);
          return;
        }

        const probeJson = (await probeRes.json()) as {
          ok?: boolean;
          found?: boolean;
          requestId?: string;
          status?: string;
        };

        if (!probeJson.found || !probeJson.requestId) {
          clearPersistedActiveRun(convId);
          if (
            pendingAssistant &&
            (pendingAssistant.runStatus === 'preparing' ||
              pendingAssistant.runStatus === 'generating' ||
              pendingAssistant.runStatus === 'executing_tool')
          ) {
            setConversationRunStatus(workspaceId, convId, 'failed');
            updateMessageInConversation(workspaceId, convId, pendingAssistant.id, {
              runStatus: 'failed',
              status: 'failed',
              error: 'Response was interrupted during page reload. Click Continue to proceed from where it stopped.',
              generationEndTime: Date.now(),
            });
          }
          return;
        }

        const abortController = new AbortController();
        abortControllerRef.current = abortController;
        const genStart = pendingAssistant?.generationStartTime || Date.now();
        const { requestId } = streamingSessionManager.startSession({
          workspaceId,
          conversationId: convId,
          assistantMessageId: assistantMsgId,
          abortController,
          requestId: probeJson.requestId,
          initialEvents: pendingAssistant?.activityEvents || [],
        });

        streamingSessionManager.setConnectionNotice(convId, requestId, {
          kind: 'reconnecting',
          message: 'Reconnecting to response...',
        });
        setStreamingMessageId(assistantMsgId);

        const streamRes = await fetch(
          `/api/ai/agent?requestId=${encodeURIComponent(requestId)}&afterSeq=0`,
          { method: 'GET', cache: 'no-store', signal: abortController.signal }
        );
        if (!streamRes.ok || !streamRes.body) {
          throw new Error(`Unable to reconnect to response (HTTP ${streamRes.status})`);
        }

        const accumulatedEvents: AgentActivityEvent[] = [...(pendingAssistant?.activityEvents || [])];
        const accumulatedBlocks: StructuredContentBlock[] = [...(pendingAssistant?.contentBlocks || [])];
        const accumulatedCitations: Array<{ sourceId: string; sourceTitle: string; page?: number; snippet: string; url?: string }> = [...(pendingAssistant?.citations || [])];
        const processedActionIds = new Set<string>();

        await streamingSessionManager.consumeResponseStream({
          conversationId: convId,
          requestId,
          response: streamRes,
          callbacks: createStreamCallbacks({
            targetConversationId: convId,
            assistantMessageId: assistantMsgId,
            requestId,
            generationStartTime: genStart,
            accumulatedEvents,
            accumulatedBlocks,
            accumulatedCitations,
            processedActionIds,
            fallbackContent: pendingAssistant?.content || '',
          }),
        });
      } catch (err: unknown) {
        if (cancelled) return;
        const errMsg = err instanceof Error ? err.message : 'Unable to reconnect to response';
        clearPersistedActiveRun(convId);
        setConversationRunStatus(workspaceId, convId, 'failed');
        updateMessageInConversation(workspaceId, convId, assistantMsgId, {
          status: 'failed',
          runStatus: 'failed',
          error: errMsg,
          generationEndTime: Date.now(),
        });
      } finally {
        if (!cancelled) {
          abortControllerRef.current = null;
          setStreamingMessageId(null);
        }
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [backendStatus, activeConversation?.id]);

  // ==========================================
  // SEND MESSAGE & ORCHESTRATION STREAMING
  // ==========================================
  const executeAssistantTurn = async (params: {
    promptText: string;
    targetConversationId: string;
    currentAttachments: Array<{ id?: string; name: string; size?: string; type: string; url?: string }>;
    conversationHistoryOverride?: AiChatMessage[];
    resumeAssistantMessage?: AiChatMessage;
  }) => {
    const {
      promptText,
      targetConversationId,
      currentAttachments,
      conversationHistoryOverride,
      resumeAssistantMessage,
    } = params;

    const priorContent = (resumeAssistantMessage?.content || '').trimEnd();
    const priorBlocks = [...(resumeAssistantMessage?.contentBlocks || [])];
    const priorCitations = [...(resumeAssistantMessage?.citations || [])];
    const priorEvents: AgentActivityEvent[] = (resumeAssistantMessage?.activityEvents || []).map((e) =>
      e.status === 'running' || e.status === 'failed'
        ? { ...e, status: 'completed' as const, safeSummary: e.safeSummary || 'Previous step saved' }
        : e
    );

    const initPrepareEvent: AgentActivityEvent = {
      id: createMessageId('act-init'),
      eventType: 'preparing_response',
      label: 'Preparing response',
      status: 'running',
      safeSummary: resumeAssistantMessage ? 'Resuming from where it stopped' : 'Analyzing request',
      timestamp: new Date().toISOString(),
    };

    const assistantMessageId = resumeAssistantMessage?.id || createMessageId('msg-assistant');
    const generationStartTime = resumeAssistantMessage?.generationStartTime || Date.now();
    const initialEvents = [...priorEvents, initPrepareEvent];

    if (resumeAssistantMessage) {
      updateMessageInConversation(workspaceId, targetConversationId, assistantMessageId, {
        content: priorContent,
        status: 'streaming',
        runStatus: 'preparing',
        error: undefined,
        activityEvents: initialEvents,
        contentBlocks: priorBlocks,
        citations: priorCitations,
      });
    } else {
      const assistantPlaceholder: AiChatMessage = {
        id: assistantMessageId,
        role: 'assistant',
        content: '',
        timestamp: new Date().toISOString(),
        runStatus: 'preparing',
        activityEvents: initialEvents,
        contentBlocks: [],
        citations: [],
        generationStartTime,
      };
      addMessageToConversation(workspaceId, targetConversationId, assistantPlaceholder);
    }

    setConversationRunStatus(workspaceId, targetConversationId, 'preparing');
    setStreamingMessageId(assistantMessageId);

    const abortController = new AbortController();
    abortControllerRef.current = abortController;

    const { requestId } = streamingSessionManager.startSession({
      workspaceId,
      conversationId: targetConversationId,
      assistantMessageId,
      abortController,
      initialContent: priorContent ? `${priorContent}\n\n` : '',
      initialEvents,
      initialBlocks: priorBlocks,
      initialCitations: priorCitations,
    });

    // Resolve active provider credentials securely
    const activeProviderId: ProviderId = (activeConversation.selectedProvider || defaultProvider) as ProviderId;
    const currentProviderConfig = providers[activeProviderId];
    const resolvedApiKey =
      currentProviderConfig?.apiKey ||
      (apiKeys as Record<string, string>)?.[activeProviderId] ||
      (activeProviderId === 'cloudflare' ? cloudflareConfig?.apiToken : '') ||
      '';

    const resolvedBaseUrl = currentProviderConfig?.baseUrl;
    const resolvedAccountId =
      currentProviderConfig?.accountId ||
      (activeProviderId === 'cloudflare' ? cloudflareConfig?.accountId : undefined);
    const resolvedModel =
      activeConversation.selectedModel ||
      currentProviderConfig?.selectedModel ||
      activeModel ||
      (activeProviderId === 'cloudflare' ? '@cf/meta/llama-3.1-70b-instruct' : 'gpt-4o');

    const accumulatedEvents: AgentActivityEvent[] = [...initialEvents];

    // Transparent credential verification without silent cross-provider substitution
    if (!resolvedApiKey && activeProviderId !== 'ollama' && activeProviderId !== 'custom') {
      const providerName = currentProviderConfig?.name || activeProviderId;
      const errorMsg = `API credentials for ${providerName} are not configured. Please enter your API key in Settings → AI Providers or switch models.`;

      clearPersistedActiveRun(targetConversationId);
      streamingSessionManager.finishSession(targetConversationId, requestId, 'failed', errorMsg);
      updateMessageInConversation(workspaceId, targetConversationId, assistantMessageId, {
        content: priorContent,
        status: 'failed',
        runStatus: 'failed',
        error: errorMsg,
        generationEndTime: Date.now(),
        contentBlocks: priorBlocks,
        citations: priorCitations,
        activityEvents: [
          ...accumulatedEvents.map((e) =>
            e.status === 'running' ? { ...e, status: 'failed' as const, safeSummary: errorMsg } : e
          ),
          {
            id: createMessageId('act-err'),
            eventType: 'error',
            label: 'Configuration Required',
            status: 'failed',
            safeSummary: errorMsg,
            timestamp: new Date().toISOString(),
          },
        ],
      });
      setConversationRunStatus(workspaceId, targetConversationId, 'failed');
      setStreamingMessageId(null);
      return;
    }

    // Snapshot authoritative current-workspace sources directly from store + activeSources (deduped by id & hash)
    const latestState = useWorkspaceStore.getState();
    const authoritativeSources: ResearchSource[] = [];
    const seenAuthIds = new Set<string>();
    const seenAuthHashes = new Set<string>();
    const seenAuthNames = new Set<string>();
    for (const s of [
      ...activeSources,
      ...(latestState.documentSources?.[workspaceId] || []),
      ...(latestState.itemSources?.[workspaceId] || []),
      ...(latestState.sources || []).filter((s) => s.workspaceId === workspaceId),
    ]) {
      if (!s || !s.id) continue;
      const hashK = s.contentHash?.toLowerCase() || '';
      const nameK = `${s.title.toLowerCase()}::${(s.fileSize || '').toLowerCase()}`;
      if (seenAuthIds.has(s.id) || (hashK && seenAuthHashes.has(hashK)) || seenAuthNames.has(nameK)) {
        continue;
      }
      seenAuthIds.add(s.id);
      if (hashK) seenAuthHashes.add(hashK);
      seenAuthNames.add(nameK);
      authoritativeSources.push(s);
    }

    // Resolve @file mentions and manual @attach source references strictly from current workspace document sources
    const mentionMatches = Array.from(
      promptText.matchAll(
        /(?:^|\s)@(?:attach\s*\(\s*["']?([^"')]+)["']?\s*\)|([a-zA-Z0-9_\-\.\s()]+\.[a-zA-Z0-9]{2,5})|([^@\s,;:!?()]+))/gi
      )
    );
    const explicitFilenames = mentionMatches.map((m) => (m[1] || m[2] || m[3] || '').trim()).filter(Boolean);

    const resolvedExplicitSources: ResearchSource[] = [];
    for (const name of explicitFilenames) {
      const lowerName = name.toLowerCase();
      const match = authoritativeSources.find(
        (s: ResearchSource) =>
          s.title.toLowerCase() === lowerName ||
          s.id.toLowerCase() === lowerName ||
          s.title.toLowerCase().startsWith(lowerName) ||
          s.title.toLowerCase().replace(/\.[^/.]+$/, '') === lowerName.replace(/\.[^/.]+$/, '')
      );
      if (match && !resolvedExplicitSources.some((r) => r.id === match.id)) {
        resolvedExplicitSources.push(match);
      }
    }

    for (const att of currentAttachments) {
      const match = authoritativeSources.find(
        (s: ResearchSource) => s.id === att.id || s.title.toLowerCase() === att.name.toLowerCase()
      );
      if (match && !resolvedExplicitSources.some((r) => r.id === match.id)) {
        resolvedExplicitSources.push(match);
      }
    }

    const prioritizedSources = [...resolvedExplicitSources];
    for (const s of authoritativeSources) {
      if (!prioritizedSources.some((c) => c.id === s.id)) {
        prioritizedSources.push(s);
      }
    }

    const baseSearchConfig = effectiveEnabledTools.internetSearch
      ? resolveConfiguredSearchProvider(providers)
      : undefined;
    const searchFallbacks =
      effectiveEnabledTools.internetSearch && baseSearchConfig
        ? (['brave', 'tavily', 'serper', 'serpapi', 'exa', 'jina', 'searxng'] as const)
            .filter((pid) => pid !== baseSearchConfig.provider)
            .map((pid) => {
              const cfg = providers[pid];
              if (!cfg || cfg.isAdded === false) return null;
              const key = (cfg.apiKey || '').trim();
              const base = (cfg.baseUrl || '').trim();
              if (pid === 'searxng' ? !base : !key) return null;
              return { provider: pid, apiKey: key, ...(base ? { baseUrl: base } : {}) };
            })
            .filter(
              (
                x
              ): x is {
                provider: 'brave' | 'tavily' | 'serper' | 'serpapi' | 'exa' | 'jina' | 'searxng';
                apiKey: string;
                baseUrl?: string;
              } => Boolean(x)
            )
        : [];
    const searchConfig = baseSearchConfig
      ? { ...baseSearchConfig, ...(searchFallbacks.length > 0 ? { fallbacks: searchFallbacks } : {}) }
      : undefined;

    const baseImageGenConfig = effectiveEnabledTools.imageGeneration
      ? resolveConfiguredImageGenProvider(providers, cloudflareConfig)
      : undefined;
    const imageGenFallbacks =
      effectiveEnabledTools.imageGeneration && baseImageGenConfig
        ? (
            [
              'cloudflare-flux',
              'google-imagen',
              'openai-images',
              'bfl',
              'stability',
              'fal',
              'replicate',
              'together',
            ] as const
          )
            .filter((pid) => pid !== baseImageGenConfig.provider)
            .map((pid) => {
              const cfg = providers[pid];
              if (!cfg || cfg.isAdded === false || !cfg.apiKey?.trim()) return null;
              const accountId =
                pid === 'cloudflare-flux'
                  ? (cfg.accountId || cloudflareConfig?.accountId || '').trim()
                  : undefined;
              if (pid === 'cloudflare-flux' && !accountId) return null;
              return {
                provider: pid,
                apiKey: cfg.apiKey.trim(),
                ...(accountId ? { accountId } : {}),
                ...(cfg.selectedModel ? { model: cfg.selectedModel } : {}),
                ...(cfg.baseUrl ? { baseUrl: cfg.baseUrl } : {}),
              };
            })
            .filter((x): x is NonNullable<typeof x> => Boolean(x))
        : [];
    const imageGenConfig = baseImageGenConfig
      ? { ...baseImageGenConfig, ...(imageGenFallbacks.length > 0 ? { fallbacks: imageGenFallbacks } : {}) }
      : undefined;

    // Capture immutable pre-AI snapshot references for safe O(1) Undo (no synchronous multi-MB deep clone)
    const livePreState = useWorkspaceStore.getState();
    const livePreStoreDoc =
      documentFormat === 'doc' ? livePreState.documents.find((d) => d.id === workspaceId) : undefined;
    const livePreStoreSheet =
      documentFormat === 'sheet' ? livePreState.sheets.find((s) => s.id === workspaceId) : undefined;
    const preUndoSheets = livePreStoreSheet ? livePreStoreSheet.sheets : undefined;
    const livePreStoreSlide =
      documentFormat === 'slide' ? livePreState.slides.find((sl) => sl.id === workspaceId) : undefined;
    const preUndoSlides = livePreStoreSlide ? livePreStoreSlide.slides : undefined;
    if (documentFormat === 'doc') {
      editorRegistry.beginAiBatch(workspaceId);
    } else if (documentFormat === 'sheet') {
      sheetRegistry.beginAiBatch(workspaceId);
    } else if (documentFormat === 'slide') {
      slideRegistry.beginAiBatch(workspaceId);
    }
    const livePreEditor = documentFormat === 'doc' ? editorRegistry.getEditor(workspaceId) : null;
    const preUndoHtml =
      documentFormat === 'doc'
        ? livePreEditor && !livePreEditor.isDestroyed
          ? livePreEditor.getHTML()
          : livePreStoreDoc?.content || '<p></p>'
        : undefined;
    const preUndoLayout =
      documentFormat === 'doc' && livePreStoreDoc ? extractDocLayout(livePreStoreDoc) : undefined;

    const currentActiveDoc = isGeneralChat
      ? undefined
      : livePreState.documents.find((d) => d.id === workspaceId) ||
        livePreState.sheets.find((s) => s.id === workspaceId) ||
        livePreState.slides.find((sl) => sl.id === workspaceId) ||
        livePreState.pdfs.find((p) => p.id === workspaceId);

    const stripLargeDataUris = (html?: string): string | undefined => {
      if (!html) return html;
      let idx = 0;
      return html.replace(/\bsrc=(["'])data:[^"']{256,}\1/gi, () => `src="docium-embedded://image-${idx++}"`);
    };

    const workspaceFiles: WorkspaceFileRecord[] = currentActiveDoc
      ? [
          {
            id: currentActiveDoc.id,
            title: currentActiveDoc.title,
            type: ((currentActiveDoc as any).type || documentFormat || 'doc') as 'doc' | 'sheet' | 'slide' | 'pdf',
            // Avoid duplicating activeDocument.content in workspaceFiles when editing a document;
            // non-doc workspaces keep lightweight sanitized metadata/content.
            content:
              documentFormat === 'doc'
                ? undefined
                : 'content' in currentActiveDoc
                ? stripLargeDataUris((currentActiveDoc as { content?: string }).content)
                : undefined,
            updatedAt: currentActiveDoc.updatedAt ? String(currentActiveDoc.updatedAt) : undefined,
            wordCount: (currentActiveDoc as any).wordCount,
          },
        ]
      : [];

    let activeDocument: ActiveDocumentContext | undefined = undefined;
    const isEditorRegistered = editorRegistry.hasActiveEditor(workspaceId);

    if (getActiveDocumentContext) {
      const dynamicCtx = getActiveDocumentContext();
      activeDocument = {
        id: currentActiveDoc?.id || workspaceId,
        title: currentActiveDoc?.title || 'Untitled',
        format: documentFormat,
        content:
          dynamicCtx?.content !== undefined
            ? stripLargeDataUris(dynamicCtx.content)
            : 'content' in (currentActiveDoc || {})
            ? stripLargeDataUris((currentActiveDoc as { content?: string }).content)
            : undefined,
        editorMounted: dynamicCtx?.editorMounted !== undefined ? dynamicCtx.editorMounted : isEditorRegistered,
        isEditable: dynamicCtx?.isEditable !== undefined ? dynamicCtx.isEditable : true,
        ...dynamicCtx,
      };
    } else if (currentActiveDoc) {
      activeDocument = {
        id: currentActiveDoc.id,
        title: currentActiveDoc.title,
        format: documentFormat,
        content:
          'content' in currentActiveDoc
            ? stripLargeDataUris((currentActiveDoc as { content?: string }).content)
            : undefined,
        editorMounted: isEditorRegistered,
        isEditable: true,
      };
    }

    const userTimeZone = Intl.DateTimeFormat().resolvedOptions().timeZone || 'Asia/Kolkata';
    const rawHistory =
      conversationHistoryOverride ||
      (isGeneralChat
        ? useWorkspaceStore.getState().generalConversations?.find((c) => c.id === targetConversationId)?.messages
        : useWorkspaceStore.getState().documentConversations?.[workspaceId]?.find((c) => c.id === targetConversationId)?.messages) ||
      activeConversation.messages ||
      [];

    // Strip heavy undo payloads, inline base64 images, and empty placeholder messages from conversationHistory
    const historyToSend = rawHistory
      .filter((m) => {
        if (m.id === assistantMessageId) return false;
        if (m.role === 'assistant' && !m.content?.trim()) return false;
        return Boolean(m.content?.trim() || (m.attachments && m.attachments.length > 0));
      })
      .map((m) => ({
        id: m.id,
        role: m.role,
        content: m.content,
        timestamp: m.timestamp,
        ...(m.attachments?.length
          ? {
              attachments: m.attachments.map((a) => ({
                name: a.name,
                size: a.size,
                type: a.type,
                ...(a.url && !a.url.startsWith('data:') ? { url: a.url } : {}),
              })),
            }
          : {}),
        ...(m.citations?.length ? { citations: m.citations } : {}),
      }));

    const accumulatedBlocks: StructuredContentBlock[] = [...priorBlocks];
    const accumulatedCitations: Array<{ sourceId: string; sourceTitle: string; page?: number; snippet: string; url?: string }> = [...priorCitations];
    const processedActionIds = new Set<string>();

    try {
      const response = await fetch('/api/ai/agent', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          requestId,
          workspaceId,
          workspaceType: documentFormat,
          conversationId: targetConversationId,
          userPrompt: promptText,
          attachments: currentAttachments,
          attachedSources: prioritizedSources,
          explicitSourceIds: resolvedExplicitSources.map((s) => s.id),
          conversationHistory: historyToSend,
          scratchpad: activeConversation.scratchpad || '',
          providerId: activeProviderId,
          modelId: resolvedModel,
          apiKey: resolvedApiKey,
          baseUrl: resolvedBaseUrl,
          accountId: resolvedAccountId,
          searchConfig,
          imageGenConfig,
          enabledTools: effectiveEnabledTools,
          workspaceFiles,
          activeDocument,
          timeZone: userTimeZone,
        }),
        signal: abortController.signal,
      });

      if (!response.ok) {
        let errText = '';
        try {
          const errJson = await response.json();
          errText = errJson.error || errJson.message || JSON.stringify(errJson);
        } catch {
          errText = await response.text();
        }
        throw new Error(`Agent request failed (${response.status}): ${errText || 'Network error'}`);
      }

      await streamingSessionManager.consumeResponseStream({
        conversationId: targetConversationId,
        requestId,
        response,
        callbacks: createStreamCallbacks({
          targetConversationId,
          assistantMessageId,
          requestId,
          generationStartTime,
          accumulatedEvents,
          accumulatedBlocks,
          accumulatedCitations,
          processedActionIds,
          fallbackContent: priorContent,
          preUndoHtml,
          preUndoLayout,
          preUndoSheets,
          preUndoSlides,
        }),
      });
    } catch (err: unknown) {
      if (isUnmountedRef.current) {
        return;
      }
      clearPersistedActiveRun(targetConversationId);
      const rawErrorMsg = err instanceof Error ? err.message : 'Generation interrupted';
      const friendlyErrorMsg = formatReadableStreamError(rawErrorMsg);
      const isAbort = (err instanceof Error && err.name === 'AbortError') || abortController.signal.aborted;
      const finalStatus = isAbort ? 'cancelled' : 'failed';
      const snap = streamingSessionManager.getSnapshot(targetConversationId);
      const sourceEvents = (snap.activityEvents && snap.activityEvents.length > 0 ? snap.activityEvents : accumulatedEvents);
      const finalEvents: AgentActivityEvent[] = sourceEvents.map((e) =>
        e.status === 'running'
          ? { ...e, status: (isAbort ? 'completed' : 'failed') as 'completed' | 'failed', safeSummary: isAbort ? 'Stopped' : friendlyErrorMsg }
          : e
      );
      const mergedBlocks = [...accumulatedBlocks];
      for (const blk of snap.blocks || []) appendBlockDeduplicated(mergedBlocks, blk);
      const preservedContent = (snap.content || priorContent || '').trimEnd();

      streamingSessionManager.finishSession(
        targetConversationId,
        requestId,
        finalStatus,
        isAbort ? undefined : friendlyErrorMsg
      );
      setConversationRunStatus(workspaceId, targetConversationId, finalStatus);
      updateMessageInConversation(workspaceId, targetConversationId, assistantMessageId, {
        content: preservedContent || (isAbort ? 'Generation stopped.' : ''),
        status: isAbort ? 'completed' : 'failed',
        runStatus: finalStatus,
        error: isAbort ? undefined : friendlyErrorMsg,
        activityEvents: finalEvents,
        contentBlocks: mergedBlocks,
        citations: accumulatedCitations,
        generationEndTime: Date.now(),
      });
      void flushWorkspaceSyncNow(false);
    } finally {
      if (documentFormat === 'doc') {
        editorRegistry.endAiBatch(workspaceId);
      } else if (documentFormat === 'sheet') {
        sheetRegistry.endAiBatch(workspaceId);
      } else if (documentFormat === 'slide') {
        slideRegistry.endAiBatch(workspaceId);
      }
      abortControllerRef.current = null;
      if (!isUnmountedRef.current) {
        setStreamingMessageId(null);
      }
    }
  };

  const handleSendMessage = async (textToSend?: string) => {
    const promptText = (textToSend ?? input).trim();
    if (!promptText && composerAttachments.length === 0) return;
    if (isGenerating) return;

    if (!textToSend && editingMessageId) {
      const targetMsgId = editingMessageId;
      setEditingMessageId(null);
      setInput(savedDraftBeforeEdit);
      setSavedDraftBeforeEdit('');
      await handleEditMessage(targetMsgId, promptText);
      return;
    }

    setInput('');
    const currentAttachments = [...composerAttachments];
    setComposerAttachments([]);

    // Auto-generate conversation title from first prompt if default title
    if (
      promptText &&
      (activeConversation.messages.length === 0 ||
        activeConversation.title.startsWith('Chat ') ||
        activeConversation.title === 'General Chat' ||
        activeConversation.title.startsWith('General Chat ') ||
        activeConversation.title === 'Workspace Conversation' ||
        activeConversation.title.startsWith('Conversation '))
    ) {
      const autoTitle = promptText.length > 28 ? promptText.slice(0, 28).trim() + '...' : promptText;
      handleRenameConversation(activeConversation.id, autoTitle);
    }

    const targetConversationId = activeConversation.id;

    // 1. Add User Message with real ISO timestamp
    const userMessageId = createMessageId('msg-user');
    const userMessage: AiChatMessage = {
      id: userMessageId,
      role: 'user',
      content: promptText,
      timestamp: new Date().toISOString(),
      attachments: currentAttachments.map((a) => ({
        name: a.name,
        size: a.size,
        type: a.type,
        url: a.url,
      })),
    };

    addMessageToConversation(workspaceId, targetConversationId, userMessage);

    await executeAssistantTurn({
      promptText,
      targetConversationId,
      currentAttachments: userMessage.attachments || [],
    });
  };

  const handleStopGeneration = useCallback(() => {
    if (abortControllerRef.current) {
      abortControllerRef.current.abort();
      abortControllerRef.current = null;
    }

    if (activeConversation) {
      const activeSessionReqId = streamingSessionManager.getSession(activeConversation.id)?.requestId;
      if (activeSessionReqId) {
        void fetch('/api/ai/agent', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ action: 'cancel', requestId: activeSessionReqId }),
        }).catch(() => {});
      }
      const stopResult = streamingSessionManager.stopSession(activeConversation.id);
      setConversationRunStatus(workspaceId, activeConversation.id, 'cancelled');
      const lastMsg = [...(activeConversation.messages || [])].reverse().find((m) => m.role === 'assistant');
      if (lastMsg && (lastMsg.runStatus === 'preparing' || lastMsg.runStatus === 'generating' || lastMsg.runStatus === 'executing_tool')) {
        const finalizedEvents = (stopResult?.activityEvents || lastMsg.activityEvents || []).map((e) =>
          e.status === 'running' ? { ...e, status: 'completed' as const, safeSummary: e.safeSummary || 'Stopped' } : e
        );
        updateMessageInConversation(workspaceId, activeConversation.id, lastMsg.id, {
          content: stopResult?.content || lastMsg.content || 'Generation stopped.',
          activityEvents: finalizedEvents,
          runStatus: 'cancelled',
          status: 'completed',
          generationEndTime: Date.now(),
        });
      }
    }
    setStreamingMessageId(null);
  }, [activeConversation, workspaceId, setConversationRunStatus, updateMessageInConversation]);

  const handleStartEditMessage = useCallback(
    (msg: AiChatMessage) => {
      if (isGenerating) return;
      if (!editingMessageIdRef.current) {
        setSavedDraftBeforeEdit(inputRef.current);
      }
      setEditingMessageId(msg.id);
      setInput(msg.content || '');
    },
    [isGenerating]
  );

  const handleCancelEditMessage = useCallback(() => {
    if (!editingMessageId) return;
    setEditingMessageId(null);
    setInput(savedDraftBeforeEdit);
    setSavedDraftBeforeEdit('');
  }, [editingMessageId, savedDraftBeforeEdit]);

  useEffect(() => {
    setEditingMessageId(null);
  }, [activeConversation?.id]);

  const handleEditMessage = async (messageId: string, newContent: string) => {
    const trimmed = newContent.trim();
    if (!trimmed || !activeConversation || isGenerating) return;

    const targetConversationId = activeConversation.id;
    const editedMsg = replaceAndTruncateFromMessage(workspaceId, targetConversationId, messageId, trimmed);
    if (!editedMsg) return;

    const updatedMsgs =
      (isGeneralChat
        ? useWorkspaceStore.getState().generalConversations?.find((c) => c.id === targetConversationId)?.messages
        : useWorkspaceStore.getState().documentConversations?.[workspaceId]?.find((c) => c.id === targetConversationId)?.messages) || [];

    await executeAssistantTurn({
      promptText: trimmed,
      targetConversationId,
      currentAttachments: editedMsg.attachments || [],
      conversationHistoryOverride: updatedMsgs,
    });
  };

  const handleRegenerate = async (messageId?: string) => {
    if (!activeConversation || isGenerating) return;
    const targetConversationId = activeConversation.id;
    const msgs = activeConversation.messages || [];

    const assistantIdx = messageId
      ? msgs.findIndex((m) => m.id === messageId)
      : (() => {
          for (let i = msgs.length - 1; i >= 0; i--) {
            if (msgs[i].role === 'assistant') return i;
          }
          return -1;
        })();

    if (assistantIdx === -1) return;
    const targetAssistantMsg = msgs[assistantIdx];

    // Find the user message immediately preceding this assistant response
    let userMsg: AiChatMessage | undefined;
    for (let i = assistantIdx - 1; i >= 0; i--) {
      if (msgs[i].role === 'user') {
        userMsg = msgs[i];
        break;
      }
    }
    if (!userMsg || (!userMsg.content?.trim() && (!userMsg.attachments || userMsg.attachments.length === 0))) {
      return;
    }

    // RESUME on failure: an interrupted/failed attempt (network drop, provider
    // error, ...) keeps its message — including the working steps and partial
    // output the agent already produced — and the agent is asked to CONTINUE
    // from where it stopped. The document already reflects the completed
    // steps, so nothing is cleared or redone.
    const wasFailed = targetAssistantMsg.status === 'failed' || targetAssistantMsg.runStatus === 'failed';
    if (wasFailed) {
      const partialOutput = (targetAssistantMsg.content || '').trim();
      const hasExistingBlocks = (targetAssistantMsg.contentBlocks?.length || 0) > 0;
      const resumePrompt = `${userMsg.content}\n\n[CONTINUE AFTER INTERRUPTION — the previous attempt was interrupted mid-way. Steps, content, and images it already produced are applied to the current document/workspace and preserved in this message. Continue from where it stopped and finish only the remaining work. Do NOT redo, duplicate, or undo steps or searches that were already completed.]${
        partialOutput ? `\n\n--- Partial output produced before the interruption ---\n${partialOutput.slice(-2400)}` : ''
      }${hasExistingBlocks ? `\n\n--- Preserved media/artifacts already gathered: ${targetAssistantMsg.contentBlocks!.length} item(s) ---` : ''}`;

      const priorHistory = msgs.slice(0, assistantIdx);
      await executeAssistantTurn({
        promptText: resumePrompt,
        targetConversationId,
        currentAttachments: userMsg.attachments || [],
        conversationHistoryOverride: priorHistory,
        resumeAssistantMessage: targetAssistantMsg,
      });
      return;
    }

    truncateConversationFromMessage(workspaceId, targetConversationId, targetAssistantMsg.id);
    const updatedMsgs =
      (isGeneralChat
        ? useWorkspaceStore.getState().generalConversations?.find((c) => c.id === targetConversationId)?.messages
        : useWorkspaceStore.getState().documentConversations?.[workspaceId]?.find((c) => c.id === targetConversationId)?.messages) || [];

    await executeAssistantTurn({
      promptText: userMsg.content,
      targetConversationId,
      currentAttachments: userMsg.attachments || [],
      conversationHistoryOverride: updatedMsgs,
    });
  };

  const handleRetry = () => {
    void handleRegenerate();
  };

  const handleUndoLatestResponse = async (messageId: string) => {
    if (!activeConversation || isGenerating) return;
    const targetConversationId = activeConversation.id;
    const convMessages = activeConversation.messages || [];
    const targetIdx = convMessages.findIndex((m) => m.id === messageId);
    if (targetIdx === -1) return;
    const targetMsg = convMessages[targetIdx];
    if (!targetMsg || targetMsg.role !== 'assistant') return;

    // Locate the preceding user prompt so we can restore it + attachments back into the composer
    let precedingUserMsg: AiChatMessage | undefined;
    for (let i = targetIdx - 1; i >= 0; i--) {
      if (convMessages[i].role === 'user') {
        precedingUserMsg = convMessages[i];
        break;
      }
    }

    if (targetMsg.documentUndo && targetMsg.documentUndo.documentId === workspaceId && documentFormat === 'doc') {
      const curEditor = editorRegistry.getEditor(workspaceId);
      const curStoreDoc = useWorkspaceStore.getState().documents.find((d) => d.id === workspaceId);
      const currentHtml =
        curEditor && !curEditor.isDestroyed ? curEditor.getHTML() : curStoreDoc?.content || '<p></p>';
      const undoHtmlRes = computeSafeAiUndoHtml(
        targetMsg.documentUndo.preHtml,
        targetMsg.documentUndo.postHtml,
        currentHtml
      );
      const currentLayout = curStoreDoc ? extractDocLayout(curStoreDoc) : {};
      const layoutUpdates = computeSafeLayoutRevert(
        targetMsg.documentUndo.preLayout as UndoableDocumentLayout | undefined,
        targetMsg.documentUndo.postLayout as UndoableDocumentLayout | undefined,
        currentLayout
      );

      const needsHtmlRestore = undoHtmlRes.changed;
      const needsLayoutRestore = Object.keys(layoutUpdates).length > 0;

      if (needsHtmlRestore || needsLayoutRestore) {
        const restorePayload = {
          ...(needsHtmlRestore ? { html: undoHtmlRes.revertedHtml } : {}),
          ...(needsLayoutRestore ? { layoutUpdates } : {}),
        };
        if (onApplyEditorAction) {
          await onApplyEditorAction('restore_document_snapshot', restorePayload);
        } else {
          await editorRegistry.executeAction(
            'restore_document_snapshot',
            restorePayload,
            workspaceId,
            (id, updates) => updateDocument(id, updates)
          );
        }
      }
    }

    if (targetMsg.sheetUndo && targetMsg.sheetUndo.sheetDocId === workspaceId && documentFormat === 'sheet') {
      const store = useWorkspaceStore.getState();
      const restored = targetMsg.sheetUndo.preSheets;
      const hook = sheetRegistry.getHooks(workspaceId);
      hook?.onBeforeMutation?.();
      store.replaceWorkbookSheets(workspaceId, restored, targetMsg.sheetUndo.activeSheetId);
      hook?.onAfterMutation?.();
    }

    if (targetMsg.slideUndo && targetMsg.slideUndo.slideDocId === workspaceId && documentFormat === 'slide') {
      const store = useWorkspaceStore.getState();
      const hook = slideRegistry.getHooks(workspaceId);
      hook?.onBeforeMutation?.();
      store.replacePresentationSlides(workspaceId, targetMsg.slideUndo.preSlides);
      hook?.onAfterMutation?.();
    }

    if (precedingUserMsg) {
      setInput(precedingUserMsg.content || '');
      setComposerAttachments(
        (precedingUserMsg.attachments || []).map((att, idx) => ({
          id: (att as any).id || `restored-${precedingUserMsg!.id}-${idx}`,
          name: att.name,
          size: att.size,
          type: att.type,
          url: att.url,
        }))
      );
      truncateConversationFromMessage(workspaceId, targetConversationId, precedingUserMsg.id);
    } else {
      removeMessageFromConversation(workspaceId, targetConversationId, messageId);
    }
  };

  // Stable forwarding callbacks so typing in the composer never re-renders memoized ChatMessageList
  const handleEditMessageRef = useRef(handleEditMessage);
  handleEditMessageRef.current = handleEditMessage;
  const handleRegenerateRef = useRef(handleRegenerate);
  handleRegenerateRef.current = handleRegenerate;
  const handleUndoLatestResponseRef = useRef(handleUndoLatestResponse);
  handleUndoLatestResponseRef.current = handleUndoLatestResponse;
  const handleRetryRef = useRef(handleRetry);
  handleRetryRef.current = handleRetry;

  const stableEditMessage = useCallback(
    (messageId: string, newContent: string) => handleEditMessageRef.current(messageId, newContent),
    []
  );
  const stableRegenerate = useCallback(
    (messageId?: string) => handleRegenerateRef.current(messageId),
    []
  );
  const stableUndoLatestResponse = useCallback(
    (messageId: string) => handleUndoLatestResponseRef.current(messageId),
    []
  );
  const stableRetry = useCallback(() => handleRetryRef.current(), []);

  // Detach active client reader cleanly on unmount without cancelling background server runs
  useEffect(() => {
    isUnmountedRef.current = false;
    return () => {
      isUnmountedRef.current = true;
      abortControllerRef.current?.abort();
    };
  }, []);

  // ==========================================
  // ATTACHMENT HANDLERS (FILES & URLS)
  // ==========================================
  const handleTriggerFileUpload = () => {
    fileInputRef.current?.click();
  };

  const uploadAttachmentFiles = useCallback(async (rawFileList: FileList | File[]) => {
    const selected = Array.from(rawFileList || []);
    if (selected.length === 0) return;

    const maxSizeBytes = 25 * 1024 * 1024;
    const validFiles = selected.filter((f) => {
      if (f.size > maxSizeBytes) {
        setUploadError(`"${f.name}" exceeds the 25MB limit.`);
        return false;
      }
      if (f.size === 0) {
        setUploadError(`"${f.name}" is empty.`);
        return false;
      }
      return true;
    });
    if (validFiles.length === 0) return;

    setUploadError(null);
    setIsUploadingFiles(true);

    const targetConvId = activeConversation?.id || `conv-${workspaceId}-init`;
    const formData = new FormData();
    formData.append('workspaceId', workspaceId);
    formData.append('conversationId', targetConvId);
    if (embeddingConfig) {
      formData.append('embeddingConfig', JSON.stringify(embeddingConfig));
    }

    const visProviderId = (specializedModels?.vision?.providerId || convProviderId) as ProviderId;
    const visModelId = specializedModels?.vision?.modelId || convModelId;
    const visProviderCfg = providers[visProviderId];
    const visApiKey =
      visProviderCfg?.apiKey ||
      (apiKeys as Record<string, string>)?.[visProviderId] ||
      (visProviderId === 'cloudflare' ? cloudflareConfig?.apiToken : '') ||
      '';
    const visAccountId =
      visProviderCfg?.accountId ||
      (visProviderId === 'cloudflare' ? cloudflareConfig?.accountId : undefined);
    if (visProviderId && (visApiKey || visProviderId === 'ollama' || visProviderId === 'custom')) {
      formData.append(
        'visionConfig',
        JSON.stringify({
          providerId: visProviderId,
          modelId: visModelId,
          apiKey: visApiKey,
          baseUrl: visProviderCfg?.baseUrl,
          accountId: visAccountId,
        })
      );
    }

    validFiles.forEach((f) => formData.append('files', f));

    try {
      const res = await fetch('/api/ai/sources/upload', {
        method: 'POST',
        body: formData,
      });

      if (res.ok) {
        const json = await res.json();
        const sources: ResearchSource[] = json.sources || [];

        for (const src of sources) {
          addDocumentSource(workspaceId, src);
          setComposerAttachments((prev) => {
            if (prev.some((a) => a.id === src.id || a.name.toLowerCase() === src.title.toLowerCase())) {
              return prev;
            }
            return [
              ...prev,
              {
                id: src.id,
                name: src.title,
                size: src.fileSize || 'File',
                type: src.mimeType || src.type || 'document',
                url: (src as any).extractedImages?.[0]?.url,
              },
            ];
          });
          try {
            await ingestSource(src, workspaceId, embeddingConfig);
          } catch (ingestErr) {
            console.warn('[DOCIUM] Semantic vector indexing warning (original source preserved):', ingestErr);
          }
        }
      } else {
        const errJson = await res.json().catch(() => ({}));
        setUploadError(errJson.error || `Upload failed with status ${res.status}`);
      }
    } catch (uploadErr: any) {
      setUploadError(uploadErr?.message || 'Failed to upload and index file.');
    } finally {
      setIsUploadingFiles(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  }, [activeConversation?.id, addDocumentSource, apiKeys, cloudflareConfig, convModelId, convProviderId, embeddingConfig, providers, specializedModels?.vision, workspaceId]);

  const handleFileInputChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (!files || files.length === 0) return;
    await uploadAttachmentFiles(files);
  };

  const handleAddUrlSource = async (url: string) => {
    try {
      const res = await fetch('/api/ai/sources/url', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          url,
          workspaceId,
          conversationId: activeConversation?.id || `conv-${workspaceId}-init`,
        }),
      });

      if (res.ok) {
        const json = await res.json();
        const src: ResearchSource = json.source;
        addDocumentSource(workspaceId, src);
        setComposerAttachments((prev) => [
          ...prev,
          {
            id: src.id,
            name: src.title,
            size: src.fileSize || 'Link',
            type: 'url',
            url: src.sourceUrl,
          },
        ]);
        // Ingest into vector index
        ingestSource(src, workspaceId, embeddingConfig);
      } else {
        const errJson = await res.json();
        void showAppAlert(errJson.error || 'Failed to attach URL.', { title: 'URL Attach Failed', tone: 'danger' });
      }
    } catch {
      void showAppAlert('Error fetching URL source.', { title: 'URL Fetch Error', tone: 'danger' });
    }
  };

  const handleRemoveAttachment = (id: string) => {
    setComposerAttachments((prev) => prev.filter((a) => a.id !== id));
  };

  const handleMentionSelect = useCallback(
    (src: { id: string; title: string; type: string; size?: string }) => {
      setComposerAttachments((prev) => {
        if (prev.some((a) => a.id === src.id || a.name.toLowerCase() === src.title.toLowerCase())) {
          return prev;
        }
        return [
          ...prev,
          {
            id: src.id,
            name: src.title,
            size: src.size || 'Workspace File',
            type: src.type || 'document',
          },
        ];
      });
    },
    []
  );

  // Conversation Management Handlers
  const handleSelectConversation = (convId: string) => {
    setActiveConversation(workspaceId, convId);
  };

  const handleCreateNewConversation = () => {
    createNewDocumentConversation(workspaceId);
  };

  const handleRenameConversation = useCallback(
    (convId: string, newTitle: string) => {
      renameConversation(workspaceId, convId, newTitle);
    },
    [renameConversation, workspaceId]
  );

  const handleDeleteConversation = useCallback(
    (convId: string) => {
      deleteConversation(workspaceId, convId);
    },
    [deleteConversation, workspaceId]
  );

  // Resizing logic for docked panel
  const handleMouseDownResize = (e: React.MouseEvent) => {
    e.preventDefault();
    setIsResizing(true);
    const startX = e.clientX;
    const startWidth = panelState.preferredWidth;

    const handleMouseMove = (moveEvent: MouseEvent) => {
      const deltaX = startX - moveEvent.clientX;
      const newWidth = Math.min(Math.max(startWidth + deltaX, 320), 650);
      updateAiPanelState(workspaceId, { preferredWidth: newWidth });
    };

    const handleMouseUp = () => {
      setIsResizing(false);
      window.removeEventListener('mousemove', handleMouseMove);
      window.removeEventListener('mouseup', handleMouseUp);
    };

    window.addEventListener('mousemove', handleMouseMove);
    window.addEventListener('mouseup', handleMouseUp);
  };

  const handleInsertGeneratedImageIntoDoc = useCallback(
    async (image: GeneratedImageMetadata) => {
      if (documentFormat !== 'doc' || !image?.url) return;
      await editorRegistry.executeAction(
        'insert_document_image',
        {
          url: image.url,
          alt: image.prompt,
          title: image.prompt.slice(0, 80),
          alignment: 'center',
        },
        workspaceId
      );
    },
    [documentFormat, workspaceId]
  );

  // Artifacts include AI-generated media/charts plus web search & webpage image links (never user-uploaded source images)
  const activeMessages = activeConversation?.messages || [];
  const workspaceArtifacts = useMemo<WorkspaceArtifactItem[]>(() => {
    const items: WorkspaceArtifactItem[] = [];
    const seen = new Set<string>();
    const normalizeUrlKey = (u: string) => {
      const trimmed = (u || '').replace(/^<|>$/g, '').trim();
      if (trimmed.startsWith('/api/assets/proxy?url=')) {
        try {
          return decodeURIComponent(trimmed.slice('/api/assets/proxy?url='.length));
        } catch {
          return trimmed;
        }
      }
      return trimmed;
    };

    for (const msg of activeMessages) {
      if (msg.role !== 'assistant') continue;
      if (msg.contentBlocks) {
        msg.contentBlocks.forEach((block, bIdx) => {
          if (block.type === 'image' && block.image) {
            const urlKey = block.image.url ? normalizeUrlKey(block.image.url) : '';
            const key = `img:${urlKey || block.image.id}`;
            if (seen.has(key)) return;
            seen.add(key);
            items.push({ kind: 'image', id: `${msg.id}-img-${bIdx}`, messageId: msg.id, image: block.image });
          } else if (block.type === 'chart' && block.chart) {
            const key = `chart:${block.chart.title}:${block.chart.type}`;
            if (seen.has(key)) return;
            seen.add(key);
            items.push({ kind: 'chart', id: `${msg.id}-chart-${bIdx}`, messageId: msg.id, chart: block.chart });
          }
        });
      }
      if (msg.content) {
        let mdIdx = 0;
        const pushImageArtifact = (rawUrl: string, rawAlt: string, providerOverride?: string) => {
          const imgUrl = rawUrl.replace(/^<|>$/g, '').replace(/[),.;]+$/, '').trim();
          if (!/^(?:https?:\/\/|\/api\/assets\/|data:image\/)/i.test(imgUrl)) return;
          const key = `img:${normalizeUrlKey(imgUrl)}`;
          if (seen.has(key)) return;
          seen.add(key);
          items.push({
            kind: 'image',
            id: `${msg.id}-mdimg-${mdIdx++}`,
            messageId: msg.id,
            image: {
              id: `md-${msg.id}-${mdIdx}`,
              url: imgUrl,
              prompt: rawAlt.trim() || 'Online image',
              aspectRatio: '16:9',
              provider:
                providerOverride ||
                (/^data:image\//i.test(imgUrl)
                  ? 'Generated Image'
                  : /^https?:\/\//i.test(imgUrl)
                    ? 'Web Image'
                    : 'Workspace Asset'),
              createdAt: msg.timestamp || new Date().toISOString(),
            },
          });
        };

        // 1. Markdown images: ![alt](url) or ![alt](<url> "title")
        const mdImageRe = /!\[([^\]]*)\]\((<?(?:https?:\/\/[^\s)>]+|\/api\/assets\/[^\s)>]+|data:image\/[^\s)>]+)>?)(?:\s+["'][^"']*["'])?\)/gi;
        let match: RegExpExecArray | null;
        while ((match = mdImageRe.exec(msg.content)) !== null) {
          pushImageArtifact(match[2], match[1]);
        }

        // 2. HTML <img> tags
        const htmlImageRe = /<img\b[^>]*?\bsrc=["'](https?:\/\/[^"']+|\/api\/assets\/[^"']+|data:image\/[^"']+)["'][^>]*>/gi;
        while ((match = htmlImageRe.exec(msg.content)) !== null) {
          const altMatch = match[0].match(/\balt=["']([^"']*)["']/i);
          pushImageArtifact(match[1], altMatch?.[1] || 'Web image');
        }

        // 3. Direct image-file links: [label](https://.../file.png)
        const directImgLinkRe = /(?<!!)\[([^\]]+)\]\((https?:\/\/[^\s)>]+\.(?:png|jpe?g|webp|gif|svg|avif)(?:\?[^\s)>]*)?)\)/gi;
        while ((match = directImgLinkRe.exec(msg.content)) !== null) {
          pushImageArtifact(match[2], match[1]);
        }

        // 4. Bare HTTP(S) image file URLs in prose
        const bareImgUrlRe = /https?:\/\/[^\s"'<>()]+\.(?:png|jpe?g|webp|gif|svg|avif)(?:\?[^\s"'<>()]*)?/gi;
        while ((match = bareImgUrlRe.exec(msg.content)) !== null) {
          pushImageArtifact(match[0], 'Web image');
        }
      }
    }
    return items;
  }, [activeMessages]);

  // ==========================================
  // 0. HIDDEN MODE
  // ==========================================
  if (panelState.mode === 'hidden' && !fullWidth) {
    return null;
  }

  // ==========================================
  // 1. MINIMIZED MODE: FLOATING BRAND ICON
  // ==========================================
  if (panelState.mode === 'minimized' && !fullWidth) {
    return (
      <div className="workspace-ai-panel print:hidden fixed bottom-5 right-5 z-40">
        <button
          type="button"
          onClick={() => updateAiPanelState(workspaceId, { mode: 'compact' })}
          className="group flex h-12 w-12 items-center justify-center rounded-2xl bg-[var(--surface)] text-white shadow-2xl hover:scale-105 transition-all cursor-pointer border border-[var(--border)] p-2.5 overflow-hidden"
          title="Open Docium AI"
        >
          <AiAvatar size="md" isGenerating={isGenerating} />
        </button>
      </div>
    );
  }

  // ==========================================
  // 2. COMPACT MODE: FLOATING QUICK PROMPT
  // ==========================================
  if (panelState.mode === 'compact' && !fullWidth) {
    return (
      <div className="workspace-ai-panel print:hidden fixed bottom-5 right-5 z-40 w-96 max-w-[92vw] rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-3 shadow-2xl space-y-2.5 animate-in slide-in-from-bottom-4 duration-150">
        <div className="flex items-center justify-between pb-2 border-b border-[var(--border-subtle)]">
          <div className="flex items-center gap-2 min-w-0">
            <AiAvatar size="xs" isGenerating={isGenerating} />
            <span className="text-xs font-semibold text-[var(--text)] truncate">
              {activeConversation?.title || 'Docium AI'}
            </span>
          </div>

          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={() => updateAiPanelState(workspaceId, { mode: 'docked' })}
              className="p-1 rounded text-[var(--text-muted)] hover:text-[var(--text)] hover:bg-[var(--accent)]"
              title="Maximize to docked panel"
            >
              <Maximize2 className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              onClick={() => updateAiPanelState(workspaceId, { mode: 'minimized' })}
              className="p-1 rounded text-[var(--text-muted)] hover:text-[var(--text)] hover:bg-[var(--accent)]"
              title="Minimize to icon"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <input
            type="text"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                updateAiPanelState(workspaceId, { mode: 'docked' });
                handleSendMessage();
              }
            }}
            placeholder="Ask Docium AI..."
            className="w-full rounded-xl border border-[var(--border)] bg-[var(--surface-elevated)] px-3 py-1.5 text-xs text-[var(--text)] outline-none focus:border-[var(--primary)]"
          />
          <button
            type="button"
            onClick={() => {
              updateAiPanelState(workspaceId, { mode: 'docked' });
              handleSendMessage();
            }}
            className="flex h-7 w-7 items-center justify-center rounded-xl bg-[var(--primary)] text-white hover:bg-[var(--primary-hover)] shrink-0 cursor-pointer shadow-xs"
          >
            <Send className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>
    );
  }

  // ==========================================
  // 3. DOCKED / FULL-WIDTH MODE
  // ==========================================
  const messages = activeMessages;
  const hasMessages = messages.length > 0;

  return (
    <div
      style={fullWidth ? undefined : { width: `${panelState.preferredWidth}px` }}
      className={`workspace-ai-panel print:hidden relative flex flex-col h-full bg-[var(--surface)] shrink-0 transition-[width] duration-75 ${
        fullWidth
          ? 'w-full rounded-2xl border border-[var(--border)] shadow-xs overflow-hidden'
          : 'border-l border-[var(--border)]'
      }`}
    >
      {/* Resizing Handle (only in side docked mode) */}
      {!fullWidth && (
        <div
          onMouseDown={handleMouseDownResize}
          className={`absolute left-0 top-0 bottom-0 w-1 cursor-col-resize hover:bg-[var(--primary)]/40 transition-colors z-30 ${
            isResizing ? 'bg-[var(--primary)]' : ''
          }`}
          title="Drag to resize panel"
        />
      )}

      {/* Hidden File Picker Input */}
      <input
        ref={fileInputRef}
        type="file"
        multiple
        accept=".pdf,.doc,.docx,.odt,.rtf,.xls,.xlsx,.xlsm,.ods,.csv,.tsv,.ppt,.pptx,.ppsx,.odp,.txt,.md,.markdown,.html,.htm,.json,.jsonl,.xml,.yaml,.yml,.toml,.ipynb,.epub,.eml,.tex,.log,.sql,.py,.js,.jsx,.ts,.tsx,.java,.c,.cpp,.cs,.go,.rs,.rb,.php,.sh,.ps1,.css,.scss,image/*"
        onChange={handleFileInputChange}
        className="hidden"
      />

      {/* Header */}
      <ChatHeader
        currentConversation={activeConversation}
        workspaceConversations={workspaceConversations}
        onSelectConversation={handleSelectConversation}
        onCreateNewConversation={handleCreateNewConversation}
        onRenameConversation={handleRenameConversation}
        onDeleteConversation={handleDeleteConversation}
        attachedSourcesCount={activeSources.length}
        sourcesOpen={sourcesOpen}
        onToggleSources={() => {
          setSourcesOpen((v) => !v);
          setArtifactsOpen(false);
        }}
        artifactsCount={workspaceArtifacts.length}
        artifactsOpen={artifactsOpen}
        onToggleArtifacts={() => {
          setArtifactsOpen((v) => !v);
          setSourcesOpen(false);
        }}
        onMinimize={() => updateAiPanelState(workspaceId, { mode: 'minimized' })}
        hideMinimize={hideMinimize || isGeneralChat}
        onToggleHistory={onToggleHistory}
        historyOpen={historyOpen}
      />

      {/* Sources Side Panel (Floating right drawer, flush below ChatHeader) */}
      <SourcesPanel
        isOpen={sourcesOpen}
        onClose={() => setSourcesOpen(false)}
        sources={activeSources}
        onRemoveSource={(id) => removeDocumentSource(workspaceId, id)}
      />

      {/* Artifacts & Media Side Panel (AI-generated images & charts only) */}
      <ArtifactsPanel
        isOpen={artifactsOpen}
        onClose={() => setArtifactsOpen(false)}
        artifacts={workspaceArtifacts}
        onInsertImageIntoDoc={documentFormat === 'doc' ? handleInsertGeneratedImageIntoDoc : undefined}
      />

      {/* Main Conversation Body */}
      <div className="flex-1 flex flex-col overflow-hidden relative">
        {/* Smooth Gemini-inspired ambient radial blue glow for new empty conversations */}
        <div
          aria-hidden="true"
          className={`pointer-events-none absolute inset-0 overflow-hidden transition-all duration-700 ease-out will-change-[opacity,transform] ${
            hasMessages ? 'opacity-0 scale-95' : 'opacity-100 scale-100'
          }`}
        >
          <div
            className="absolute inset-0"
            style={{
              background:
                'radial-gradient(ellipse 78% 58% at 50% 42%, rgba(37, 99, 235, 0.22) 0%, rgba(29, 78, 216, 0.10) 44%, rgba(15, 23, 42, 0) 76%)',
            }}
          />
          <div
            className="absolute -bottom-16 left-1/2 -translate-x-1/2 h-56 w-[88%] rounded-full blur-3xl opacity-45"
            style={{
              background:
                'radial-gradient(circle, rgba(59, 130, 246, 0.22) 0%, rgba(30, 58, 138, 0.08) 55%, transparent 80%)',
            }}
          />
        </div>

        {!hasMessages ? (
          <ChatEmptyState
            mode={isGeneralChat ? 'general' : 'workspace'}
            onSelectPrompt={(prompt) => handleSendMessage(prompt)}
          />
        ) : (
          <ChatMessageList
            messages={messages}
            conversationId={activeConversation?.id}
            isGenerating={isGenerating}
            streamingMessageId={streamingMessageId}
            editingMessageId={editingMessageId}
            onStartEditMessage={handleStartEditMessage}
            onRegenerate={stableRegenerate}
            onUndoResponse={stableUndoLatestResponse}
            onEditMessage={stableEditMessage}
            onRetry={stableRetry}
            onInsertImageIntoDoc={documentFormat === 'doc' ? handleInsertGeneratedImageIntoDoc : undefined}
            messagesEndRef={messagesEndRef}
          />
        )}
      </div>

      {/* Bottom Composer */}
      <ChatComposer
        input={input}
        onChangeInput={setInput}
        onSend={() => handleSendMessage()}
        onStop={handleStopGeneration}
        isGenerating={isGenerating}
        isEditingMessage={Boolean(editingMessageId)}
        onCancelEditMessage={handleCancelEditMessage}
        attachments={composerAttachments}
        onRemoveAttachment={handleRemoveAttachment}
        onTriggerFileUpload={handleTriggerFileUpload}
        onAddUrlSource={handleAddUrlSource}
        isUploadingFiles={isUploadingFiles}
        uploadError={uploadError}
        onDismissUploadError={() => setUploadError(null)}
        onDropFiles={uploadAttachmentFiles}
        enabledTools={effectiveEnabledTools}
        toolAvailability={{
          internetSearch: isSearchConfigured,
          imageGeneration: isImageGenConfigured,
          chartsAndData: true,
        }}
        onToggleTool={handleToggleTool}
        enabledIntegrations={{
          github: effectiveEnabledTools.github,
          gdrive: effectiveEnabledTools.gdrive,
        }}
        integrationStatus={{
          github: {
            connected: isGithubConnected,
            accountLabel: integrations?.github?.accountLabel,
          },
          gdrive: {
            connected: isGdriveConnected,
            accountLabel: integrations?.gdrive?.accountLabel,
          },
        }}
        onToggleIntegration={(id, val) => handleToggleTool(id, val)}
        currentProviderId={convProviderId}
        currentModelId={convModelId}
        onSelectModel={handleSelectModel}
        workspaceId={workspaceId}
        workspaceSources={activeSources}
        onMentionSelect={handleMentionSelect}
      />
    </div>
  );
});
