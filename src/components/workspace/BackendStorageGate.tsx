'use client';

import React from 'react';
import { useWorkspaceStore } from '@/lib/store';
import { initializeAuthoritativeWorkspace } from '@/lib/storage/backendSync';
import { AppRouteSkeleton } from '@/components/workspace/AppRouteSkeleton';
import { AlertTriangle, RefreshCw } from 'lucide-react';

export function BackendStorageGate({ children }: { children: React.ReactNode }) {
  const backendStatus = useWorkspaceStore((s) => s.backendStatus);
  const backendError = useWorkspaceStore((s) => s.backendError);

  if (backendStatus === 'ready') {
    return <div key="ready" className="contents">{children}</div>;
  }

  return (
    <>
      {backendStatus === 'error' ? (
        <div className="flex flex-col items-center justify-center h-full w-full p-8 text-center">
          <div className="max-w-md rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-6 space-y-4 shadow-sm">
            <div className="mx-auto w-10 h-10 rounded-full bg-red-500/10 text-red-500 flex items-center justify-center">
              <AlertTriangle className="w-5 h-5" />
            </div>
            <div className="space-y-1.5">
              <h2 className="text-base font-semibold text-[var(--text)]">
                Local Docium Storage Unavailable
              </h2>
              <p className="text-xs text-[var(--text-muted)] leading-relaxed">
                {backendError ||
                  'Docium could not connect to its local backend storage service. Editing is paused safely to prevent conflicting data.'}
              </p>
            </div>
            <button
              type="button"
              onClick={() => void initializeAuthoritativeWorkspace()}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-[var(--primary)] text-white text-xs font-semibold hover:opacity-90 cursor-pointer"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              Retry Connection
            </button>
          </div>
        </div>
      ) : (
        <AppRouteSkeleton />
      )}
      {/* Keep segment children rendered in the SSR/initial tree so Next.js segment validation sees it */}
      <div key="pending" className="hidden" aria-hidden="true">
        {children}
      </div>
    </>
  );
}

