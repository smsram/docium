'use client';

import React, { memo, useEffect, useSyncExternalStore } from 'react';
import Link from 'next/link';
import { useWorkspaceStore } from '@/lib/store';
import { DocumentEditor } from '@/components/editor/DocumentEditor';
import { SpreadsheetEditor } from '@/components/sheets/SpreadsheetEditor';
import { PresentationEditor } from '@/components/slides/PresentationEditor';
import { PdfViewer } from '@/components/pdf/PdfViewer';
import { WorkspaceSkeleton, inferWorkspaceTypeHint } from '@/components/workspace/WorkspaceSkeleton';
import {
  AlertCircle,
  Home,
} from 'lucide-react';

interface WorkspaceClientProps {
  itemId: string;
}

const emptySubscribe = () => () => {};

export function WorkspaceClient({ itemId }: WorkspaceClientProps) {
  // SSR-safe client mount + workspace-type hint, both via useSyncExternalStore
  // so there is no hydration mismatch and no setState-in-effect cascades.
  const mounted = useSyncExternalStore(
    emptySubscribe,
    () => true,
    () => false
  );
  const typeHint = useSyncExternalStore(
    emptySubscribe,
    () => inferWorkspaceTypeHint(itemId),
    () => null
  );
  const hasHydrated = useWorkspaceStore((s) => s._hasHydrated);

  // Targeted selector: re-render only when THIS item changes (not on every
  // unrelated store update like AI streaming, undo/redo in other docs, theme
  // flips, etc.). The returned object reference is stable otherwise.
  const item = useWorkspaceStore(
    (s) =>
      s.documents.find((d) => d.id === itemId) ||
      s.sheets.find((d) => d.id === itemId) ||
      s.slides.find((d) => d.id === itemId) ||
      s.pdfs.find((d) => d.id === itemId)
  );

  // Sync document title with item title
  useEffect(() => {
    if (hasHydrated && item?.title) {
      document.title = `${item.title} — Docium`;
    }
    return () => {
      document.title = 'Docium — AI Productivity Workspace';
    };
  }, [hasHydrated, item?.title]);

  // Stable SSR & initial IndexedDB hydration skeleton (prevents stale/empty title flash or premature writes)
  if (!mounted || !hasHydrated) {
    return <WorkspaceSkeleton type={typeHint} />;
  }

  if (!item) {
    return (
      <div className="h-screen w-screen flex flex-col items-center justify-center bg-[var(--background)] p-6 text-center space-y-4">
        <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-[var(--accent)] text-[var(--text-muted)] border border-[var(--border)]">
          <AlertCircle className="h-6 w-6 text-amber-500" />
        </div>
        <div className="space-y-1 max-w-sm">
          <h1 className="text-base font-semibold text-[var(--text)]">Workspace Not Found</h1>
          <p className="text-xs text-[var(--text-muted)] leading-relaxed">
            The workspace item you are trying to access ({itemId}) could not be located in your local storage. It may have been deleted.
          </p>
        </div>
        <Link
          href="/"
          className="inline-flex items-center gap-2 rounded-xl bg-[var(--primary)] text-white px-4 py-2 text-xs font-medium hover:bg-[var(--primary-hover)] transition-all shadow-xs"
        >
          <Home className="h-4 w-4" />
          <span>Return to Workspace Home</span>
        </Link>
      </div>
    );
  }

  return (
    <div className="docium-workspace-shell h-screen w-screen overflow-hidden flex flex-col bg-[var(--background)] text-[var(--text)]">
      <WorkspaceSurface type={item.type} itemId={itemId} />
    </div>
  );
}

/**
 * Memoized editor surface: props never change for a mounted workspace, so the
 * heavy editor trees never re-render because of a parent update — each editor
 * subscribes to the store itself for its own data.
 */
const WorkspaceSurface = memo(function WorkspaceSurface({
  type,
  itemId,
}: {
  type: 'doc' | 'sheet' | 'slide' | 'pdf';
  itemId: string;
}) {
  if (type === 'doc') {
    return <DocumentEditor documentId={itemId} showBackToHome={true} />;
  }
  if (type === 'sheet') {
    return <SpreadsheetEditor sheetDocId={itemId} showBackToHome={true} />;
  }
  if (type === 'slide') {
    return <PresentationEditor presentationId={itemId} showBackToHome={true} />;
  }
  return <PdfViewer pdfId={itemId} showBackToHome={true} />;
});
