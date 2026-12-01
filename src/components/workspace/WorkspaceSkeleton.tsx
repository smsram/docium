'use client';

import React, { useSyncExternalStore } from 'react';

export type WorkspaceTypeHint = 'doc' | 'sheet' | 'slide' | 'pdf' | null;

const ITEM_TYPES_STORAGE_KEY = 'docium-workspace-storage-v1-item-types';
const emptySubscribe = () => () => {};

/**
 * Infers workspace type synchronously from localStorage index or deterministic ID prefix
 * (`doc-*`, `sheet-*`, `slide-*`, `pdf-*`) so the matching skeleton renders immediately.
 */
export function inferWorkspaceTypeHint(itemId?: string | null): WorkspaceTypeHint {
  if (typeof window !== 'undefined' && itemId) {
    try {
      const raw = window.localStorage.getItem(ITEM_TYPES_STORAGE_KEY);
      if (raw) {
        const map = JSON.parse(raw) as Record<string, string>;
        const mapped = map[itemId];
        if (mapped === 'doc' || mapped === 'sheet' || mapped === 'slide' || mapped === 'pdf') {
          return mapped;
        }
      }
    } catch {
      // Ignore storage read errors
    }
  }

  if (itemId) {
    if (itemId.startsWith('sheet-')) return 'sheet';
    if (itemId.startsWith('slide-')) return 'slide';
    if (itemId.startsWith('pdf-')) return 'pdf';
    if (itemId.startsWith('doc-')) return 'doc';
  }

  return null;
}

function inferTypeFromLocation(): WorkspaceTypeHint {
  if (typeof window === 'undefined') return null;
  const parts = window.location.pathname.split('/').filter(Boolean);
  if (parts[0] === 'workspace' && parts[1]) {
    return inferWorkspaceTypeHint(parts[1]);
  }
  if (parts[0] === 'sheets') return 'sheet';
  if (parts[0] === 'slides') return 'slide';
  if (parts[0] === 'docs') return 'doc';
  return null;
}

function SkeletonTopBar() {
  return (
    <div className="h-12 border-b border-[var(--border)] bg-[var(--surface)] px-4 flex items-center justify-between shrink-0">
      <div className="flex items-center gap-3">
        <div className="h-6 w-16 bg-[var(--accent)] rounded-lg" />
        <div className="h-4 w-4 bg-[var(--accent)] rounded" />
        <div className="h-5 w-44 bg-[var(--accent)] rounded" />
      </div>
      <div className="flex items-center gap-2">
        <div className="h-7 w-20 bg-[var(--accent)] rounded-lg" />
        <div className="h-7 w-20 bg-[var(--accent)] rounded-lg" />
        <div className="h-7 w-24 bg-[var(--accent)] rounded-lg" />
      </div>
    </div>
  );
}

function SkeletonRibbon() {
  return (
    <div className="h-16 border-b border-[var(--border)] bg-[var(--surface)] px-4 flex items-center gap-3 shrink-0 overflow-hidden">
      <div className="h-7 w-32 bg-[var(--accent)] rounded-lg" />
      <div className="h-7 w-20 bg-[var(--accent)] rounded-lg" />
      <div className="h-7 w-28 bg-[var(--accent)] rounded-lg" />
      <div className="h-7 w-36 bg-[var(--accent)] rounded-lg" />
      <div className="h-7 w-24 bg-[var(--accent)] rounded-lg hidden md:block" />
    </div>
  );
}

