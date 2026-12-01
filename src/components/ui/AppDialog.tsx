'use client';

import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { AlertCircle, CheckCircle2, Info, AlertTriangle, X } from 'lucide-react';

export type AppDialogTone = 'info' | 'warning' | 'danger' | 'success';

export interface AppAlertOptions {
  title?: string;
  confirmLabel?: string;
  tone?: AppDialogTone;
}

export interface AppConfirmOptions {
  title?: string;
  confirmLabel?: string;
  cancelLabel?: string;
  tone?: AppDialogTone;
}

interface PendingDialog {
  kind: 'alert' | 'confirm';
  message: string;
  title: string;
  confirmLabel: string;
  cancelLabel: string;
  tone: AppDialogTone;
  resolve: (result: boolean) => void;
}

interface AppDialogContextValue {
  alert: (message: string, options?: AppAlertOptions) => Promise<void>;
  confirm: (message: string, options?: AppConfirmOptions) => Promise<boolean>;
}

const AppDialogContext = createContext<AppDialogContextValue | null>(null);

let globalDialogBridge: AppDialogContextValue | null = null;

/** Imperative custom alert modal (replaces native `window.alert`). */
export function showAppAlert(message: string, options?: AppAlertOptions): Promise<void> {
  if (globalDialogBridge) {
    return globalDialogBridge.alert(message, options);
  }
  return Promise.resolve();
}

/** Imperative custom confirm modal (replaces native `window.confirm`). */
export function showAppConfirm(message: string, options?: AppConfirmOptions): Promise<boolean> {
  if (globalDialogBridge) {
    return globalDialogBridge.confirm(message, options);
  }
  return Promise.resolve(false);
}

export function useAppDialog(): AppDialogContextValue {
  const ctx = useContext(AppDialogContext);
  if (!ctx) {
    return { alert: showAppAlert, confirm: showAppConfirm };
  }
  return ctx;
}

export function AppDialogProvider({ children }: { children: React.ReactNode }) {
  const [queue, setQueue] = useState<PendingDialog[]>([]);
  const active = queue[0] || null;
  const confirmBtnRef = useRef<HTMLButtonElement>(null);

  const enqueue = useCallback(
    (
      kind: 'alert' | 'confirm',
      message: string,
      options?: AppAlertOptions | AppConfirmOptions
    ): Promise<boolean> => {
      return new Promise<boolean>((resolve) => {
        const defaultTitle = kind === 'confirm' ? 'Confirm Action' : 'Notice';
        const tone: AppDialogTone =
          options?.tone || (kind === 'confirm' ? 'warning' : 'info');
        setQueue((prev) => [
          ...prev,
          {
            kind,
            message,
            title: options?.title || defaultTitle,
            confirmLabel: options?.confirmLabel || (kind === 'confirm' ? 'Continue' : 'OK'),
            cancelLabel:
              (options as AppConfirmOptions | undefined)?.cancelLabel || 'Cancel',
            tone,
            resolve,
          },
        ]);
      });
    },
    []
  );

  const alert = useCallback(
    async (message: string, options?: AppAlertOptions) => {
      await enqueue('alert', message, options);
    },
    [enqueue]
  );

  const confirm = useCallback(
    (message: string, options?: AppConfirmOptions) => enqueue('confirm', message, options),
    [enqueue]
  );

  useEffect(() => {
    globalDialogBridge = { alert, confirm };
    return () => {
      globalDialogBridge = null;
    };
  }, [alert, confirm]);

  const dismiss = useCallback((result: boolean) => {
    setQueue((prev) => {
      if (prev.length === 0) return prev;
      const [current, ...rest] = prev;
      current.resolve(result);
      return rest;
    });
  }, []);

  useEffect(() => {
    if (!active) return;
    const timer = setTimeout(() => {
      confirmBtnRef.current?.focus();
    }, 10);
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        dismiss(active.kind === 'alert');
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      clearTimeout(timer);
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [active, dismiss]);

  const toneIcon = active ? (
    active.tone === 'danger' ? (
      <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-rose-500/10 text-rose-500 border border-rose-500/20">
        <AlertTriangle className="h-4 w-4" />
      </div>
    ) : active.tone === 'warning' ? (
      <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-amber-500/10 text-amber-500 border border-amber-500/20">
        <AlertCircle className="h-4 w-4" />
      </div>
    ) : active.tone === 'success' ? (
      <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-emerald-500/10 text-emerald-500 border border-emerald-500/20">
        <CheckCircle2 className="h-4 w-4" />
      </div>
    ) : (
      <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[var(--primary-light)] text-[var(--primary)] border border-[var(--primary)]/20">
        <Info className="h-4 w-4" />
      </div>
    )
  ) : null;

  return (
    <AppDialogContext.Provider value={{ alert, confirm }}>
      {children}

      {active && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="docium-app-dialog-title"
          className="fixed inset-0 z-[10000] flex items-center justify-center bg-black/50 backdrop-blur-[2px] p-4 animate-in fade-in duration-150"
          onMouseDown={(e) => {
            if (e.target === e.currentTarget) {
              dismiss(active.kind === 'alert' ? true : false);
            }
          }}
        >
          <div className="w-full max-w-md rounded-2xl border border-[var(--border)] bg-[var(--surface)] shadow-2xl overflow-hidden animate-in zoom-in-95 duration-150">
            <div className="flex items-start justify-between gap-3 px-5 pt-5 pb-3">
              <div className="flex items-start gap-3 min-w-0">
                {toneIcon}
                <div className="min-w-0">
                  <h3
                    id="docium-app-dialog-title"
                    className="text-sm font-semibold text-[var(--text)] leading-snug"
                  >
                    {active.title}
                  </h3>
                  <p className="mt-1.5 text-xs text-[var(--text-muted)] leading-relaxed whitespace-pre-wrap break-words">
                    {active.message}
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={() => dismiss(active.kind === 'alert' ? true : false)}
                className="rounded-lg p-1 text-[var(--text-muted)] hover:bg-[var(--accent)] hover:text-[var(--text)] transition-colors cursor-pointer shrink-0"
                aria-label="Close dialog"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="flex items-center justify-end gap-2 px-5 py-3.5 bg-[var(--surface-elevated)] border-t border-[var(--border-subtle)]">
              {active.kind === 'confirm' && (
                <button
                  type="button"
                  onClick={() => dismiss(false)}
                  className="rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3.5 py-1.5 text-xs font-medium text-[var(--text-muted)] hover:text-[var(--text)] hover:bg-[var(--accent)] transition-colors cursor-pointer"
                >
                  {active.cancelLabel}
                </button>
              )}
              <button
                ref={confirmBtnRef}
                type="button"
                onClick={() => dismiss(true)}
                className={`rounded-xl px-4 py-1.5 text-xs font-semibold text-white transition-colors shadow-xs cursor-pointer ${
                  active.tone === 'danger'
                    ? 'bg-rose-600 hover:bg-rose-700'
                    : 'bg-[var(--primary)] hover:bg-[var(--primary-hover)]'
                }`}
              >
                {active.confirmLabel}
              </button>
            </div>
          </div>
        </div>
      )}
    </AppDialogContext.Provider>
  );
}

