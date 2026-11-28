'use client';

import React, { useState } from 'react';
import { SheetChart } from '@/lib/types';
import { colIndexToLetter } from '@/lib/sheets/cellUtils';
import { X, BarChart3, CopyMinus, SplitSquareHorizontal, MessageSquarePlus, Link2, Target, Activity, Navigation } from 'lucide-react';

export function SheetChartBuilderModal({
  isOpen,
  initialType,
  initialRange,
  onClose,
  onInsert,
}: {
  isOpen: boolean;
  initialType: SheetChart['type'];
  initialRange: string;
  onClose: () => void;
  onInsert: (chart: Omit<SheetChart, 'id'>) => void;
}) {
  const [type, setType] = useState<SheetChart['type']>(initialType);
  const [title, setTitle] = useState('Worksheet Chart');
  const [dataRange, setDataRange] = useState(initialRange || 'A1:E5');
  const [palette, setPalette] = useState('forest');
  const [showLegend, setShowLegend] = useState(true);

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4" onClick={onClose}>
      <div onClick={(e) => e.stopPropagation()} className="w-full max-w-md rounded-2xl border border-[var(--border)] bg-[var(--surface)] shadow-2xl overflow-hidden text-xs text-[var(--text)]">
        <div className="flex items-center justify-between border-b border-[var(--border)] px-4 py-3 font-semibold text-sm">
          <div className="flex items-center gap-2"><BarChart3 className="h-4 w-4 text-[var(--primary)]" /><span>Insert Live Spreadsheet Chart</span></div>
          <button onClick={onClose} className="rounded p-1 hover:bg-[var(--accent)] cursor-pointer"><X className="h-4 w-4" /></button>
        </div>
        <div className="p-4 space-y-3">
          <div>
            <label className="block text-[11px] text-[var(--text-muted)] mb-1">Chart Title</label>
            <input value={title} onChange={(e) => setTitle(e.target.value)} className="w-full rounded-lg border border-[var(--border)] bg-[var(--background)] px-3 py-1.5" />
          </div>
          <div className="grid grid-cols-2 gap-2">
            <div>
              <label className="block text-[11px] text-[var(--text-muted)] mb-1">Chart Type</label>
              <select value={type} onChange={(e) => setType(e.target.value as SheetChart['type'])} className="w-full rounded-lg border border-[var(--border)] bg-[var(--background)] px-2.5 py-1.5">
                <option value="column">Column Chart</option>
                <option value="bar">Horizontal Bar</option>
                <option value="line">Line Chart</option>
                <option value="area">Area Chart</option>
                <option value="pie">Pie Chart</option>
                <option value="doughnut">Doughnut Chart</option>
                <option value="scatter">Scatter Plot</option>
              </select>
            </div>
            <div>
              <label className="block text-[11px] text-[var(--text-muted)] mb-1">Data Range</label>
              <input value={dataRange} onChange={(e) => setDataRange(e.target.value.toUpperCase())} className="w-full rounded-lg border border-[var(--border)] bg-[var(--background)] px-2.5 py-1.5 font-mono" />
            </div>
          </div>
          <div className="grid grid-cols-2 gap-2 items-center">
            <div>
              <label className="block text-[11px] text-[var(--text-muted)] mb-1">Color Palette</label>
              <select value={palette} onChange={(e) => setPalette(e.target.value)} className="w-full rounded-lg border border-[var(--border)] bg-[var(--background)] px-2.5 py-1.5">
                <option value="forest">Docium Emerald</option>
                <option value="corporate">Corporate Blue</option>
                <option value="vibrant">Vibrant Multi</option>
              </select>
            </div>
            <label className="flex items-center gap-2 mt-4 cursor-pointer">
              <input type="checkbox" checked={showLegend} onChange={(e) => setShowLegend(e.target.checked)} className="accent-[var(--primary)]" />
              <span>Show Legend</span>
            </label>
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button onClick={onClose} className="rounded-lg border border-[var(--border)] px-3 py-1.5 hover:bg-[var(--accent)] cursor-pointer">Cancel</button>
            <button
              onClick={() => {
                onInsert({
                  type,
                  title: title.trim() || 'Chart',
                  dataRange: dataRange.trim() || 'A1:E5',
                  palette,
                  showLegend,
                  x: 380,
                  y: 60,
                  width: 440,
                  height: 290,
                });
                onClose();
              }}
              className="rounded-lg bg-[var(--primary)] px-4 py-1.5 font-semibold text-white hover:opacity-90 cursor-pointer"
            >
              Insert Chart
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

export function RemoveDuplicatesModal({
  isOpen,
  startCol,
  endCol,
  onClose,
  onRun,
}: {
  isOpen: boolean;
  startCol: number;
  endCol: number;
  onClose: () => void;
  onRun: (colIndices: number[], hasHeader: boolean) => void;
}) {
  const cols = Array.from({ length: Math.max(1, endCol - startCol + 1) }, (_, i) => startCol + i);
  const [selected, setSelected] = useState<number[]>(cols);
  const [hasHeader, setHasHeader] = useState(true);

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4" onClick={onClose}>
      <div onClick={(e) => e.stopPropagation()} className="w-full max-w-sm rounded-2xl border border-[var(--border)] bg-[var(--surface)] shadow-2xl overflow-hidden text-xs text-[var(--text)]">
        <div className="flex items-center justify-between border-b border-[var(--border)] px-4 py-3 font-semibold text-sm">
          <div className="flex items-center gap-2"><CopyMinus className="h-4 w-4 text-amber-600" /><span>Remove Duplicates</span></div>
          <button onClick={onClose} className="rounded p-1 hover:bg-[var(--accent)] cursor-pointer"><X className="h-4 w-4" /></button>
        </div>
        <div className="p-4 space-y-3">
          <label className="flex items-center gap-1.5 cursor-pointer">
            <input type="checkbox" checked={hasHeader} onChange={(e) => setHasHeader(e.target.checked)} className="accent-[var(--primary)]" />
            <span>My data has headers</span>
          </label>
          <div className="max-h-40 overflow-y-auto rounded border border-[var(--border)] p-2 space-y-1">
            {cols.map((c) => (
              <label key={c} className="flex items-center gap-2 px-1 py-0.5 cursor-pointer">
                <input
                  type="checkbox"
                  checked={selected.includes(c)}
                  onChange={(e) => setSelected((prev) => (e.target.checked ? [...prev, c] : prev.filter((x) => x !== c)))}
                  className="accent-[var(--primary)]"
                />
                <span>Column {colIndexToLetter(c)}</span>
              </label>
            ))}
          </div>
          <div className="flex justify-end gap-2">
            <button onClick={onClose} className="rounded-lg border border-[var(--border)] px-3 py-1.5 hover:bg-[var(--accent)] cursor-pointer">Cancel</button>
            <button
              onClick={() => {
                onRun(selected.length > 0 ? selected : cols, hasHeader);
                onClose();
              }}
              className="rounded-lg bg-[var(--primary)] px-4 py-1.5 font-semibold text-white cursor-pointer"
            >
              Remove Duplicates
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

export function TextToColumnsModal({
  isOpen,
  onClose,
  onRun,
}: {
  isOpen: boolean;
  onClose: () => void;
  onRun: (delimiter: string) => void;
}) {
  const [delimiter, setDelimiter] = useState(',');
  const [customDelim, setCustomDelim] = useState('|');

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4" onClick={onClose}>
      <div onClick={(e) => e.stopPropagation()} className="w-full max-w-sm rounded-2xl border border-[var(--border)] bg-[var(--surface)] shadow-2xl overflow-hidden text-xs text-[var(--text)]">
        <div className="flex items-center justify-between border-b border-[var(--border)] px-4 py-3 font-semibold text-sm">
          <div className="flex items-center gap-2"><SplitSquareHorizontal className="h-4 w-4 text-[var(--primary)]" /><span>Split Text to Columns</span></div>
          <button onClick={onClose} className="rounded p-1 hover:bg-[var(--accent)] cursor-pointer"><X className="h-4 w-4" /></button>
        </div>
        <div className="p-4 space-y-3">
          <label className="block text-[11px] text-[var(--text-muted)]">Choose Delimiter</label>
          <select value={delimiter} onChange={(e) => setDelimiter(e.target.value)} className="w-full rounded-lg border border-[var(--border)] bg-[var(--background)] px-2.5 py-1.5">
            <option value=",">Comma (,)</option>
            <option value=";">Semicolon (;)</option>
            <option value=" ">Space</option>
            <option value="\t">Tab</option>
            <option value="custom">Custom</option>
          </select>
          {delimiter === 'custom' && (
            <input value={customDelim} onChange={(e) => setCustomDelim(e.target.value)} placeholder="Delimiter character" className="w-full rounded border border-[var(--border)] bg-[var(--background)] px-2.5 py-1.5" />
          )}
          <div className="flex justify-end gap-2 pt-2">
            <button onClick={onClose} className="rounded-lg border border-[var(--border)] px-3 py-1.5 hover:bg-[var(--accent)] cursor-pointer">Cancel</button>
            <button
              onClick={() => {
                onRun(delimiter === 'custom' ? customDelim : delimiter === '\\t' ? '\t' : delimiter);
                onClose();
              }}
              className="rounded-lg bg-[var(--primary)] px-4 py-1.5 font-semibold text-white cursor-pointer"
            >
              Split Columns
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

export function CellCommentModal({
  isOpen,
  coord,
  initialComment,
  onClose,
  onSave,
}: {
  isOpen: boolean;
  coord: string;
  initialComment: string;
  onClose: () => void;
  onSave: (comment: string) => void;
}) {
  const [text, setText] = useState(initialComment);
  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4" onClick={onClose}>
      <div onClick={(e) => e.stopPropagation()} className="w-full max-w-sm rounded-2xl border border-[var(--border)] bg-[var(--surface)] shadow-2xl overflow-hidden text-xs text-[var(--text)]">
        <div className="flex items-center justify-between border-b border-[var(--border)] px-4 py-3 font-semibold text-sm">
          <div className="flex items-center gap-2"><MessageSquarePlus className="h-4 w-4 text-[var(--primary)]" /><span>Cell Note ({coord})</span></div>
          <button onClick={onClose} className="rounded p-1 hover:bg-[var(--accent)] cursor-pointer"><X className="h-4 w-4" /></button>
        </div>
        <div className="p-4 space-y-3">
          <textarea
            rows={4}
            value={text}
            onChange={(e) => setText(e.target.value)}
            placeholder="Write a comment or audit note for this cell..."
            className="w-full rounded-lg border border-[var(--border)] bg-[var(--background)] p-2.5 text-xs outline-none focus:border-[var(--primary)]"
          />
          <div className="flex justify-end gap-2">
            <button onClick={onClose} className="rounded-lg border border-[var(--border)] px-3 py-1.5 hover:bg-[var(--accent)] cursor-pointer">Cancel</button>
            <button onClick={() => { onSave(text.trim()); onClose(); }} className="rounded-lg bg-[var(--primary)] px-4 py-1.5 font-semibold text-white cursor-pointer">Save Note</button>
          </div>
        </div>
      </div>
    </div>
  );
}

export function CellHyperlinkModal({
  isOpen,
  coord,
  initialLink,
  initialLabel,
  onClose,
  onSave,
}: {
  isOpen: boolean;
  coord: string;
  initialLink: string;
  initialLabel: string;
  onClose: () => void;
  onSave: (url: string, label: string) => void;
}) {
  const [url, setUrl] = useState(initialLink);
  const [label, setLabel] = useState(initialLabel);
  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4" onClick={onClose}>
      <div onClick={(e) => e.stopPropagation()} className="w-full max-w-sm rounded-2xl border border-[var(--border)] bg-[var(--surface)] shadow-2xl overflow-hidden text-xs text-[var(--text)]">
        <div className="flex items-center justify-between border-b border-[var(--border)] px-4 py-3 font-semibold text-sm">
          <div className="flex items-center gap-2"><Link2 className="h-4 w-4 text-[var(--primary)]" /><span>Insert Hyperlink ({coord})</span></div>
          <button onClick={onClose} className="rounded p-1 hover:bg-[var(--accent)] cursor-pointer"><X className="h-4 w-4" /></button>
        </div>
        <div className="p-4 space-y-3">
          <div>
            <label className="block text-[11px] text-[var(--text-muted)] mb-1">Display Text</label>
            <input value={label} onChange={(e) => setLabel(e.target.value)} placeholder="Link text..." className="w-full rounded-lg border border-[var(--border)] bg-[var(--background)] px-2.5 py-1.5" />
          </div>
          <div>
            <label className="block text-[11px] text-[var(--text-muted)] mb-1">URL Address</label>
            <input value={url} onChange={(e) => setUrl(e.target.value)} placeholder="https://example.com" className="w-full rounded-lg border border-[var(--border)] bg-[var(--background)] px-2.5 py-1.5" />
          </div>
          <div className="flex justify-end gap-2">
            <button onClick={onClose} className="rounded-lg border border-[var(--border)] px-3 py-1.5 hover:bg-[var(--accent)] cursor-pointer">Cancel</button>
            <button onClick={() => { onSave(url.trim(), label.trim() || url.trim()); onClose(); }} className="rounded-lg bg-[var(--primary)] px-4 py-1.5 font-semibold text-white cursor-pointer">Apply Link</button>
          </div>
        </div>
      </div>
    </div>
  );
}

export function SparklineModal({
  isOpen,
  initialType,
  targetCoord,
  onClose,
  onInsert,
}: {
  isOpen: boolean;
  initialType: 'line' | 'bar' | 'winloss';
  targetCoord: string;
  onClose: () => void;
  onInsert: (range: string, type: 'line' | 'bar' | 'winloss', color: string) => void;
}) {
  const [range, setRange] = useState('B2:E2');
  const [type, setType] = useState<'line' | 'bar' | 'winloss'>(initialType);
  const [color, setColor] = useState('#245C45');
  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4" onClick={onClose}>
      <div onClick={(e) => e.stopPropagation()} className="w-full max-w-sm rounded-2xl border border-[var(--border)] bg-[var(--surface)] shadow-2xl overflow-hidden text-xs text-[var(--text)]">
        <div className="flex items-center justify-between border-b border-[var(--border)] px-4 py-3 font-semibold text-sm">
          <div className="flex items-center gap-2"><Activity className="h-4 w-4 text-[var(--primary)]" /><span>Insert Sparkline in {targetCoord}</span></div>
          <button onClick={onClose} className="rounded p-1 hover:bg-[var(--accent)] cursor-pointer"><X className="h-4 w-4" /></button>
        </div>
        <div className="p-4 space-y-3">
          <div>
            <label className="block text-[11px] text-[var(--text-muted)] mb-1">Data Range</label>
            <input value={range} onChange={(e) => setRange(e.target.value.toUpperCase())} placeholder="B2:E2" className="w-full rounded-lg border border-[var(--border)] bg-[var(--background)] px-2.5 py-1.5 font-mono" />
          </div>
          <div className="grid grid-cols-2 gap-2">
            <div>
              <label className="block text-[11px] text-[var(--text-muted)] mb-1">Type</label>
              <select value={type} onChange={(e) => setType(e.target.value as any)} className="w-full rounded-lg border border-[var(--border)] bg-[var(--background)] px-2 py-1.5">
                <option value="line">Line</option>
                <option value="bar">Column Bar</option>
                <option value="winloss">Win / Loss</option>
              </select>
            </div>
            <div>
              <label className="block text-[11px] text-[var(--text-muted)] mb-1">Color</label>
              <input type="color" value={color} onChange={(e) => setColor(e.target.value)} className="h-8 w-full rounded border border-[var(--border)] bg-[var(--background)]" />
            </div>
          </div>
          <div className="flex justify-end gap-2 pt-1">
            <button onClick={onClose} className="rounded-lg border border-[var(--border)] px-3 py-1.5 hover:bg-[var(--accent)] cursor-pointer">Cancel</button>
            <button onClick={() => { if (range.trim()) { onInsert(range.trim(), type, color); onClose(); } }} className="rounded-lg bg-[var(--primary)] px-4 py-1.5 font-semibold text-white cursor-pointer">Insert Sparkline</button>
          </div>
        </div>
      </div>
    </div>
  );
}

