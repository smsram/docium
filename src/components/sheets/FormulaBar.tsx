'use client';

import React, { useState, useEffect, useMemo, useRef } from 'react';
import { Check, X, ChevronDown, FunctionSquare } from 'lucide-react';
import { FORMULA_CATALOG, FormulaCatalogItem } from '@/lib/sheets/formulaEngine';

interface FormulaBarProps {
  visible: boolean;
  selectionAddress: string;
  formulaValue: string;
  isEditing: boolean;
  namedRanges: Record<string, string>;
  onJumpToAddress: (addressOrName: string) => void;
  onChangeFormula: (val: string) => void;
  onStartEditing: () => void;
  onCommitEdit: () => void;
  onCancelEdit: () => void;
  onOpenInsertFunction: () => void;
}

export function FormulaBar({
  visible,
  selectionAddress,
  formulaValue,
  isEditing,
  namedRanges,
  onJumpToAddress,
  onChangeFormula,
  onStartEditing,
  onCommitEdit,
  onCancelEdit,
  onOpenInsertFunction,
}: FormulaBarProps) {
  const [nameInput, setNameInput] = useState(selectionAddress);
  const [showNamesMenu, setShowNamesMenu] = useState(false);
  const [acIndex, setAcIndex] = useState(0);
  const [dismissedAc, setDismissedAc] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    setNameInput(selectionAddress);
  }, [selectionAddress]);

  useEffect(() => {
    setDismissedAc(false);
    setAcIndex(0);
  }, [formulaValue]);

  // Detect active function token being typed after '=' or '(' or ',' or operator
  const autocompleteQuery = useMemo(() => {
    if (dismissedAc || !formulaValue.startsWith('=')) return '';
    const match = formulaValue.match(/([A-Z][A-Z0-9.]*)$/i);
    if (!match) return '';
    // Avoid showing autocomplete if cursor already has '(' right after or looks like cell ref + digit
    if (/^[A-Z]{1,3}\d+$/i.test(match[1])) return '';
    return match[1].toUpperCase();
  }, [formulaValue, dismissedAc]);

  const suggestions: FormulaCatalogItem[] = useMemo(() => {
    if (!autocompleteQuery) return [];
    return FORMULA_CATALOG.filter((f) => f.name.startsWith(autocompleteQuery)).slice(0, 8);
  }, [autocompleteQuery]);

  const applySuggestion = (fn: FormulaCatalogItem) => {
    const replaced = formulaValue.replace(/([A-Z][A-Z0-9.]*)$/i, `${fn.name}(`);
    onChangeFormula(replaced);
    setDismissedAc(true);
    setTimeout(() => inputRef.current?.focus(), 0);
  };

  if (!visible) return null;

  const namedList = Object.entries(namedRanges);

  return (
    <div className="relative flex items-center gap-1.5 border-b border-[var(--border)] bg-[var(--surface-elevated)] px-2.5 py-1 text-xs shrink-0 select-none print:hidden">
      {/* Excel Name Box (Address Jump + Named Ranges Dropdown) */}
      <div className="relative flex items-center">
        <input
          type="text"
          value={nameInput}
          onChange={(e) => setNameInput(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              e.preventDefault();
              onJumpToAddress(nameInput.trim());
            } else if (e.key === 'Escape') {
              setNameInput(selectionAddress);
            }
          }}
          onBlur={() => setNameInput(selectionAddress)}
          title="Name Box — type cell/range (e.g. D12 or A1:C10) and press Enter"
          className="h-7 w-24 rounded-l border border-[var(--border)] bg-[var(--surface)] px-2 font-mono text-[11px] font-semibold text-[var(--primary)] outline-none focus:border-[var(--primary)]"
        />
        <button
          type="button"
          onClick={() => setShowNamesMenu((v) => !v)}
          className="flex h-7 w-5 items-center justify-center rounded-r border border-l-0 border-[var(--border)] bg-[var(--surface)] text-[var(--text-muted)] hover:bg-[var(--accent)] hover:text-[var(--text)] cursor-pointer"
          title="Named Ranges"
        >
          <ChevronDown className="h-3 w-3" />
        </button>

        {showNamesMenu && (
          <div
            onMouseLeave={() => setShowNamesMenu(false)}
            className="absolute left-0 top-8 z-50 w-56 rounded-lg border border-[var(--border)] bg-[var(--surface)] p-1 shadow-xl"
          >
            <div className="px-2 py-1 text-[10px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
              Defined Names
            </div>
            {namedList.length === 0 ? (
              <div className="px-2 py-2 text-[11px] text-[var(--text-muted)]">
                No named ranges defined. Use Formulas → Define Name.
              </div>
            ) : (
              namedList.map(([name, ref]) => (
                <button
                  key={name}
                  type="button"
                  onClick={() => {
                    onJumpToAddress(ref);
                    setShowNamesMenu(false);
                  }}
                  className="flex w-full items-center justify-between rounded px-2 py-1.5 text-left text-xs hover:bg-[var(--accent)] cursor-pointer"
                >
                  <span className="font-medium text-[var(--text)]">{name}</span>
                  <span className="font-mono text-[10px] text-[var(--text-muted)]">{ref}</span>
                </button>
              ))
            )}
          </div>
        )}
      </div>

      {/* Cancel / Confirm / Insert Function */}
      <div className="flex items-center gap-0.5 border-r border-[var(--border)] pr-1.5">
        <button
          type="button"
          onClick={onCancelEdit}
          disabled={!isEditing}
          className="flex h-7 w-6 items-center justify-center rounded text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/30 disabled:opacity-30 cursor-pointer"
          title="Cancel (Esc)"
        >
          <X className="h-3.5 w-3.5" />
        </button>
        <button
          type="button"
          onClick={onCommitEdit}
          disabled={!isEditing}
          className="flex h-7 w-6 items-center justify-center rounded text-emerald-600 hover:bg-emerald-50 dark:hover:bg-emerald-950/30 disabled:opacity-30 cursor-pointer"
          title="Enter (Confirm)"
        >
          <Check className="h-3.5 w-3.5" />
        </button>
        <button
          type="button"
          onClick={onOpenInsertFunction}
          className="flex h-7 w-7 items-center justify-center rounded text-[var(--primary)] hover:bg-[var(--primary-light)] font-semibold cursor-pointer"
          title="Insert Function (fx)"
        >
          <FunctionSquare className="h-4 w-4" />
        </button>
      </div>

      {/* Formula Input */}
      <div className="relative flex-1">
        <input
          ref={inputRef}
          type="text"
          value={formulaValue}
          onFocus={() => {
            if (!isEditing) onStartEditing();
          }}
          onChange={(e) => {
            if (!isEditing) onStartEditing();
            onChangeFormula(e.target.value);
          }}
          onKeyDown={(e) => {
            if (suggestions.length > 0) {
              if (e.key === 'ArrowDown') {
                e.preventDefault();
                setAcIndex((prev) => (prev + 1) % suggestions.length);
                return;
              }
              if (e.key === 'ArrowUp') {
                e.preventDefault();
                setAcIndex((prev) => (prev - 1 + suggestions.length) % suggestions.length);
                return;
              }
              if (e.key === 'Tab') {
                e.preventDefault();
                applySuggestion(suggestions[acIndex] || suggestions[0]);
                return;
              }
            }
            if (e.key === 'Enter') {
              e.preventDefault();
              setDismissedAc(true);
              onCommitEdit();
            } else if (e.key === 'Escape') {
              e.preventDefault();
              setDismissedAc(true);
              onCancelEdit();
            }
          }}
          placeholder="Enter value or Excel formula (e.g. =SUM(B2:E2), =VLOOKUP(...), =IF(...))"
          className="h-7 w-full rounded border border-[var(--border)] bg-[var(--surface)] px-2.5 text-xs text-[var(--text)] outline-none focus:border-[var(--primary)] font-mono"
        />

        {/* Formula Autocomplete Popup */}
        {suggestions.length > 0 && (
          <div className="absolute left-0 top-8 z-50 w-96 max-w-full rounded-lg border border-[var(--border)] bg-[var(--surface)] p-1 shadow-xl">
            <div className="flex items-center justify-between px-2 py-1 border-b border-[var(--border-subtle)] text-[10px] text-[var(--text-muted)]">
              <span>Formula Suggestions (Tab to insert)</span>
              <span>{suggestions.length} match(es)</span>
            </div>
            <div className="max-h-56 overflow-y-auto py-0.5">
              {suggestions.map((fn, idx) => (
                <button
                  key={fn.name}
                  type="button"
                  onMouseDown={(e) => {
                    e.preventDefault();
                    applySuggestion(fn);
                  }}
                  className={`flex w-full flex-col rounded px-2.5 py-1.5 text-left transition-colors cursor-pointer ${
                    idx === acIndex
                      ? 'bg-[var(--primary-light)] text-[var(--primary)]'
                      : 'hover:bg-[var(--accent)] text-[var(--text)]'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono font-bold text-xs">{fn.name}</span>
                    <span className="text-[10px] rounded bg-[var(--surface-elevated)] border border-[var(--border)] px-1.5 py-0.2 text-[var(--text-muted)]">
                      {fn.category}
                    </span>
                  </div>
                  <div className="font-mono text-[10px] text-[var(--text-muted)] truncate">{fn.syntax}</div>
                  <div className="text-[10px] text-[var(--text-muted)] truncate">{fn.description}</div>
                </button>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

