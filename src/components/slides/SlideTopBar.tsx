'use client';

import React, { useRef } from 'react';
import Link from 'next/link';
import Image from 'next/image';
import { showAppAlert } from '@/components/ui/AppDialog';
import {
  Presentation,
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
  FileDown,
  FileText,
  Printer,
  History,
  BarChart3,
  Search,
  ChevronDown,
  Play,
  MonitorPlay,
} from 'lucide-react';
import { Dropdown, DropdownItem } from '@/components/ui/Dropdown';

interface SlideTopBarProps {
  title: string;
  onTitleChange: (newTitle: string) => void;
  saveStatus: 'saved' | 'saving' | 'error';
  exportingLabel?: string | null;
  starred?: boolean;
  onToggleStar: () => void;
  showBackToHome?: boolean;
  aiDocked: boolean;
  onToggleAiPanel: () => void;
  onUndo: () => void;
  onRedo: () => void;
  canUndo: boolean;
  canRedo: boolean;
  onStartSlideshow: () => void;
  onStartPresenterView: () => void;
  onExportPptx: () => void;
  onExportPdf: (withNotes?: boolean) => void;
  onExportHtml: () => void;
  onPrint: (withNotes?: boolean) => void;
  onImportFile: (file: File) => void;
  onOpenVersionHistory: () => void;
  onOpenStatsModal: () => void;
  onOpenFindReplace: () => void;
}

