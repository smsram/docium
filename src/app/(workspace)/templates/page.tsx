'use client';

import React, { useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import { useWorkspaceStore } from '@/lib/store';
import { RICH_TEMPLATES, RichTemplateDefinition } from '@/lib/templatesCatalog';
import {
  FileText,
  Table,
  Presentation,
  ArrowRight,
  Search,
  Layers,
  Sparkles,
} from 'lucide-react';

export default function TemplatesPage() {
  const router = useRouter();
  const { createFromTemplate } = useWorkspaceStore();
  const [selectedType, setSelectedType] = useState<'all' | 'doc' | 'sheet' | 'slide'>('all');
  const [selectedCategory, setSelectedCategory] = useState<string>('All');
  const [search, setSearch] = useState('');

  const typeFilters: Array<{ id: 'all' | 'doc' | 'sheet' | 'slide'; label: string; icon: any; count: number }> = [
    { id: 'all', label: 'All Templates', icon: Layers, count: RICH_TEMPLATES.length },
    { id: 'doc', label: 'Documents', icon: FileText, count: RICH_TEMPLATES.filter((t) => t.type === 'doc').length },
    { id: 'sheet', label: 'Spreadsheets', icon: Table, count: RICH_TEMPLATES.filter((t) => t.type === 'sheet').length },
    { id: 'slide', label: 'Presentations', icon: Presentation, count: RICH_TEMPLATES.filter((t) => t.type === 'slide').length },
  ];

  const categories = ['All', 'Business', 'Engineering', 'Marketing', 'Design', 'Personal'];

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return RICH_TEMPLATES.filter((t) => {
      const matchType = selectedType === 'all' || t.type === selectedType;
      const matchCat = selectedCategory === 'All' || t.category === selectedCategory;
      const matchSearch =
        !q ||
        t.title.toLowerCase().includes(q) ||
        t.description.toLowerCase().includes(q) ||
        t.previewSnippet.toLowerCase().includes(q) ||
        (t.tags || []).some((tag) => tag.toLowerCase().includes(q));
      return matchType && matchCat && matchSearch;
    });
  }, [selectedType, selectedCategory, search]);

  const handleUseTemplate = (tpl: RichTemplateDefinition) => {
    const id = createFromTemplate(tpl.id);
    router.push(`/workspace/${id}`);
  };

  const getFormatBadge = (type: RichTemplateDefinition['type']) => {
    if (type === 'doc') {
      return {
        label: 'Document',
        icon: FileText,
        iconBg: 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border-emerald-500/20',
      };
    }
    if (type === 'sheet') {
      return {
        label: 'Spreadsheet',
        icon: Table,
        iconBg: 'bg-sky-500/10 text-sky-600 dark:text-sky-400 border-sky-500/20',
      };
    }
    return {
      label: 'Presentation',
      icon: Presentation,
      iconBg: 'bg-amber-500/10 text-amber-600 dark:text-amber-400 border-amber-500/20',
    };
  };

  return (
    <div className="docium-page-enter p-4 sm:p-8 max-w-7xl mx-auto space-y-6">
      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 pb-4 border-b border-[var(--border)]">
        <div>
          <div className="flex items-center gap-2">
            <h1 className="text-xl font-bold tracking-tight text-[var(--text)]">Template Gallery</h1>
            <span className="inline-flex items-center gap-1 rounded-full bg-[var(--primary-light)] px-2.5 py-0.5 text-[10px] font-semibold text-[var(--primary)]">
              <Sparkles className="h-3 w-3" /> {RICH_TEMPLATES.length} Ready
            </span>
          </div>
          <p className="text-xs text-[var(--text-muted)] mt-1">
            Launch production-grade documents, formula-driven financial models, and semantic presentation decks in one click.
          </p>
        </div>

        {/* Workspace Format Switcher */}
        <div className="flex items-center gap-1 rounded-xl border border-[var(--border)] bg-[var(--surface)] p-1 text-xs overflow-x-auto">
          {typeFilters.map((tf) => {
            const Icon = tf.icon;
            const active = selectedType === tf.id;
            return (
              <button
                key={tf.id}
                type="button"
                onClick={() => setSelectedType(tf.id)}
                className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 font-medium transition-all cursor-pointer whitespace-nowrap ${
                  active
                    ? 'bg-[var(--primary)] text-white shadow-2xs'
                    : 'text-[var(--text-muted)] hover:text-[var(--text)] hover:bg-[var(--accent)]'
                }`}
              >
                <Icon className="h-3.5 w-3.5" />
                <span>{tf.label}</span>
                <span className={`text-[10px] font-mono px-1.5 py-0.2 rounded-full ${active ? 'bg-white/20 text-white' : 'bg-[var(--accent)] text-[var(--text-muted)]'}`}>
                  {tf.count}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Category Pills & Search */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-center gap-1.5 overflow-x-auto text-xs pb-1 sm:pb-0">
          {categories.map((cat) => (
            <button
              key={cat}
              type="button"
              onClick={() => setSelectedCategory(cat)}
              className={`rounded-lg px-3 py-1.5 font-medium transition-all cursor-pointer whitespace-nowrap ${
                selectedCategory === cat
                  ? 'bg-[var(--accent)] border border-[var(--primary)]/40 text-[var(--primary)] font-semibold'
                  : 'bg-[var(--surface)] border border-[var(--border)] text-[var(--text-muted)] hover:text-[var(--text)] hover:bg-[var(--accent)]/40'
              }`}
            >
              {cat}
            </button>
          ))}
        </div>

        <div className="relative w-full sm:w-64">
          <Search className="absolute left-3 top-2.5 h-3.5 w-3.5 text-[var(--text-muted)]" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search templates or tags..."
            className="w-full rounded-lg border border-[var(--border)] bg-[var(--surface)] pl-8 pr-3 py-1.5 text-xs text-[var(--text)] placeholder:text-[var(--text-muted)] outline-none focus:border-[var(--primary)] transition-colors"
          />
        </div>
      </div>

      {/* Template Cards Grid */}
      {filtered.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-[var(--border)] bg-[var(--surface)] p-12 text-center">
          <Layers className="h-8 w-8 mx-auto text-[var(--text-muted)] opacity-40 mb-2" />
          <p className="text-sm font-semibold text-[var(--text)]">No matching templates</p>
          <p className="text-xs text-[var(--text-muted)] mt-1">Try switching the workspace format or clearing your search query.</p>
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
          {filtered.map((tpl) => {
            const meta = getFormatBadge(tpl.type);
            const Icon = meta.icon;
            return (
              <div
                key={tpl.id}
                className="docium-card-hover group flex flex-col justify-between rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-5 shadow-2xs hover:border-[var(--primary)]/60 hover:shadow-md"
              >
                <div>
                  <div className="flex items-start justify-between gap-2">
                    <div className={`flex h-10 w-10 items-center justify-center rounded-xl border ${meta.iconBg} mb-3`}>
                      <Icon className="h-5 w-5" />
                    </div>

                    {tpl.badge && (
                      <span className="rounded-full border border-[var(--border)] bg-[var(--surface-elevated)] px-2.5 py-0.5 text-[10px] font-semibold text-[var(--text-muted)]">
                        {tpl.badge}
                      </span>
                    )}
                  </div>

                  <h3 className="text-sm font-semibold text-[var(--text)] group-hover:text-[var(--primary)] transition-colors">
                    {tpl.title}
                  </h3>
                  <p className="mt-1.5 text-xs text-[var(--text-muted)] leading-relaxed">
                    {tpl.description}
                  </p>

                  <div className="mt-3 rounded-xl bg-[var(--accent)]/60 p-2.5 text-[11px] text-[var(--text-muted)] line-clamp-2 border border-[var(--border-subtle)] leading-snug">
                    {tpl.previewSnippet}
                  </div>
                </div>

                <div className="mt-5 pt-3 border-t border-[var(--border-subtle)] flex items-center justify-between gap-2">
                  <span className="text-[10px] uppercase font-mono text-[var(--text-muted)]">
                    {tpl.category} • {meta.label}
                  </span>

                  <button
                    type="button"
                    onClick={() => handleUseTemplate(tpl)}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-[var(--primary)] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[var(--primary-hover)] transition-all shadow-2xs cursor-pointer"
                  >
                    <span>Use Template</span>
                    <ArrowRight className="h-3.5 w-3.5 transition-transform group-hover:translate-x-0.5" />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
