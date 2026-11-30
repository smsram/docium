'use client';

import React, { useMemo, useState } from 'react';
import { useWorkspaceStore } from '@/lib/store';
import {
  Trash2,
  RotateCcw,
  FileText,
  Table,
  Presentation,
  FileCheck,
  Search,
  Layers,
  Check,
  X,
} from 'lucide-react';

export default function TrashPage() {
  const {
    documents,
    sheets,
    slides,
    pdfs,
    restoreDocument,
    deleteDocument,
  } = useWorkspaceStore();

  const [filterType, setFilterType] = useState<'all' | 'doc' | 'sheet' | 'slide'>('all');
  const [search, setSearch] = useState('');
  const [confirmEmptyOpen, setConfirmEmptyOpen] = useState(false);
  const [pendingDeleteId, setPendingDeleteId] = useState<string | null>(null);

  const allTrashed = useMemo(
    () => [
      ...documents.filter((d) => d.trashed),
      ...sheets.filter((s) => s.trashed),
      ...slides.filter((sl) => sl.trashed),
      ...pdfs.filter((p) => p.trashed),
    ],
    [documents, sheets, slides, pdfs]
  );

  const filteredItems = useMemo(() => {
    const q = search.trim().toLowerCase();
    return allTrashed.filter((item) => {
      const matchesType = filterType === 'all' || item.type === filterType;
      const matchesSearch = !q || item.title.toLowerCase().includes(q);
      return matchesType && matchesSearch;
    });
  }, [allTrashed, filterType, search]);

  const handleEmptyTrash = () => {
    allTrashed.forEach((item) => deleteDocument(item.id, true));
    setConfirmEmptyOpen(false);
  };

  const getIcon = (type: string) => {
    switch (type) {
      case 'doc':
        return <FileText className="h-4 w-4 text-[var(--primary)]" />;
      case 'sheet':
        return <Table className="h-4 w-4 text-sky-600 dark:text-sky-400" />;
      case 'slide':
        return <Presentation className="h-4 w-4 text-amber-600 dark:text-amber-400" />;
      case 'pdf':
        return <FileCheck className="h-4 w-4 text-rose-600 dark:text-rose-400" />;
      default:
        return <FileText className="h-4 w-4 text-[var(--primary)]" />;
    }
  };

  return (
    <div className="docium-page-enter p-4 sm:p-8 max-w-7xl mx-auto space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-[var(--border)]">
        <div>
          <h1 className="text-xl font-bold tracking-tight text-[var(--text)]">Trash &amp; Archive</h1>
          <p className="text-xs text-[var(--text-muted)] mt-1">
            Deleted workspaces are held safely here until you restore them or permanently delete them.
          </p>
        </div>

        {allTrashed.length > 0 && (
          <div className="flex items-center gap-2 shrink-0">
            {confirmEmptyOpen ? (
              <div className="inline-flex items-center gap-1.5 rounded-xl border border-rose-500/30 bg-rose-500/10 px-2.5 py-1.5 text-xs">
                <span className="font-medium text-rose-600 dark:text-rose-400 px-1">
                  Empty all {allTrashed.length} items?
                </span>
                <button
                  type="button"
                  onClick={handleEmptyTrash}
                  className="inline-flex items-center gap-1 rounded-lg bg-rose-600 px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-rose-700 transition-colors cursor-pointer"
                >
                  <Check className="h-3 w-3" /> Confirm
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmEmptyOpen(false)}
                  className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[11px] font-medium text-[var(--text-muted)] hover:bg-[var(--accent)] hover:text-[var(--text)] transition-colors cursor-pointer"
                >
                  <X className="h-3 w-3" /> Cancel
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => setConfirmEmptyOpen(true)}
                className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3.5 py-2 text-xs font-medium text-[var(--text-muted)] hover:text-rose-600 dark:hover:text-rose-400 hover:border-rose-500/40 hover:bg-rose-500/8 transition-all cursor-pointer"
              >
                <Trash2 className="h-3.5 w-3.5" />
                <span>Empty Trash</span>
              </button>
            )}
          </div>
        )}
      </div>

      {/* Filters & Search */}
      {allTrashed.length > 0 && (
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-1.5 overflow-x-auto text-xs">
            {[
              { id: 'all' as const, label: 'All', icon: Layers },
              { id: 'doc' as const, label: 'Documents', icon: FileText },
              { id: 'sheet' as const, label: 'Spreadsheets', icon: Table },
              { id: 'slide' as const, label: 'Presentations', icon: Presentation },
            ].map((tab) => {
              const Icon = tab.icon;
              const active = filterType === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setFilterType(tab.id)}
                  className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 font-medium transition-all cursor-pointer ${
                    active
                      ? 'bg-[var(--primary)] text-white shadow-2xs'
                      : 'border border-[var(--border)] bg-[var(--surface)] text-[var(--text-muted)] hover:text-[var(--text)] hover:bg-[var(--accent)]'
                  }`}
                >
                  <Icon className="h-3.5 w-3.5" />
                  <span>{tab.label}</span>
                </button>
              );
            })}
          </div>

          <div className="relative w-full sm:w-60">
            <Search className="absolute left-3 top-2.5 h-3.5 w-3.5 text-[var(--text-muted)]" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search trashed items..."
              className="w-full rounded-lg border border-[var(--border)] bg-[var(--surface)] pl-8 pr-3 py-1.5 text-xs text-[var(--text)] placeholder:text-[var(--text-muted)] outline-none focus:border-[var(--primary)] transition-colors"
            />
          </div>
        </div>
      )}

      {filteredItems.length === 0 ? (
        <div className="py-20 text-center text-xs text-[var(--text-muted)] border border-dashed border-[var(--border)] rounded-2xl bg-[var(--surface)]">
          <Trash2 className="h-8 w-8 mx-auto text-[var(--text-muted)] opacity-35 mb-2.5" />
          <p className="text-sm font-semibold text-[var(--text)]">
            {allTrashed.length === 0 ? 'Trash is empty' : 'No matching items in trash'}
          </p>
          <p className="text-xs mt-1">
            Deleted documents, spreadsheets, and slide decks will appear here safely.
          </p>
        </div>
      ) : (
        <div className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] overflow-hidden shadow-2xs">
          <table className="w-full text-left text-xs border-collapse">
            <thead>
              <tr className="border-b border-[var(--border)] bg-[var(--accent)]/60 text-[var(--text-muted)]">
                <th className="py-3 px-4 font-semibold">Item Title</th>
                <th className="py-3 px-4 font-semibold hidden sm:table-cell">Type</th>
                <th className="py-3 px-4 font-semibold hidden md:table-cell">Last Updated</th>
                <th className="py-3 px-4 font-semibold text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--border-subtle)]">
              {filteredItems.map((item) => {
                const isConfirming = pendingDeleteId === item.id;
                return (
                  <tr key={item.id} className="group hover:bg-[var(--accent)]/35 transition-colors">
                    <td className="py-3.5 px-4 font-medium text-[var(--text)]">
                      <div className="flex items-center gap-3">
                        <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-[var(--accent)] shrink-0">
                          {getIcon(item.type)}
                        </div>
                        <span className="truncate max-w-sm font-medium">{item.title}</span>
                      </div>
                    </td>
                    <td className="py-3.5 px-4 hidden sm:table-cell text-[var(--text-muted)] uppercase text-[10px] font-mono">
                      {item.type}
                    </td>
                    <td className="py-3.5 px-4 hidden md:table-cell text-[var(--text-muted)] font-mono text-[11px]">
                      {new Date(item.updatedAt).toLocaleDateString()}
                    </td>
                    <td className="py-3.5 px-4 text-right">
                      <div className="flex items-center justify-end gap-2">
                        <button
                          type="button"
                          onClick={() => restoreDocument(item.id)}
                          className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--border)] bg-[var(--surface-elevated)] px-2.5 py-1.5 text-[11px] font-medium text-[var(--primary)] hover:border-[var(--primary)]/50 hover:bg-[var(--primary-light)] transition-all cursor-pointer"
                          title="Restore item"
                        >
                          <RotateCcw className="h-3 w-3" />
                          <span>Restore</span>
                        </button>

                        {isConfirming ? (
                          <div className="inline-flex items-center gap-1 rounded-lg bg-rose-500/10 p-0.5 border border-rose-500/30">
                            <button
                              type="button"
                              onClick={() => {
                                deleteDocument(item.id, true);
                                setPendingDeleteId(null);
                              }}
                              className="inline-flex items-center gap-1 rounded-md bg-rose-600 px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-rose-700 transition-colors cursor-pointer"
                            >
                              Delete Forever
                            </button>
                            <button
                              type="button"
                              onClick={() => setPendingDeleteId(null)}
                              className="rounded-md p-1 text-[var(--text-muted)] hover:text-[var(--text)] hover:bg-[var(--accent)] transition-colors cursor-pointer"
                              title="Cancel"
                            >
                              <X className="h-3 w-3" />
                            </button>
                          </div>
                        ) : (
                          <button
                            type="button"
                            onClick={() => setPendingDeleteId(item.id)}
                            className="inline-flex items-center gap-1.5 rounded-lg border border-transparent px-2.5 py-1.5 text-[11px] font-medium text-[var(--text-muted)] hover:text-rose-600 dark:hover:text-rose-400 hover:bg-rose-500/10 transition-all cursor-pointer"
                            title="Delete permanently"
                          >
                            <Trash2 className="h-3 w-3" />
                            <span>Delete</span>
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