/** Type-aware hydration skeleton so every workspace loads with its own layout shape. */
export function WorkspaceSkeleton({ type }: { type: WorkspaceTypeHint }) {
  return (
    <div className="h-screen w-screen flex flex-col bg-[var(--background)] animate-pulse select-none overflow-hidden">
      <SkeletonTopBar />

      {type === 'sheet' ? (
        <>
          {/* Sheet Toolbar / Formula bar */}
          <SkeletonRibbon />
          <div className="h-8 border-b border-[var(--border)] bg-[var(--surface)] px-4 flex items-center gap-3 shrink-0">
            <div className="h-5 w-16 bg-[var(--accent)] rounded border border-[var(--border)]" />
            <div className="h-5 w-4 bg-[var(--accent)] rounded-sm" />
            <div className="h-5 flex-1 max-w-md bg-[var(--accent)] rounded" />
          </div>
          {/* Full-width Spreadsheet grid */}
          <div className="flex-1 overflow-hidden bg-[var(--surface)] flex flex-col">
            <div className="flex shrink-0 border-b border-[var(--border)] bg-[var(--accent)]/60">
              <div className="w-11 shrink-0 border-r border-[var(--border)] h-6" />
              {['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H', 'I', 'J'].map((c) => (
                <div key={c} className="flex-1 min-w-0 h-6 border-r border-[var(--border)] flex items-center justify-center text-[10px] text-[var(--text-muted)]/60">
                  {c}
                </div>
              ))}
            </div>
            {Array.from({ length: 18 }).map((_, r) => (
              <div key={r} className="flex flex-1 min-h-[24px] border-b border-[var(--border)]">
                <div className="w-11 shrink-0 border-r border-[var(--border)] bg-[var(--accent)]/40 flex items-center justify-center text-[10px] text-[var(--text-muted)]/60">
                  {r + 1}
                </div>
                {Array.from({ length: 10 }).map((_, c) => (
                  <div
                    key={c}
                    className={`flex-1 min-w-0 border-r border-[var(--border)] ${r === 0 ? 'bg-[var(--accent)]/45' : r % 4 === c % 3 ? 'bg-[var(--accent)]/25' : ''}`}
                  />
                ))}
              </div>
            ))}
          </div>
        </>
      ) : type === 'slide' ? (
        <>
          <SkeletonRibbon />
          {/* Slide filmstrip rail + 16:9 presentation stage */}
          <div className="flex-1 flex overflow-hidden">
            <div className="w-44 shrink-0 border-r border-[var(--border)] bg-[var(--surface)] p-3 space-y-3 overflow-hidden">
              {Array.from({ length: 5 }).map((_, i) => (
                <div
                  key={i}
                  className={`aspect-video rounded-md border border-[var(--border)] bg-[var(--accent)]/30 p-2 space-y-1.5 ${
                    i === 0 ? 'ring-2 ring-[var(--primary)]/50' : ''
                  }`}
                >
                  <div className="h-1.5 w-2/3 bg-[var(--accent)] rounded" />
                  <div className="h-1.5 w-1/2 bg-[var(--accent)] rounded" />
                </div>
              ))}
            </div>
            <div className="flex-1 flex items-center justify-center p-8">
              <div className="w-full max-w-3xl aspect-video rounded-xl border border-[var(--border)] bg-[var(--surface)] shadow-md opacity-75 p-10 flex flex-col justify-center gap-4">
                <div className="h-7 w-3/5 bg-[var(--accent)] rounded" />
                <div className="h-4 w-4/5 bg-[var(--accent)] rounded" />
                <div className="h-4 w-2/3 bg-[var(--accent)] rounded" />
                <div className="flex gap-4 mt-2">
                  <div className="h-20 w-32 bg-[var(--accent)] rounded-lg" />
                  <div className="h-20 w-32 bg-[var(--accent)] rounded-lg" />
                  <div className="h-20 w-32 bg-[var(--accent)] rounded-lg hidden sm:block" />
                </div>
              </div>
            </div>
          </div>
        </>
      ) : type === 'pdf' ? (
        <>
          {/* PDF toolbar */}
          <div className="h-11 border-b border-[var(--border)] bg-[var(--surface)] px-4 flex items-center justify-center gap-3 shrink-0">
            <div className="h-7 w-24 bg-[var(--accent)] rounded-lg" />
            <div className="h-7 w-14 bg-[var(--accent)] rounded-lg" />
            <div className="h-7 w-24 bg-[var(--accent)] rounded-lg" />
          </div>
          <div className="flex-1 overflow-hidden flex items-start justify-center p-6">
            <div className="w-[680px] max-w-full h-full min-h-[400px] bg-[var(--surface)] border border-[var(--border)] rounded-sm shadow-md opacity-60 flex flex-col p-10 space-y-3">
              <div className="h-6 w-1/2 bg-[var(--accent)] rounded mx-auto" />
              <div className="h-3 w-full bg-[var(--accent)] rounded mt-3" />
              {Array.from({ length: 10 }).map((_, i) => (
                <div key={i} className={`h-3 bg-[var(--accent)] rounded ${i % 3 === 0 ? 'w-5/6' : 'w-full'}`} />
              ))}
            </div>
          </div>
        </>
      ) : (
        <>
          <SkeletonRibbon />
          {/* Document paper canvas */}
          <div className="flex-1 flex items-center justify-center p-8 bg-[var(--background)]">
            <div className="w-[816px] h-[950px] max-w-full bg-[var(--surface)] border border-[var(--border)] rounded-sm shadow-md opacity-60 flex flex-col p-12 space-y-4">
              <div className="h-8 w-2/5 bg-[var(--accent)] rounded" />
              <div className="h-4 w-full bg-[var(--accent)] rounded" />
              <div className="h-4 w-5/6 bg-[var(--accent)] rounded" />
              <div className="h-4 w-4/6 bg-[var(--accent)] rounded" />
              <div className="h-28 w-full bg-[var(--accent)] rounded mt-4" />
            </div>
          </div>
        </>
      )}
    </div>
  );
}

/**
 * Suspense fallback used by `/workspace/[itemId]/page.tsx` so even before `params` resolves
 * on client navigation/reload, the browser immediately shows the matching workspace skeleton.
 */
export function WorkspaceSkeletonFallback() {
  const inferred = useSyncExternalStore(
    emptySubscribe,
    inferTypeFromLocation,
    () => null
  );
  return <WorkspaceSkeleton type={inferred} />;
}

