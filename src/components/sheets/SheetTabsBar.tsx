'use client';

import React, { useState } from 'react';
import { SheetData } from '@/lib/types';
import { Plus, Copy, Trash2, Edit3, Palette, Lock, ArrowLeft, ArrowRight, ChevronDown } from 'lucide-react';

interface SheetTabsBarProps {
  sheets: SheetData[];
  activeSheetId: string;
  onSelectSheet: (sheetId: string) => void;
  onAddSheet: () => void;
  onRenameSheet: (sheetId: string, name: string) => void;
  onDeleteSheet: (sheetId: string) => void;
  onDuplicateSheet: (sheetId: string) => void;
  onMoveSheet: (fromIdx: number, toIdx: number) => void;
  onSetTabColor: (sheetId: string, color?: string) => void;
  onToggleProtectSheet: (sheetId: string) => void;
}

const TAB_COLORS = [
  '#245C45', '#059669', '#2563EB', '#7C3AED', '#DC2626', '#D97706', '#0891B2', '#475569',
];

export function SheetTabsBar({
  sheets,
  activeSheetId,
  onSelectSheet,
  onAddSheet,
  onRenameSheet,
  onDeleteSheet,
  onDuplicateSheet,
  onMoveSheet,
  onSetTabColor,
  onToggleProtectSheet,
}: SheetTabsBarProps) {
  const [editingId, setEditingId] = useState<string | null>(null);
  const [draftName, setDraftName] = useState('');
  const [menuState, setMenuState] = useState<{ sheetId: string; idx: number; x: number; y: number } | null>(null);

  const commitRename = () => {
    if (editingId && draftName.trim()) {
      onRenameSheet(editingId, draftName.trim());
    }
    setEditingId(null);
  };

  return (
    <div
      className="relative flex items-center gap-1 border-t border-[var(--border)] bg-[var(--surface-elevated)] px-2 py-1 text-xs shrink-0 select-none overflow-x-auto print:hidden"
      onClick={() => setMenuState(null)}
    >
      <button
        type="button"
        onClick={onAddSheet}
        className="flex h-7 w-7 items-center justify-center rounded hover:bg-[var(--surface)] border border-transparent hover:border-[var(--border)] text-[var(--text-muted)] hover:text-[var(--primary)] cursor-pointer shrink-0"
        title="New Sheet"
      >
        <Plus className="h-4 w-4" />
      </button>

      <div className="h-4 w-px bg-[var(--border)] mx-0.5 shrink-0" />

      <div className="flex items-center gap-1 overflow-x-auto">
        {sheets.map((s, idx) => {
          const isActive = s.id === activeSheetId;
          const isEditing = editingId === s.id;
          return (
            <div
              key={s.id}
              onClick={() => onSelectSheet(s.id)}
              onDoubleClick={() => {
                setEditingId(s.id);
                setDraftName(s.name);
              }}
              onContextMenu={(e) => {
                e.preventDefault();
                e.stopPropagation();
                onSelectSheet(s.id);
                setMenuState({ sheetId: s.id, idx, x: e.clientX, y: e.clientY });
              }}
              style={{
                borderBottomColor: s.tabColor || (isActive ? 'var(--primary)' : 'transparent'),
              }}
              className={`group flex items-center gap-1.5 rounded-t px-3 py-1.5 font-medium transition-colors cursor-pointer shrink-0 border-b-[3px] ${
                isActive
                  ? 'bg-[var(--surface)] text-[var(--primary)] font-semibold shadow-2xs border-x border-t border-x-[var(--border)] border-t-[var(--border)]'
                  : 'text-[var(--text-muted)] hover:text-[var(--text)] hover:bg-[var(--accent)]'
              }`}
            >
              {s.protected && <Lock className="h-3 w-3 text-amber-500 shrink-0" />}
              {isEditing ? (
                <input
                  autoFocus
                  value={draftName}
                  onFocus={(e) => e.currentTarget.select()}
                  onChange={(e) => setDraftName(e.target.value)}
                  onBlur={commitRename}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') commitRename();
                    if (e.key === 'Escape') setEditingId(null);
                  }}
                  onClick={(e) => e.stopPropagation()}
                  className="w-24 bg-transparent border-0 border-b border-[var(--primary)] px-0.5 py-0 text-xs font-semibold text-[var(--primary)] outline-none focus:outline-none focus:ring-0"
                />
              ) : (
                <span className="max-w-[140px] truncate">{s.name}</span>
              )}
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  const rect = (e.currentTarget as HTMLElement).getBoundingClientRect();
                  setMenuState({ sheetId: s.id, idx, x: rect.left, y: rect.top - 10 });
                }}
                className="opacity-0 group-hover:opacity-100 rounded p-0.5 hover:bg-[var(--accent)] cursor-pointer"
                title="Sheet options"
              >
                <ChevronDown className="h-3 w-3" />
              </button>
            </div>
          );
        })}
      </div>

      {/* Sheet Tab Context Menu */}
      {menuState && (
        <div
          style={{
            position: 'fixed',
            left: Math.min(window.innerWidth - 210, Math.max(8, menuState.x)),
            top: Math.max(8, menuState.y - 240),
          }}
          onClick={(e) => e.stopPropagation()}
          className="z-50 w-52 rounded-xl border border-[var(--border)] bg-[var(--surface)] p-1.5 shadow-xl text-xs text-[var(--text)]"
        >
          <button
            type="button"
            onClick={() => {
              const target = sheets.find((x) => x.id === menuState.sheetId);
              setEditingId(menuState.sheetId);
              setDraftName(target?.name || '');
              setMenuState(null);
            }}
            className="flex w-full items-center gap-2 rounded-md px-2.5 py-1.5 hover:bg-[var(--accent)] cursor-pointer"
          >
            <Edit3 className="h-3.5 w-3.5 text-[var(--primary)]" />
            <span>Rename Sheet</span>
          </button>
          <button
            type="button"
            onClick={() => {
              onDuplicateSheet(menuState.sheetId);
              setMenuState(null);
            }}
            className="flex w-full items-center gap-2 rounded-md px-2.5 py-1.5 hover:bg-[var(--accent)] cursor-pointer"
          >
            <Copy className="h-3.5 w-3.5 text-[var(--primary)]" />
            <span>Duplicate</span>
          </button>
          <button
            type="button"
            onClick={() => {
              onToggleProtectSheet(menuState.sheetId);
              setMenuState(null);
            }}
            className="flex w-full items-center gap-2 rounded-md px-2.5 py-1.5 hover:bg-[var(--accent)] cursor-pointer"
          >
            <Lock className="h-3.5 w-3.5 text-amber-500" />
            <span>
              {sheets.find((x) => x.id === menuState.sheetId)?.protected ? 'Unprotect Sheet' : 'Protect Sheet'}
            </span>
          </button>

          <div className="my-1 border-t border-[var(--border)]" />

          <button
            type="button"
            disabled={menuState.idx === 0}
            onClick={() => {
              onMoveSheet(menuState.idx, menuState.idx - 1);
              setMenuState(null);
            }}
            className="flex w-full items-center gap-2 rounded-md px-2.5 py-1.5 hover:bg-[var(--accent)] disabled:opacity-40 cursor-pointer"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            <span>Move Left</span>
          </button>
          <button
            type="button"
            disabled={menuState.idx >= sheets.length - 1}
            onClick={() => {
              onMoveSheet(menuState.idx, menuState.idx + 1);
              setMenuState(null);
            }}
            className="flex w-full items-center gap-2 rounded-md px-2.5 py-1.5 hover:bg-[var(--accent)] disabled:opacity-40 cursor-pointer"
          >
            <ArrowRight className="h-3.5 w-3.5" />
            <span>Move Right</span>
          </button>

          <div className="my-1 border-t border-[var(--border)]" />
          <div className="px-2.5 py-1 flex items-center gap-1.5 text-[10px] text-[var(--text-muted)]">
            <Palette className="h-3 w-3" />
            <span>Tab Color</span>
            <button
              type="button"
              onClick={() => {
                onSetTabColor(menuState.sheetId, undefined);
                setMenuState(null);
              }}
              className="ml-auto text-[10px] hover:underline cursor-pointer"
            >
              Clear
            </button>
          </div>
          <div className="flex items-center gap-1 px-2.5 py-1">
            {TAB_COLORS.map((c) => (
              <button
                key={c}
                type="button"
                onClick={() => {
                  onSetTabColor(menuState.sheetId, c);
                  setMenuState(null);
                }}
                style={{ backgroundColor: c }}
                className="h-4 w-4 rounded-full border border-black/20 hover:scale-110 transition-transform cursor-pointer"
              />
            ))}
          </div>

          {sheets.length > 1 && (
            <>
              <div className="my-1 border-t border-[var(--border)]" />
              <button
                type="button"
                onClick={() => {
                  onDeleteSheet(menuState.sheetId);
                  setMenuState(null);
                }}
                className="flex w-full items-center gap-2 rounded-md px-2.5 py-1.5 text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/30 cursor-pointer"
              >
                <Trash2 className="h-3.5 w-3.5" />
                <span>Delete Sheet</span>
              </button>
            </>
          )}
        </div>
      )}
    </div>
  );
}