export function GoalSeekModal({
  isOpen,
  defaultSetCell,
  onClose,
  onRun,
}: {
  isOpen: boolean;
  defaultSetCell: string;
  onClose: () => void;
  onRun: (setCell: string, targetValue: number, byChangingCell: string) => string | null;
}) {
  const [setCell, setSetCell] = useState(defaultSetCell);
  const [targetVal, setTargetVal] = useState('0');
  const [changingCell, setChangingCell] = useState('');
  const [err, setErr] = useState('');
  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4" onClick={onClose}>
      <div onClick={(e) => e.stopPropagation()} className="w-full max-w-sm rounded-2xl border border-[var(--border)] bg-[var(--surface)] shadow-2xl overflow-hidden text-xs text-[var(--text)]">
        <div className="flex items-center justify-between border-b border-[var(--border)] px-4 py-3 font-semibold text-sm">
          <div className="flex items-center gap-2"><Target className="h-4 w-4 text-[var(--primary)]" /><span>Goal Seek Solver</span></div>
          <button onClick={onClose} className="rounded p-1 hover:bg-[var(--accent)] cursor-pointer"><X className="h-4 w-4" /></button>
        </div>
        <div className="p-4 space-y-3">
          <div>
            <label className="block text-[11px] text-[var(--text-muted)] mb-1">Set formula cell</label>
            <input value={setCell} onChange={(e) => setSetCell(e.target.value.toUpperCase())} placeholder="e.g. F5" className="w-full rounded-lg border border-[var(--border)] bg-[var(--background)] px-2.5 py-1.5 font-mono" />
          </div>
          <div>
            <label className="block text-[11px] text-[var(--text-muted)] mb-1">To value</label>
            <input type="number" value={targetVal} onChange={(e) => setTargetVal(e.target.value)} className="w-full rounded-lg border border-[var(--border)] bg-[var(--background)] px-2.5 py-1.5 font-mono" />
          </div>
          <div>
            <label className="block text-[11px] text-[var(--text-muted)] mb-1">By changing cell</label>
            <input value={changingCell} onChange={(e) => setChangingCell(e.target.value.toUpperCase())} placeholder="e.g. B2" className="w-full rounded-lg border border-[var(--border)] bg-[var(--background)] px-2.5 py-1.5 font-mono" />
          </div>
          {err && <div className="text-[11px] text-rose-600">{err}</div>}
          <div className="flex justify-end gap-2 pt-1">
            <button onClick={onClose} className="rounded-lg border border-[var(--border)] px-3 py-1.5 hover:bg-[var(--accent)] cursor-pointer">Cancel</button>
            <button
              onClick={() => {
                const msg = onRun(setCell.trim().toUpperCase(), Number(targetVal), changingCell.trim().toUpperCase());
                if (msg) setErr(msg);
                else onClose();
              }}
              className="rounded-lg bg-[var(--primary)] px-4 py-1.5 font-semibold text-white cursor-pointer"
            >
              Solve
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

export function GoToModal({
  isOpen,
  onClose,
  onGoTo,
}: {
  isOpen: boolean;
  onClose: () => void;
  onGoTo: (ref: string) => void;
}) {
  const [ref, setRef] = useState('');
  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4" onClick={onClose}>
      <div onClick={(e) => e.stopPropagation()} className="w-full max-w-xs rounded-2xl border border-[var(--border)] bg-[var(--surface)] shadow-2xl overflow-hidden text-xs text-[var(--text)]">
        <div className="flex items-center justify-between border-b border-[var(--border)] px-4 py-3 font-semibold text-sm">
          <div className="flex items-center gap-2"><Navigation className="h-4 w-4 text-[var(--primary)]" /><span>Go To Reference</span></div>
          <button onClick={onClose} className="rounded p-1 hover:bg-[var(--accent)] cursor-pointer"><X className="h-4 w-4" /></button>
        </div>
        <div className="p-4 space-y-3">
          <input
            autoFocus
            value={ref}
            onChange={(e) => setRef(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && ref.trim()) { onGoTo(ref.trim()); onClose(); }
            }}
            placeholder="e.g. D25, A1:F20, or NamedRange"
            className="w-full rounded-lg border border-[var(--border)] bg-[var(--background)] px-2.5 py-1.5 font-mono"
          />
          <div className="flex justify-end gap-2">
            <button onClick={onClose} className="rounded-lg border border-[var(--border)] px-3 py-1.5 hover:bg-[var(--accent)] cursor-pointer">Cancel</button>
            <button onClick={() => { if (ref.trim()) { onGoTo(ref.trim()); onClose(); } }} className="rounded-lg bg-[var(--primary)] px-4 py-1.5 font-semibold text-white cursor-pointer">OK</button>
          </div>
        </div>
      </div>
    </div>
  );
}