export function SlideTopBar({
  title,
  onTitleChange,
  saveStatus,
  exportingLabel,
  starred = false,
  onToggleStar,
  showBackToHome = true,
  aiDocked,
  onToggleAiPanel,
  onUndo,
  onRedo,
  canUndo,
  canRedo,
  onStartSlideshow,
  onStartPresenterView,
  onExportPptx,
  onExportPdf,
  onExportHtml,
  onPrint,
  onImportFile,
  onOpenVersionHistory,
  onOpenStatsModal,
  onOpenFindReplace,
}: SlideTopBarProps) {
  const fileInputRef = useRef<HTMLInputElement>(null);

  const handleShare = () => {
    navigator.clipboard.writeText(window.location.href);
    void showAppAlert('Presentation link copied to clipboard!', { title: 'Share Link Copied', tone: 'success' });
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
      id: 'export-pptx',
      label: 'PowerPoint Presentation',
      sublabel: 'Native editable slide deck',
      badge: 'PPTX',
      icon: Presentation,
      onClick: onExportPptx,
    },
    {
      id: 'export-pdf',
      label: 'Download PDF Presentation',
      sublabel: 'Direct full-bleed PDF download (1 slide/page)',
      badge: 'PDF',
      icon: FileDown,
      onClick: () => onExportPdf(false),
    },
    {
      id: 'export-pdf-notes',
      label: 'Download PDF Handout (Notes)',
      sublabel: 'Slides with speaker notes underneath',
      badge: 'PDF',
      icon: FileDown,
      onClick: () => onExportPdf(true),
    },
    {
      id: 'export-html',
      label: 'Web Deck Presentation',
      sublabel: 'Self-contained HTML slide deck',
      badge: '.html',
      icon: FileText,
      onClick: onExportHtml,
    },
  ];

  const moreDropdownItems: DropdownItem[] = [
    {
      id: 'import-pptx',
      label: 'Import PowerPoint (.pptx)',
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
      label: 'Deck Statistics',
      icon: BarChart3,
      onClick: onOpenStatsModal,
    },
    {
      id: 'presenter',
      label: 'Presenter View (Speaker Notes)',
      icon: MonitorPlay,
      separator: true,
      onClick: onStartPresenterView,
    },
    {
      id: 'print-slides',
      label: 'Print Slides (Ctrl+P)',
      icon: Printer,
      separator: true,
      onClick: () => onPrint(false),
    },
    {
      id: 'print-handout',
      label: 'Print Handout with Notes',
      icon: Printer,
      onClick: () => onPrint(true),
    },
  ];

  return (
    <div className="flex h-12 items-center justify-between border-b border-[var(--border)] bg-[var(--surface)] px-3 text-xs text-[var(--text)] select-none shrink-0 print:hidden">
      <input
        ref={fileInputRef}
        type="file"
        accept=".pptx,.ppsx"
        className="hidden"
        onChange={handleFileChange}
      />

      {/* Left: Back, Icon, Editable Title, Save Badge, Quick Undo/Redo */}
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

        <Presentation className="h-4 w-4 text-amber-600 shrink-0" />

        <input
          type="text"
          value={title}
          onChange={(e) => onTitleChange(e.target.value)}
          placeholder="Untitled Presentation"
          className="font-semibold text-sm text-[var(--text)] bg-transparent outline-none truncate hover:border-b hover:border-[var(--border)] focus:border-b focus:border-[var(--primary)] transition-all max-w-[180px] sm:max-w-xs md:max-w-sm"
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

      {/* Right Actions */}
      <div className="flex items-center gap-1.5 shrink-0">
        <button
          type="button"
          onClick={onOpenVersionHistory}
          className="hidden sm:flex items-center gap-1 rounded-lg border border-[var(--border)] bg-[var(--surface-elevated)] px-2.5 py-1.5 text-xs font-medium text-[var(--text)] hover:bg-[var(--accent)] cursor-pointer"
          title="Version History & Snapshots"
        >
          <History className="h-3.5 w-3.5 text-[var(--primary)]" />
          <span className="hidden lg:inline">History</span>
        </button>

        <button
          type="button"
          onClick={onStartSlideshow}
          className="flex items-center gap-1.5 rounded-lg bg-[var(--primary)] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[var(--primary-hover)] transition-colors shadow-2xs cursor-pointer"
          title="Start Slide Show (F5)"
        >
          <Play className="h-3 w-3 fill-current" />
          <span>Present</span>
        </button>

        <button
          type="button"
          onClick={onStartPresenterView}
          className="hidden md:flex items-center gap-1 rounded-lg border border-[var(--border)] bg-[var(--surface-elevated)] px-2.5 py-1.5 text-xs font-medium text-[var(--text)] hover:bg-[var(--accent)] cursor-pointer"
          title="Presenter View (Speaker Notes + Next Slide + Timer)"
        >
          <MonitorPlay className="h-3.5 w-3.5 text-[var(--primary)]" />
          <span className="hidden xl:inline">Presenter</span>
        </button>

        <button
          type="button"
          onClick={onToggleStar}
          className="flex h-8 w-8 items-center justify-center rounded-lg hover:bg-[var(--accent)] transition-colors cursor-pointer"
          title={starred ? 'Remove from Starred' : 'Star Presentation'}
        >
          <Star className={`h-4 w-4 ${starred ? 'fill-amber-500 text-amber-500' : 'text-[var(--text-muted)]'}`} />
        </button>

        <Dropdown
          items={exportDropdownItems}
          align="right"
          menuWidth="w-64"
          trigger={
            <div className="flex items-center gap-1.5 rounded-lg border border-[var(--border)] bg-[var(--surface-elevated)] px-2.5 py-1.5 font-medium hover:bg-[var(--accent)] transition-colors cursor-pointer">
              {exportingLabel ? (
                <>
                  <RefreshCw className="h-3.5 w-3.5 animate-spin text-[var(--primary)]" />
                  <span className="text-[var(--primary)] font-semibold">{exportingLabel}</span>
                </>
              ) : (
                <>
                  <Download className="h-3.5 w-3.5 text-[var(--primary)]" />
                  <span className="hidden sm:inline">Export</span>
                  <ChevronDown className="h-3 w-3 opacity-60" />
                </>
              )}
            </div>
          }
        />

        <button
          type="button"
          onClick={handleShare}
          className="hidden sm:flex items-center gap-1.5 rounded-lg border border-[var(--border)] bg-[var(--surface-elevated)] px-2.5 py-1.5 font-medium hover:bg-[var(--accent)] transition-colors cursor-pointer"
          title="Copy link"
        >
          <Share2 className="h-3.5 w-3.5 text-[var(--primary)]" />
          <span className="hidden xl:inline">Share</span>
        </button>

        <Dropdown
          items={moreDropdownItems}
          align="right"
          menuWidth="w-60"
          trigger={
            <div className="flex h-8 w-8 items-center justify-center rounded-lg border border-[var(--border)] bg-[var(--surface-elevated)] hover:bg-[var(--accent)] transition-colors cursor-pointer">
              <MoreVertical className="h-3.5 w-3.5" />
            </div>
          }
        />

        <button
          type="button"
          onClick={onToggleAiPanel}
          className={`flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 font-semibold transition-all cursor-pointer ${
            aiDocked
              ? 'border-[var(--primary)] bg-[var(--primary-light)] text-[var(--primary)] shadow-2xs'
              : 'border-[var(--border)] bg-[var(--surface)] text-[var(--text-muted)] hover:text-[var(--text)] hover:bg-[var(--accent)]'
          }`}
          title="Toggle Docium AI Panel"
        >
          <Image src="/docium-ai.svg" alt="Docium AI" width={14} height={14} className="h-3.5 w-3.5 object-contain shrink-0" unoptimized />
          <span className="hidden sm:inline">Docium AI</span>
        </button>
      </div>
    </div>
  );
}

