'use client';

import React from 'react';
import { ResearchSource } from '@/lib/types';
import {
  FileText,
  Link2,
  Image as ImageIcon,
  Table,
  Presentation,
  Trash2,
  RefreshCw,
  ExternalLink,
  Clock,
  AlertCircle,
  X,
  Paperclip,
} from 'lucide-react';

interface SourcesPanelProps {
  isOpen: boolean;
  onClose: () => void;
  sources: ResearchSource[];
  onRemoveSource: (sourceId: string) => void;
  onRetrySource?: (source: ResearchSource) => void;
}

export function SourcesPanel({
  isOpen,
  onClose,
  sources,
  onRemoveSource,
  onRetrySource,
}: SourcesPanelProps) {
  if (!isOpen) return null;

  const getSourceIcon = (type: string) => {
    switch (type) {
      case 'url':
        return Link2;
      case 'xlsx':
      case 'csv':
        return Table;
      case 'pptx':
        return Presentation;
      case 'image':
        return ImageIcon;
      default:
        return FileText;
    }
  };

  const getSourceIconColor = (src: ResearchSource) => {
    const t = (src.type || '').toLowerCase();
    const mime = (src.mimeType || '').toLowerCase();
    if (t === 'pdf' || mime === 'application/pdf' || src.title.toLowerCase().endsWith('.pdf')) return 'text-rose-500';
    if (t === 'docx' || mime.includes('word')) return 'text-blue-600';
    if (t === 'xlsx') return 'text-emerald-600';
    if (t === 'pptx') return 'text-amber-600';
    if (t === 'image' || mime.startsWith('image/')) return 'text-purple-500';
    return 'text-[var(--primary)]';
  };

  return (
    <div className="absolute top-13 right-2 bottom-2 z-50 w-[calc(100%-1rem)] max-w-[340px] rounded-2xl border border-[var(--border)] bg-[var(--surface)]/95 backdrop-blur-md shadow-xl flex flex-col overflow-hidden animate-in slide-in-from-right-4 fade-in duration-150 select-none text-xs">
      {/* Header */}
      <div className="flex h-11 items-center justify-between border-b border-[var(--border)] px-3.5 bg-[var(--surface-elevated)]/80 shrink-0">
        <div className="flex items-center gap-2">
          <Paperclip className="h-3.5 w-3.5 text-[var(--primary)]" />
          <span className="font-semibold text-xs text-[var(--text)]">Sources</span>
          <span className="rounded-full bg-[var(--primary-light)] text-[var(--primary)] px-2 py-0.5 text-[10px] font-mono font-bold">
            {sources.length}
          </span>
        </div>
        <button
          type="button"
          onClick={onClose}
          className="p-1 rounded-lg text-[var(--text-muted)] hover:text-[var(--text)] hover:bg-[var(--accent)] cursor-pointer transition-colors"
          title="Close Sources"
        >
          <X className="h-3.5 w-3.5" />
        </button>
      </div>

      {/* Source List */}
      <div className="flex-1 overflow-y-auto p-3 space-y-2">
        {sources.length === 0 ? (
          <div className="flex flex-col items-center justify-center h-48 text-center text-[var(--text-muted)] px-4">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[var(--accent)] mb-2.5">
              <FileText className="h-5 w-5 text-[var(--text-muted)] opacity-70" />
            </div>
            <p className="text-xs font-medium text-[var(--text)]">No sources attached</p>
            <p className="text-[11px] max-w-[210px] mt-1 leading-relaxed">
              Attach files or links using the Attach button in the composer below.
            </p>
          </div>
        ) : (
          sources.map((src) => {
            const Icon = getSourceIcon(src.type);
            const isProcessing = src.status === 'processing' || src.status === 'syncing';
            const isError = src.status === 'error';

            return (
              <div
                key={src.id}
                className="group relative flex flex-col p-2.5 rounded-xl border border-[var(--border)] bg-[var(--surface-elevated)] hover:border-[var(--primary)]/40 transition-colors"
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <div className={`p-2 rounded-lg bg-[var(--surface)] border border-[var(--border-subtle)] shrink-0 ${getSourceIconColor(src)}`}>
                      <Icon className="h-4 w-4" />
                    </div>
                    <div className="min-w-0">
                      <h4 className="text-xs font-semibold text-[var(--text)] truncate" title={src.title}>
                        {src.title}
                      </h4>
                      <div className="flex items-center gap-1.5 mt-0.5 text-[10px] text-[var(--text-muted)] font-mono">
                        <span className={`uppercase font-semibold ${getSourceIconColor(src)}`}>{src.type}</span>
                        {src.fileSize && <span>• {src.fileSize}</span>}
                        {src.chunkCount !== undefined && <span>• {src.chunkCount} chunks</span>}
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center gap-1 opacity-0 group-hover:opacity-100 focus-within:opacity-100 transition-opacity shrink-0">
                    {src.sourceUrl && (
                      <a
                        href={src.sourceUrl}
                        target="_blank"
                        rel="noreferrer"
                        className="p-1 rounded-md hover:bg-[var(--surface)] text-[var(--text-muted)] hover:text-[var(--text)]"
                        title="Open external link"
                      >
                        <ExternalLink className="h-3.5 w-3.5" />
                      </a>
                    )}
                    {isError && onRetrySource && (
                      <button
                        type="button"
                        onClick={() => onRetrySource(src)}
                        className="p-1 rounded-md hover:bg-[var(--surface)] text-amber-500 cursor-pointer"
                        title="Retry processing"
                      >
                        <RefreshCw className="h-3.5 w-3.5" />
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => onRemoveSource(src.id)}
                      className="p-1 rounded-md hover:bg-[var(--surface)] text-rose-500 hover:text-rose-600 cursor-pointer"
                      title="Remove source"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>

                {(isProcessing || isError) && (
                  <div className="flex items-center gap-1.5 mt-2 pt-1.5 border-t border-[var(--border-subtle)] text-[10px]">
                    {isProcessing && (
                      <span className="flex items-center gap-1 text-amber-600 font-medium animate-pulse">
                        <Clock className="h-3 w-3" />
                        <span>Indexing...</span>
                      </span>
                    )}
                    {isError && (
                      <span className="flex items-center gap-1 text-rose-600 font-medium">
                        <AlertCircle className="h-3 w-3" />
                        <span>Processing failed</span>
                      </span>
                    )}
                  </div>
                )}
              </div>
            );
          })
        )}
      </div>
    </div>
  );
}

