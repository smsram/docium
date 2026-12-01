'use client';

import React, { useRef } from 'react';
import Link from 'next/link';
import Image from 'next/image';
import { showAppAlert } from '@/components/ui/AppDialog';
import {
  Table,
  ArrowLeft,
  Check,
  RefreshCw,
  Undo2,
  Redo2,
  Share2,
  Download,
  Upload,
  MoreVertical,
  Star,
  FileSpreadsheet,
  FileDown,
  FileText,
  Printer,
  History,
  BarChart3,
  Search,
  ChevronDown,
} from 'lucide-react';
import { Dropdown, DropdownItem } from '@/components/ui/Dropdown';

interface SpreadsheetTopBarProps {
  title: string;
  onTitleChange: (newTitle: string) => void;
  saveStatus: 'saved' | 'saving' | 'error';
  starred?: boolean;
  onToggleStar: () => void;
  showBackToHome?: boolean;
  aiDocked: boolean;
  onToggleAiPanel: () => void;
  onUndo: () => void;
  onRedo: () => void;
  canUndo: boolean;
  canRedo: boolean;
  onExportXlsx: () => void;
  onExportCsv: () => void;
  onExportTsv: () => void;
  onExportHtml: () => void;
  onPrint: () => void;
  onImportFile: (file: File) => void;
  onOpenVersionHistory: () => void;
  onOpenStatsModal: () => void;
  onOpenFindReplace: () => void;
}

