'use client';

import React, { useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import { useRouter } from 'next/navigation';
import { useWorkspaceStore } from '@/lib/store';
import { RICH_TEMPLATES, RichTemplateDefinition } from '@/lib/templatesCatalog';
import { TemplatePreview } from '@/components/templates/TemplatePreview';
import { notifyNavigationStart } from '@/components/ui/NavigationProgressBar';
import {
  LayoutTemplate,
  FileText,
  Table2,
  Presentation,
  ArrowRight,
  Eye,
  X,
  Search,
} from 'lucide-react';
import { cn } from '@/lib/utils';

type TypeFilter = 'all' | 'doc' | 'sheet' | 'slide';

export default function TemplatesPage() {
  const router = useRouter();
  const createFromTemplate = useWorkspaceStore((s) => s.createFromTemplate);

  const [typeFilter, setTypeFilter] = useState<TypeFilter>('all');
  const [search, setSearch] = useState('');
  const [hoveredId, setHoveredId] = useState<string | null>(null);
  const [previewTemplate, setPreviewTemplate] = useState<RichTemplateDefinition | null>(null);

  const filteredTemplates = useMemo(() => {
    const q = search.trim().toLowerCase();
    return RICH_TEMPLATES.filter((t) => {
      if (typeFilter !== 'all' && t.type !== typeFilter) return false;
      if (!q) return true;
      return (
        t.title.toLowerCase().includes(q) ||
        t.category.toLowerCase().includes(q) ||
        t.description.toLowerCase().includes(q)
      );
    });
  }, [typeFilter, search]);

  const handleUseTemplate = (templateId: string) => {
    const newId = createFromTemplate(templateId);
    if (newId) {
      notifyNavigationStart();
      router.push(`/workspace/${newId}`);
    }
  };

  const formatBadge = (type: RichTemplateDefinition['type']) => {
    if (type === 'doc') {
      return (
        <span className="inline-flex items-center gap-1 text-[10px] font-semibold px-2 py-0.5 rounded-full bg-blue-500/10 text-blue-600 dark:text-blue-400">
          <FileText className="w-3 h-3" /> Doc
        </span>
      );
    }
    if (type === 'sheet') {
      return (
        <span className="inline-flex items-center gap-1 text-[10px] font-semibold px-2 py-0.5 rounded-full bg-emerald-500/10 text-emerald-600 dark:text-emerald-400">
          <Table2 className="w-3 h-3" /> Sheet
        </span>
      );
    }
    return (
      <span className="inline-flex items-center gap-1 text-[10px] font-semibold px-2 py-0.5 rounded-full bg-amber-500/10 text-amber-600 dark:text-amber-400">
        <Presentation className="w-3 h-3" /> Slides
      </span>
    );
  };

  return (
    <div className="max-w-6xl mx-auto px-6 py-8 space-y-6">
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-[var(--text)] flex items-center gap-2.5">
            <LayoutTemplate className="w-6 h-6 text-[var(--primary)]" />
            Templates Gallery
          </h1>
          <p className="text-sm text-[var(--text-muted)] mt-1">
            Launch production-ready documents, financial models, and presentation decks in one click.
          </p>
        </div>

        <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5">
          <div className="inline-flex rounded-lg border border-[var(--border)] bg-[var(--surface)] p-1 gap-1">
            {[
              { id: 'all' as const, label: 'All' },
              { id: 'doc' as const, label: 'Docs' },
              { id: 'sheet' as const, label: 'Sheets' },
              { id: 'slide' as const, label: 'Slides' },
            ].map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setTypeFilter(tab.id)}
                className={cn(
                  'px-3 py-1 rounded-md text-xs font-medium transition-colors',
                  typeFilter === tab.id
                    ? 'bg-[var(--primary)] text-white'
                    : 'text-[var(--text-muted)] hover:text-[var(--text)]'
                )}
              >
                {tab.label}
              </button>
            ))}
          </div>

          <div className="relative w-full sm:w-56">
            <Search className="w-3.5 h-3.5 text-[var(--text-faint)] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search templates..."
              className="w-full pl-8 pr-3 py-1.5 text-xs rounded-lg border border-[var(--border)] bg-[var(--surface)] text-[var(--text)] placeholder:text-[var(--text-faint)] outline-none focus:border-[var(--primary)]"
            />
          </div>
        </div>
      </div>

      {/* Templates Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
        {filteredTemplates.map((tpl) => (
          <div
            key={tpl.id}
            onMouseEnter={() => setHoveredId(tpl.id)}
            onMouseLeave={() => setHoveredId((prev) => (prev === tpl.id ? null : prev))}
            className="group rounded-xl border border-[var(--border)] bg-[var(--surface)] overflow-hidden hover:border-[var(--primary)] hover:shadow-lg transition-all flex flex-col"
          >
            {/* Visual Thumbnail Preview */}
            <div
              onClick={() => setPreviewTemplate(tpl)}
              className="relative aspect-[16/10] w-full border-b border-[var(--border)] overflow-hidden cursor-pointer"
            >
              <TemplatePreview template={tpl} hovered={hoveredId === tpl.id} />
              <div className="pointer-events-none absolute bottom-2.5 right-2.5 z-20 transition-opacity opacity-0 group-hover:opacity-100">
                <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-black/75 text-white text-[11px] font-medium backdrop-blur-xs shadow-lg border border-white/10">
                  <Eye className="w-3 h-3" />
                  Expand
                </span>
              </div>
              {tpl.badge && (
                <span className="pointer-events-none absolute top-2.5 right-2.5 z-20 text-[10px] font-semibold px-2 py-0.5 rounded-full bg-[var(--surface)]/90 text-[var(--text)] border border-[var(--border)] shadow-xs backdrop-blur-xs">
                  {tpl.badge}
                </span>
              )}
            </div>

            {/* Clean Compact Footer */}
            <div className="p-4 flex-1 flex flex-col justify-between gap-3">
              <div>
                <div className="flex items-center justify-between gap-2 mb-1.5">
                  {formatBadge(tpl.type)}
                  <span className="text-[11px] font-medium text-[var(--text-faint)]">{tpl.category}</span>
                </div>
                <h3 className="text-sm font-semibold text-[var(--text)] leading-snug line-clamp-1">
                  {tpl.title}
                </h3>
                <p className="text-xs text-[var(--text-muted)] mt-1 line-clamp-2 leading-relaxed">
                  {tpl.description}
                </p>
              </div>

              <div className="flex items-center justify-between pt-2.5 border-t border-[var(--border-subtle)]">
                <button
                  type="button"
                  onClick={() => setPreviewTemplate(tpl)}
                  className="text-xs font-medium text-[var(--text-muted)] hover:text-[var(--text)] transition-colors"
                >
                  Preview
                </button>
                <button
                  type="button"
                  onClick={() => handleUseTemplate(tpl.id)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[var(--primary)] text-white text-xs font-semibold hover:opacity-90 transition-opacity"
                >
                  Use Template
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          </div>
        ))}
      </div>

      {filteredTemplates.length === 0 && (
        <div className="rounded-xl border border-dashed border-[var(--border)] p-12 text-center text-sm text-[var(--text-muted)]">
          No templates match your current filter.
        </div>
      )}

      {/* Template Preview Modal (Fixed Viewport Portal) */}
      {previewTemplate &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            className="fixed inset-0 z-[95] flex items-center justify-center bg-black/55 backdrop-blur-[2px] p-4"
            onClick={() => setPreviewTemplate(null)}
          >
            <div
              onClick={(e) => e.stopPropagation()}
              className="w-full max-w-4xl rounded-2xl border border-[var(--border)] bg-[var(--surface)] shadow-2xl overflow-hidden flex flex-col max-h-[90vh]"
            >
              <div className="px-5 py-3.5 border-b border-[var(--border)] flex items-center justify-between gap-3">
                <div className="flex items-center gap-2.5 min-w-0">
                  {formatBadge(previewTemplate.type)}
                  <h2 className="text-sm font-semibold text-[var(--text)] truncate">
                    {previewTemplate.title}
                  </h2>
                </div>
                <button
                  type="button"
                  onClick={() => setPreviewTemplate(null)}
                  className="p-1.5 rounded-lg text-[var(--text-muted)] hover:bg-[var(--surface-2)]"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="p-5 overflow-y-auto space-y-4">
                <div className="aspect-[16/10] w-full rounded-xl border border-[var(--border)] overflow-hidden">
                  <TemplatePreview template={previewTemplate} expanded />
                </div>
                <p className="text-xs text-[var(--text-muted)] leading-relaxed">
                  {previewTemplate.description}
                </p>
              </div>

              <div className="px-5 py-3.5 border-t border-[var(--border)] bg-[var(--surface-2)]/60 flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setPreviewTemplate(null)}
                  className="px-3.5 py-1.5 rounded-lg text-xs font-medium text-[var(--text)] hover:bg-[var(--surface-2)] border border-[var(--border)]"
                >
                  Close
                </button>
                <button
                  type="button"
                  onClick={() => {
                    const id = previewTemplate.id;
                    setPreviewTemplate(null);
                    handleUseTemplate(id);
                  }}
                  className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-lg text-xs font-semibold bg-[var(--primary)] text-white hover:opacity-90"
                >
                  Use This Template
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          </div>,
          document.body
        )}
    </div>
  );
}
