'use client';

import React from 'react';
import { Minus, Plus, Grid, Maximize2 } from 'lucide-react';

export interface SelectionAggregates {
  count: number;
  numCount: number;
  sum: number;
  average: number;
  min: number;
  max: number;
}

interface SpreadsheetStatusBarProps {
  mode: 'Ready' | 'Edit';
  aggregates: SelectionAggregates;
  zoomLevel: number;
  onChangeZoom: (z: number) => void;
  showFormulas: boolean;
  onToggleShowFormulas: () => void;
  isFocusMode: boolean;
  onToggleFocusMode: () => void;
  isProtected?: boolean;
}

export function SpreadsheetStatusBar({
  mode,
  aggregates,
  zoomLevel,
  onChangeZoom,
  showFormulas,
  onToggleShowFormulas,
  isFocusMode,
  onToggleFocusMode,
  isProtected,
}: SpreadsheetStatusBarProps) {
  const fmt = (n: number) =>
    Number.isInteger(n) ? n.toLocaleString('en-US') : (Math.round(n * 100) / 100).toLocaleString('en-US');

  return (
    <div className="flex h-7 items-center justify-between border-t border-[var(--border)] bg-[var(--surface)] px-3 text-[11px] text-[var(--text-muted)] shrink-0 select-none print:hidden">
      <div className="flex items-center gap-3">
        <span className="font-medium text-[var(--primary)]">{mode}</span>
        {isProtected && (
          <span className="rounded bg-amber-100 dark:bg-amber-950/40 px-1.5 py-0.2 text-[10px] font-medium text-amber-700 dark:text-amber-300">
            Protected Sheet
          </span>
        )}
        {showFormulas && (
          <span className="rounded bg-[var(--primary-light)] px-1.5 py-0.2 text-[10px] font-mono text-[var(--primary)]">
            Formula View
          </span>
        )}
      </div>

      {/* Right: Excel Auto-Calc Summary + Zoom Controls */}
      <div className="flex items-center gap-4">
        {aggregates.count > 1 && (
          <div className="hidden md:flex items-center gap-3 font-mono text-[11px] text-[var(--text)]">
            {aggregates.numCount > 0 && (
              <>
                <span>
                  <span className="text-[var(--text-muted)]">Average:</span> {fmt(aggregates.average)}
                </span>
                <span>
                  <span className="text-[var(--text-muted)]">Min:</span> {fmt(aggregates.min)}
                </span>
                <span>
                  <span className="text-[var(--text-muted)]">Max:</span> {fmt(aggregates.max)}
                </span>
              </>
            )}
            <span>
              <span className="text-[var(--text-muted)]">Count:</span> {aggregates.count}
            </span>
            {aggregates.numCount > 0 && (
              <span className="font-semibold text-[var(--primary)]">
                <span className="text-[var(--text-muted)] font-normal">Sum:</span> {fmt(aggregates.sum)}
              </span>
            )}
          </div>
        )}

        <div className="flex items-center gap-1 border-l border-[var(--border)] pl-3">
          <button
            type="button"
            onClick={onToggleShowFormulas}
            className={`rounded p-1 hover:bg-[var(--accent)] cursor-pointer ${
              showFormulas ? 'text-[var(--primary)] bg-[var(--primary-light)]' : ''
            }`}
            title="Show Formulas (Ctrl+`)"
          >
            <Grid className="h-3 w-3" />
          </button>
          <button
            type="button"
            onClick={onToggleFocusMode}
            className={`rounded p-1 hover:bg-[var(--accent)] cursor-pointer ${
              isFocusMode ? 'text-[var(--primary)] bg-[var(--primary-light)]' : ''
            }`}
            title="Full Screen Focus Mode"
          >
            <Maximize2 className="h-3 w-3" />
          </button>
        </div>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => onChangeZoom(Math.max(50, zoomLevel - 10))}
            className="rounded p-0.5 hover:bg-[var(--accent)] cursor-pointer"
            title="Zoom Out"
          >
            <Minus className="h-3 w-3" />
          </button>
          <input
            type="range"
            min={50}
            max={200}
            step={10}
            value={zoomLevel}
            onChange={(e) => onChangeZoom(Number(e.target.value))}
            className="w-20 accent-[var(--primary)] cursor-pointer"
          />
          <button
            type="button"
            onClick={() => onChangeZoom(Math.min(200, zoomLevel + 10))}
            className="rounded p-0.5 hover:bg-[var(--accent)] cursor-pointer"
            title="Zoom In"
          >
            <Plus className="h-3 w-3" />
          </button>
          <button
            type="button"
            onClick={() => onChangeZoom(100)}
            className="w-10 text-right font-mono text-[10px] hover:text-[var(--primary)] cursor-pointer"
            title="Reset Zoom to 100%"
          >
            {zoomLevel}%
          </button>
        </div>
      </div>
    </div>
  );
}

