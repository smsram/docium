'use client';

import React, { useRef, useState } from 'react';
import { useWorkspaceStore } from '@/lib/store';
import { Toggle } from '@/components/ui/Toggle';
import { Select } from '@/components/ui/Select';
import { showAppAlert, showAppConfirm } from '@/components/ui/AppDialog';
import {
  Download,
  Upload,
  Trash2,
  RotateCcw,
  FileText,
  Table2,
  Presentation,
  Globe,
  Clock,
  Check,
} from 'lucide-react';
import { cn } from '@/lib/utils';
import { SoftwareUpdateCard } from '@/components/settings/SoftwareUpdateCard';

export default function GeneralSettingsPage() {
  const {
    generalSettings,
    updateGeneralSettings,
    appearanceSettings,
    updateAppearanceSettings,
    clearAllWorkspaceData,
    resetToSampleData,
    documents,
    sheets,
    slides,
    pdfs,
    generalConversations,
  } = useWorkspaceStore();

  const [savedIndicator, setSavedIndicator] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const flashSaved = (label: string) => {
    setSavedIndicator(label);
    setTimeout(() => setSavedIndicator((prev) => (prev === label ? null : prev)), 1800);
  };

  const handleExportData = () => {
    const state = useWorkspaceStore.getState();
    const data = {
      version: 1,
      exportedAt: new Date().toISOString(),
      documents: state.documents,
      sheets: state.sheets,
      slides: state.slides,
      pdfs: state.pdfs,
      projects: state.projects,
      sources: state.sources,
      generalConversations: state.generalConversations,
      generalSettings: state.generalSettings,
      appearanceSettings: state.appearanceSettings,
      integrations: state.integrations,
    };
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `docium-workspace-backup-${new Date().toISOString().split('T')[0]}.json`;
    a.click();
    URL.revokeObjectURL(url);
    flashSaved('Backup exported');
  };

  const handleImportData = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    e.target.value = '';
    try {
      const text = await file.text();
      const parsed = JSON.parse(text);
      if (!parsed || typeof parsed !== 'object') {
        await showAppAlert('The selected file is not a valid Docium workspace JSON backup.', {
          title: 'Invalid backup file',
          tone: 'danger',
        });
        return;
      }

      const confirmed = await showAppConfirm(
        'This will merge or replace your current documents, spreadsheets, presentations, and settings with the contents of this backup.',
        {
          title: 'Import workspace backup?',
          confirmLabel: 'Import Backup',
        }
      );
      if (!confirmed) return;

      useWorkspaceStore.setState((prev) => ({
        documents: Array.isArray(parsed.documents) ? parsed.documents : prev.documents,
        sheets: Array.isArray(parsed.sheets) ? parsed.sheets : prev.sheets,
        slides: Array.isArray(parsed.slides) ? parsed.slides : prev.slides,
        pdfs: Array.isArray(parsed.pdfs) ? parsed.pdfs : prev.pdfs,
        projects: Array.isArray(parsed.projects) ? parsed.projects : prev.projects,
        sources: Array.isArray(parsed.sources) ? parsed.sources : prev.sources,
        generalConversations: Array.isArray(parsed.generalConversations)
          ? parsed.generalConversations
          : prev.generalConversations,
        generalSettings: parsed.generalSettings
          ? { ...prev.generalSettings, ...parsed.generalSettings }
          : prev.generalSettings,
        appearanceSettings: parsed.appearanceSettings
          ? { ...prev.appearanceSettings, ...parsed.appearanceSettings }
          : prev.appearanceSettings,
        integrations: parsed.integrations
          ? { ...prev.integrations, ...parsed.integrations }
          : prev.integrations,
      }));
      flashSaved('Backup imported');
    } catch {
      await showAppAlert('Could not parse the selected JSON file.', {
        title: 'Import failed',
        tone: 'danger',
      });
    }
  };

  const handleClearAll = async () => {
    const confirmed = await showAppConfirm(
      'This will permanently delete all documents, spreadsheets, presentations, PDFs, and workspace chat history. API keys and settings will be preserved.',
      {
        title: 'Clear all workspace data?',
        confirmLabel: 'Clear Everything',
        tone: 'danger',
      }
    );
    if (!confirmed) return;
    clearAllWorkspaceData();
    flashSaved('Workspace cleared');
  };

  const handleLoadSamples = async () => {
    const confirmed = await showAppConfirm(
      'This will populate your library with sample documents, spreadsheets, and presentations.',
      {
        title: 'Load sample workspace files?',
        confirmLabel: 'Load Samples',
      }
    );
    if (!confirmed) return;
    resetToSampleData();
    flashSaved('Sample files loaded');
  };

  const totalItems = documents.length + sheets.length + slides.length + pdfs.length;

  return (
    <div className="space-y-6 pb-12">
      <div className="flex items-start justify-between gap-4">
        <div>
          <h1 className="text-xl font-bold text-[var(--text)]">General Settings</h1>
          <p className="text-sm text-[var(--text-muted)] mt-1">
            Configure default workspace behavior, editor preferences, and local data management.
          </p>
        </div>
        {savedIndicator && (
          <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 text-xs font-medium border border-emerald-500/20">
            <Check className="w-3.5 h-3.5" />
            {savedIndicator}
          </div>
        )}
      </div>

      {/* Default Creation Preferences */}
      <div className="rounded-xl border border-[var(--border)] bg-[var(--surface)] p-5 space-y-5">
        <div>
          <h2 className="text-sm font-semibold text-[var(--text)]">Workspace Defaults</h2>
          <p className="text-xs text-[var(--text-muted)] mt-0.5">
            Applied automatically when creating new documents or starting from the Home composer.
          </p>
        </div>

        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-1 border-t border-[var(--border-subtle)]">
          <div>
            <p className="text-sm font-medium text-[var(--text)]">Default Home Format</p>
            <p className="text-xs text-[var(--text-muted)]">Initial workspace format selected on the Home prompt bar</p>
          </div>
          <div className="inline-flex rounded-lg border border-[var(--border)] bg-[var(--surface-2)] p-1 gap-1">
            {[
              { id: 'doc' as const, label: 'Document', icon: FileText },
              { id: 'sheet' as const, label: 'Sheet', icon: Table2 },
              { id: 'slide' as const, label: 'Slides', icon: Presentation },
            ].map((item) => {
              const Icon = item.icon;
              const active = generalSettings.defaultFormat === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => {
                    updateGeneralSettings({ defaultFormat: item.id });
                    flashSaved('Saved');
                  }}
                  className={cn(
                    'flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-medium transition-colors',
                    active
                      ? 'bg-[var(--primary)] text-white shadow-2xs'
                      : 'text-[var(--text-muted)] hover:text-[var(--text)]'
                  )}
                >
                  <Icon className="w-3.5 h-3.5" />
                  {item.label}
                </button>
              );
            })}
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-3 border-t border-[var(--border-subtle)]">
          <div>
            <label className="block text-xs font-medium text-[var(--text-muted)] mb-1.5">
              Default Document Page Size
            </label>
            <Select
              value={generalSettings.defaultPageSize}
              onChange={(val) => {
                updateGeneralSettings({ defaultPageSize: val as 'A4' | 'Letter' | 'Legal' });
                flashSaved('Saved');
              }}
              size="sm"
              options={[
                { value: 'A4', label: 'A4 (210 × 297 mm)' },
                { value: 'Letter', label: 'US Letter (8.5 × 11 in)' },
                { value: 'Legal', label: 'US Legal (8.5 × 14 in)' },
              ]}
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-[var(--text-muted)] mb-1.5">
              Default Page Orientation
            </label>
            <Select
              value={generalSettings.defaultOrientation}
              onChange={(val) => {
                updateGeneralSettings({ defaultOrientation: val as 'portrait' | 'landscape' });
                flashSaved('Saved');
              }}
              size="sm"
              options={[
                { value: 'portrait', label: 'Portrait' },
                { value: 'landscape', label: 'Landscape' },
              ]}
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-[var(--text-muted)] mb-1.5">
              Default Spreadsheet Currency
            </label>
            <Select
              value={generalSettings.currency}
              onChange={(val) => {
                updateGeneralSettings({ currency: val as 'USD' | 'EUR' | 'GBP' | 'INR' | 'JPY' });
                flashSaved('Saved');
              }}
              size="sm"
              options={[
                { value: 'USD', label: 'USD ($) — US Dollar' },
                { value: 'EUR', label: 'EUR (€) — Euro' },
                { value: 'GBP', label: 'GBP (£) — British Pound' },
                { value: 'INR', label: 'INR (₹) — Indian Rupee' },
                { value: 'JPY', label: 'JPY (¥) — Japanese Yen' },
              ]}
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-[var(--text-muted)] mb-1.5">
              Autosave Interval
            </label>
            <Select
              value={String(appearanceSettings.autoSaveInterval || 2000)}
              onChange={(val) => {
                updateAppearanceSettings({ autoSaveInterval: Number(val) });
                flashSaved('Saved');
              }}
              size="sm"
              options={[
                { value: '500', label: 'Instant (0.5 seconds)' },
                { value: '2000', label: 'Standard (2 seconds)' },
                { value: '5000', label: 'Relaxed (5 seconds)' },
                { value: '15000', label: 'Battery Saver (15 seconds)' },
              ]}
            />
          </div>
        </div>

        <div className="flex items-center justify-between pt-3 border-t border-[var(--border-subtle)]">
          <div>
            <p className="text-sm font-medium text-[var(--text)]">Spell Check in Document Editor</p>
            <p className="text-xs text-[var(--text-muted)]">Highlight spelling errors automatically while typing</p>
          </div>
          <Toggle
            checked={generalSettings.spellCheckByDefault}
            onChange={(checked) => {
              updateGeneralSettings({ spellCheckByDefault: checked });
              flashSaved('Saved');
            }}
          />
        </div>
      </div>

      {/* Software Updates */}
      <SoftwareUpdateCard onSaved={flashSaved} />

      {/* Backup & Local Storage Management */}
      <div className="rounded-xl border border-[var(--border)] bg-[var(--surface)] p-5 space-y-4">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="text-sm font-semibold text-[var(--text)]">Workspace Data & Backups</h2>
            <p className="text-xs text-[var(--text-muted)] mt-0.5">
              Currently storing {totalItems} workspace {totalItems === 1 ? 'file' : 'files'} and{' '}
              {generalConversations.length} general AI {generalConversations.length === 1 ? 'chat' : 'chats'} locally in IndexedDB.
            </p>
          </div>
          <span className="inline-flex items-center gap-1.5 text-[11px] font-medium px-2.5 py-1 rounded-full bg-[var(--surface-2)] text-[var(--text-muted)] border border-[var(--border-subtle)]">
            <Globe className="w-3 h-3" />
            Local-first storage
          </span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2 border-t border-[var(--border-subtle)]">
          <button
            type="button"
            onClick={handleExportData}
            className="flex items-center justify-between p-3.5 rounded-lg border border-[var(--border)] hover:bg-[var(--surface-2)] transition-colors text-left"
          >
            <div>
              <p className="text-sm font-medium text-[var(--text)]">Export JSON Backup</p>
              <p className="text-xs text-[var(--text-muted)]">Download all documents, sheets, slides, and settings</p>
            </div>
            <Download className="w-4 h-4 text-[var(--primary)] shrink-0 ml-2" />
          </button>

          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="flex items-center justify-between p-3.5 rounded-lg border border-[var(--border)] hover:bg-[var(--surface-2)] transition-colors text-left"
          >
            <div>
              <p className="text-sm font-medium text-[var(--text)]">Import JSON Backup</p>
              <p className="text-xs text-[var(--text-muted)]">Restore a previously exported workspace archive</p>
            </div>
            <Upload className="w-4 h-4 text-[var(--primary)] shrink-0 ml-2" />
          </button>
          <input
            ref={fileInputRef}
            type="file"
            accept="application/json,.json"
            onChange={handleImportData}
            className="hidden"
          />

          <button
            type="button"
            onClick={handleLoadSamples}
            className="flex items-center justify-between p-3.5 rounded-lg border border-[var(--border)] hover:bg-[var(--surface-2)] transition-colors text-left"
          >
            <div>
              <p className="text-sm font-medium text-[var(--text)]">Load Sample Workspace</p>
              <p className="text-xs text-[var(--text-muted)]">Populate library with starter demo documents</p>
            </div>
            <RotateCcw className="w-4 h-4 text-[var(--text-muted)] shrink-0 ml-2" />
          </button>

          <button
            type="button"
            onClick={handleClearAll}
            className="flex items-center justify-between p-3.5 rounded-lg border border-rose-500/30 bg-rose-500/5 hover:bg-rose-500/10 transition-colors text-left"
          >
            <div>
              <p className="text-sm font-medium text-rose-600 dark:text-rose-400">Clear All Workspace Data</p>
              <p className="text-xs text-[var(--text-muted)]">Remove all files and reset library to empty</p>
            </div>
            <Trash2 className="w-4 h-4 text-rose-600 dark:text-rose-400 shrink-0 ml-2" />
          </button>
        </div>
      </div>
    </div>
  );
}
