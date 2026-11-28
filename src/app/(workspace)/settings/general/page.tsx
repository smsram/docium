'use client';

import React, { useState } from 'react';
import { useWorkspaceStore } from '@/lib/store';
import {
  SlidersHorizontal,
  Clock,
  Download,
  RotateCcw,
  Check,
  FileText,
  Table,
  Presentation,
  CheckCircle2,
} from 'lucide-react';

export default function GeneralSettingsPage() {
  const {
    appearanceSettings,
    updateAppearanceSettings,
    resetToSampleData,
    documents,
    sheets,
    slides,
  } = useWorkspaceStore();

  const [saved, setSaved] = useState(false);
  const [resetConfirm, setResetConfirm] = useState(false);

  const handleExportBackup = () => {
    const backupData = {
      version: '1.0',
      exportedAt: new Date().toISOString(),
      documents,
      sheets,
      slides,
    };
    const blob = new Blob([JSON.stringify(backupData, null, 2)], {
      type: 'application/json',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `docium-workspace-backup-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleReset = () => {
    resetToSampleData();
    setResetConfirm(false);
    setSaved(true);
    setTimeout(() => setSaved(false), 2500);
  };

  return (
    <div className="max-w-3xl space-y-4">
      {saved && (
        <div className="rounded-xl border border-emerald-500/30 bg-emerald-500/10 p-3 text-xs text-emerald-700 dark:text-emerald-400 flex items-center gap-2">
          <CheckCircle2 className="h-4 w-4" />
          <span>Preferences saved</span>
        </div>
      )}

      {/* Auto-save configuration */}
      <div className="rounded-xl border border-[var(--border)] bg-[var(--surface)] p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-[var(--accent)] text-[var(--primary)] shrink-0">
            <Clock className="h-4 w-4" />
          </div>
          <div>
            <h3 className="text-xs font-semibold text-[var(--text)]">Autosave Interval</h3>
            <p className="text-[11px] text-[var(--text-muted)]">Local storage sync frequency</p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          {[1, 2, 5, 10].map((sec) => (
            <button
              key={sec}
              onClick={() => updateAppearanceSettings({ autoSaveInterval: sec })}
              className={`rounded-lg border px-2.5 py-1 text-xs font-medium transition-colors cursor-pointer ${
                appearanceSettings.autoSaveInterval === sec
                  ? 'border-[var(--primary)] bg-[var(--primary-light)] text-[var(--primary)] font-semibold'
                  : 'border-[var(--border)] bg-[var(--surface-elevated)] text-[var(--text-muted)] hover:text-[var(--text)]'
              }`}
            >
              {sec}s
            </button>
          ))}
        </div>
      </div>

      {/* Data Backup & Export */}
      <div className="rounded-xl border border-[var(--border)] bg-[var(--surface)] p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-[var(--accent)] text-[var(--primary)] shrink-0">
            <Download className="h-4 w-4" />
          </div>
          <div>
            <h3 className="text-xs font-semibold text-[var(--text)]">Workspace Backup</h3>
            <p className="text-[11px] text-[var(--text-muted)]">
              {documents.length} docs · {sheets.length} sheets · {slides.length} slides
            </p>
          </div>
        </div>

        <button
          onClick={handleExportBackup}
          className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--border)] bg-[var(--surface-elevated)] px-3 py-1.5 text-xs font-medium text-[var(--text)] hover:bg-[var(--accent)] hover:border-[var(--primary)] transition-colors cursor-pointer"
        >
          <Download className="h-3.5 w-3.5 text-[var(--primary)]" />
          <span>Export JSON</span>
        </button>
      </div>

      {/* Reset Sample Data */}
      <div className="rounded-xl border border-[var(--border)] bg-[var(--surface)] p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-rose-500/10 text-rose-500 shrink-0">
            <RotateCcw className="h-4 w-4" />
          </div>
          <div>
            <h3 className="text-xs font-semibold text-[var(--text)]">Reset Workspace</h3>
            <p className="text-[11px] text-[var(--text-muted)]">Restore default sample items</p>
          </div>
        </div>

        {resetConfirm ? (
          <div className="flex items-center gap-2">
            <button
              onClick={handleReset}
              className="rounded-lg bg-rose-600 text-white px-3 py-1.5 text-xs font-semibold hover:bg-rose-700 transition-colors cursor-pointer"
            >
              Confirm Reset
            </button>
            <button
              onClick={() => setResetConfirm(false)}
              className="rounded-lg border border-[var(--border)] px-3 py-1.5 text-xs font-medium text-[var(--text-muted)] hover:text-[var(--text)] cursor-pointer"
            >
              Cancel
            </button>
          </div>
        ) : (
          <button
            onClick={() => setResetConfirm(true)}
            className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--border)] bg-[var(--surface-elevated)] px-3 py-1.5 text-xs font-medium text-[var(--text-muted)] hover:text-rose-500 hover:border-rose-300 transition-colors cursor-pointer"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            <span>Reset</span>
          </button>
        )}
      </div>
    </div>
  );
}

