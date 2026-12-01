'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useWorkspaceStore } from '@/lib/store';
import { normalizeWorkspaceItems, matchesSearchQuery } from '@/lib/itemNormalization';
import { notifyNavigationStart } from '@/components/ui/NavigationProgressBar';
import {
  Presentation,
  Plus,
  Star,
  Trash2,
  Search,
  Play,
  Clock,
  ArrowRight,
} from 'lucide-react';

export default function SlidesPage() {
  const router = useRouter();
  const { slides, createDocument, createFromTemplate, toggleStar, deleteDocument } = useWorkspaceStore();
  const [search, setSearch] = useState('');

  const activeSlides = normalizeWorkspaceItems(slides, 'slide').filter((sl) => {
    if (sl.trashed) return false;
    if (search && !matchesSearchQuery(sl, search)) return false;
    return true;
  });

  const templates = [
    { templateId: 'tpl-slide-pitch', title: 'Series A Investor Pitch Deck', desc: '6-slide Midnight Slate deck' },
    { templateId: 'tpl-slide-qbr', title: 'Quarterly Business Review', desc: '5-slide Emerald executive review' },
    { templateId: 'tpl-slide-architecture', title: 'System Architecture Review', desc: '5-slide Amber technical review' },
  ];

  return (
    <div className="docium-page-enter p-4 sm:p-8 max-w-7xl mx-auto space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-[var(--border)]">
        <div>
          <h1 className="text-xl font-bold tracking-tight text-[var(--text)]">Presentation Library</h1>
          <p className="text-xs text-[var(--text-muted)] mt-1">
            Build, edit and present slide decks with native fullscreen presenter capabilities.
          </p>
        </div>

        <button
          onClick={() => {
            const id = createDocument('slide');
            notifyNavigationStart(`/workspace/${id}`);
            router.push(`/workspace/${id}`);
          }}
          className="flex items-center gap-1.5 rounded-lg bg-[var(--primary)] px-3.5 py-2 text-xs font-medium text-white hover:bg-[var(--primary-hover)] transition-colors shadow-2xs shrink-0"
        >
          <Plus className="h-4 w-4" />
          <span>New Slide Deck</span>
        </button>
      </div>

      {/* Quick Start Pitch Decks */}
      <div>
        <span className="text-[10px] font-semibold text-[var(--text-muted)] uppercase tracking-wider">
          Presentation Deck Templates
        </span>
        <div className="mt-2 grid grid-cols-1 sm:grid-cols-3 gap-3">
          {templates.map((tpl, idx) => (
            <div
              key={idx}
              onClick={() => {
                const id = createFromTemplate(tpl.templateId);
                notifyNavigationStart(`/workspace/${id}`);
                router.push(`/workspace/${id}`);
              }}
              className="docium-card-hover flex items-center justify-between rounded-xl border border-[var(--border)] bg-[var(--surface)] p-3.5 hover:border-amber-600 hover:bg-[var(--accent)] cursor-pointer shadow-2xs group"
            >
              <div className="flex items-center gap-3">
                <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-amber-50 dark:bg-amber-950/40 text-amber-600">
                  <Presentation className="h-4 w-4" />
                </div>
                <div>
                  <h3 className="text-xs font-semibold text-[var(--text)] group-hover:text-amber-600">
                    {tpl.title}
                  </h3>
                  <p className="text-[10px] text-[var(--text-muted)]">{tpl.desc}</p>
                </div>
              </div>
              <ArrowRight className="h-3.5 w-3.5 text-[var(--text-muted)] group-hover:text-amber-600 opacity-0 group-hover:opacity-100 transition-opacity" />
            </div>
          ))}
        </div>
      </div>

      {/* Slides Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-4 pt-2">
        {activeSlides.map((slide) => (
          <div
            key={slide.id}
            className="group flex flex-col justify-between rounded-xl border border-[var(--border)] bg-[var(--surface)] p-4 shadow-2xs hover:border-amber-600 transition-all"
          >
            <Link href={`/workspace/${slide.id}`} className="block">
              <div className="flex items-start justify-between">
                <Presentation className="h-5 w-5 text-amber-600" />
                <button
                  onClick={(e) => {
                    e.preventDefault();
                    toggleStar(slide.id);
                  }}
                  className="p-1 text-[var(--text-muted)] hover:text-amber-500"
                >
                  <Star className={`h-4 w-4 ${slide.starred ? 'fill-amber-500 text-amber-500' : ''}`} />
                </button>
              </div>

              <h3 className="mt-3 text-xs font-semibold text-[var(--text)] group-hover:text-amber-600 transition-colors line-clamp-1">
                {slide.title}
              </h3>
              <p className="mt-1 text-[11px] text-[var(--text-muted)]">
                {slide.slides.length} Slide(s) • Presenter Mode Available
              </p>
            </Link>

            <div className="mt-4 pt-3 border-t border-[var(--border-subtle)] flex items-center justify-between text-[10px] text-[var(--text-muted)]">
              <span className="flex items-center gap-1 font-mono">
                <Clock className="h-3 w-3" />
                {new Date(slide.updatedAt).toLocaleDateString()}
              </span>

              <div className="flex items-center gap-2">
                <span>{slide.size || '1.4 MB'}</span>
                <button
                  onClick={() => deleteDocument(slide.id)}
                  className="p-1 hover:text-red-500"
                  title="Move to trash"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