export function SpreadsheetTopBar({
  title,
  onTitleChange,
  saveStatus,
  starred = false,
  onToggleStar,
  showBackToHome = true,
  aiDocked,
  onToggleAiPanel,
  onUndo,
  onRedo,
  canUndo,
  canRedo,
  onExportXlsx,
  onExportCsv,
  onExportTsv,
  onExportHtml,
  onPrint,
  onImportFile,
  onOpenVersionHistory,
  onOpenStatsModal,
  onOpenFindReplace,
}: SpreadsheetTopBarProps) {
  const fileInputRef = useRef<HTMLInputElement>(null);

  const handleShare = () => {
    navigator.clipboard.writeText(window.location.href);
    void showAppAlert('Spreadsheet share link copied to clipboard!', { title: 'Share Link Copied', tone: 'success' });
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      onImportFile(file);
      e.target.value = '';
    }
  };

  const exportDropdownItems: DropdownItem[] = [
    {
      id: 'export-xlsx',
      label: 'Excel Workbook',
      sublabel: 'Multi-sheet with formulas & styles',
      badge: 'XLSX',
      icon: FileSpreadsheet,
      onClick: onExportXlsx,
    },
    {
      id: 'export-pdf',
      label: 'Print / Save as PDF',
      sublabel: 'Paginated spreadsheet layout',
      badge: 'PDF',
      icon: Printer,
      onClick: onPrint,
    },
    {
      id: 'export-csv',
      label: 'Comma-Separated Values',
      sublabel: 'Active sheet plain data',
      badge: '.csv',
      icon: FileDown,
      onClick: onExportCsv,
    },
    {
      id: 'export-tsv',
      label: 'Tab-Separated Values',
      sublabel: 'Active sheet tab delimited',
      badge: '.tsv',
      icon: FileText,
      onClick: onExportTsv,
    },
    {
      id: 'export-html',
      label: 'Web Page Table',
      sublabel: 'Styled HTML workbook',
      badge: '.html',
      icon: FileText,
      onClick: onExportHtml,
    },
  ];

  const moreDropdownItems: DropdownItem[] = [
    {
      id: 'import-file',
      label: 'Import Spreadsheet (.xlsx, .csv, .tsv)',
      icon: Upload,
      onClick: () => fileInputRef.current?.click(),
    },
    {
      id: 'find-replace',
      label: 'Find & Replace (Ctrl+H)',
      icon: Search,
      onClick: onOpenFindReplace,
    },
    {
      id: 'version-history',
      label: 'Version History & Snapshots',
      icon: History,
      onClick: onOpenVersionHistory,
    },
    {
      id: 'stats',
      label: 'Workbook Statistics',
      icon: BarChart3,
      onClick: onOpenStatsModal,
    },
    {
      id: 'print',
      label: 'Print Workbook (Ctrl+P)',
      icon: Printer,
      separator: true,
      onClick: onPrint,
    },
  ];

  return (
    <div className="flex h-12 items-center justify-between border-b border-[var(--border)] bg-[var(--surface)] px-3 text-xs text-[var(--text)] select-none shrink-0 print:hidden">
      <input
        ref={fileInputRef}
        type="file"
        accept=".xlsx,.xlsm,.csv,.tsv"
        className="hidden"
        onChange={handleFileChange}
      />

      {/* Left: Navigation, Title, Save Status & Quick Undo/Redo */}
      <div className="flex items-center gap-2 min-w-0">
        {showBackToHome && (
          <Link
            href="/"
            className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--border)] bg-[var(--surface-elevated)] px-2.5 py-1 text-xs font-medium text-[var(--text-muted)] hover:text-[var(--text)] hover:bg-[var(--accent)] transition-colors mr-1 shrink-0"
            title="Back to home"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">Home</span>
          </Link>
        )}

        <Table className="h-4 w-4 text-[var(--primary)] shrink-0" />

        <input
          type="text"
          value={title}
          onChange={(e) => onTitleChange(e.target.value)}
          placeholder="Untitled Workbook"
          className="font-semibold text-sm text-[var(--text)] bg-transparent outline-none truncate hover:border-b hover:border-[var(--border)] focus:border-b focus:border-[var(--primary)] transition-all max-w-[200px] sm:max-w-xs md:max-w-sm"
        />

        <div className="flex items-center gap-1 text-[11px] font-mono shrink-0 pl-1">
          {saveStatus === 'saving' ? (
            <span className="flex items-center gap-1 text-amber-600 dark:text-amber-400">
              <RefreshCw className="h-3 w-3 animate-spin" />
              <span className="hidden sm:inline">Saving...</span>
            </span>
          ) : (
            <span className="flex items-center gap-1 text-emerald-700 dark:text-emerald-400">
              <Check className="h-3 w-3" />
              <span className="hidden md:inline text-[10px]">Saved</span>
            </span>
          )}
        </div>

        <div className="hidden lg:flex items-center gap-0.5 ml-2 border-l border-[var(--border)] pl-2">
          <button
            type="button"
            onClick={onUndo}
            disabled={!canUndo}
            className="flex h-7 w-7 items-center justify-center rounded hover:bg-[var(--accent)] disabled:opacity-30 cursor-pointer"
            title="Undo (Ctrl+Z)"
          >
            <Undo2 className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onClick={onRedo}
            disabled={!canRedo}
            className="flex h-7 w-7 items-center justify-center rounded hover:bg-[var(--accent)] disabled:opacity-30 cursor-pointer"
            title="Redo (Ctrl+Y)"
          >
            <Redo2 className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>

      {/* Right: Star, History, Export, Share, More, Docium AI */}
      <div className="flex items-center gap-1.5 sm:gap-2">
        <button
          type="button"
          onClick={onToggleStar}
          className={`rounded p-1.5 transition-colors cursor-pointer ${
            starred
              ? 'text-amber-500 hover:bg-amber-50 dark:hover:bg-amber-950/20'
              : 'text-[var(--text-muted)] hover:bg-[var(--accent)] hover:text-[var(--text)]'
          }`}
          title={starred ? 'Starred' : 'Star workbook'}
        >
          <Star className={`h-4 w-4 ${starred ? 'fill-amber-500' : ''}`} />
        </button>

        <button
          type="button"
          onClick={onOpenVersionHistory}
          className="hidden md:flex items-center gap-1.5 rounded-lg border border-[var(--border)] bg-[var(--surface)] px-2.5 py-1 text-xs font-medium text-[var(--text-muted)] hover:text-[var(--text)] hover:bg-[var(--accent)] transition-colors cursor-pointer"
          title="Version History & Snapshots"
        >
          <History className="h-3.5 w-3.5 text-[var(--primary)]" />
          <span className="hidden lg:inline">History</span>
        </button>

        <Dropdown
          align="right"
          menuWidth="w-60"
          items={exportDropdownItems}
          trigger={
            <div
              className="flex items-center gap-1.5 rounded-lg border border-[var(--border)] bg-[var(--surface)] px-2.5 py-1 text-xs font-medium text-[var(--text)] hover:bg-[var(--accent)] transition-colors shadow-2xs cursor-pointer"
              title="Export Workbook"
            >
              <Download className="h-3.5 w-3.5 text-[var(--primary)]" />
              <span className="hidden sm:inline">Export</span>
              <ChevronDown className="h-2.5 w-2.5 opacity-60" />
            </div>
          }
        />

        <button
          type="button"
          onClick={handleShare}
          className="hidden sm:flex items-center gap-1.5 rounded-lg border border-[var(--border)] bg-[var(--surface)] px-2.5 py-1 text-xs font-medium text-[var(--text)] hover:bg-[var(--accent)] transition-colors shadow-2xs cursor-pointer"
        >
          <Share2 className="h-3.5 w-3.5 text-[var(--primary)]" />
          <span>Share</span>
        </button>

        <Dropdown
          align="right"
          menuWidth="w-64"
          items={moreDropdownItems}
          trigger={
            <div
              className="flex h-7 w-7 items-center justify-center rounded-lg border border-[var(--border)] bg-[var(--surface)] hover:bg-[var(--accent)] text-[var(--text-muted)] hover:text-[var(--text)] cursor-pointer"
              title="More Workbook Options"
            >
              <MoreVertical className="h-3.5 w-3.5" />
            </div>
          }
        />

        <button
          type="button"
          onClick={onToggleAiPanel}
          className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-xs font-medium transition-colors cursor-pointer ${
            aiDocked
              ? 'border-[var(--primary)] bg-[var(--primary-light)] text-[var(--primary)] font-semibold shadow-2xs'
              : 'border-[var(--border)] bg-[var(--surface)] text-[var(--text-muted)] hover:text-[var(--text)] hover:bg-[var(--accent)]'
          }`}
          title="Toggle Docium AI Panel"
        >
          <Image
            src="/docium-ai.png"
            alt="Docium AI"
            width={14}
            height={14}
            className="h-3.5 w-3.5 object-contain shrink-0"
            unoptimized
          />
          <span className="hidden sm:inline">Docium AI</span>
        </button>
      </div>
    </div>
  );
}

