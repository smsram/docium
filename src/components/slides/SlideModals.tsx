'use client';

import React, { useEffect, useState } from 'react';
import { SlideChartData, SlideNumberConfig, SlidePage, SlideVersionSnapshot } from '@/lib/types';
import { Select } from '@/components/ui/Select';
import { X, History, RotateCcw, Search, Table as TableIcon, BarChart3, Link2, Hash } from 'lucide-react';

// 1. Insert Table Modal
export function SlideTableModal({
  isOpen,
  onClose,
  onInsert,
}: {
  isOpen: boolean;
  onClose: () => void;
  onInsert: (rows: string[][], accentColor: string) => void;
}) {
  const [rowCount, setRowCount] = useState(4);
  const [colCount, setColCount] = useState(3);
  const [accentColor, setAccentColor] = useState('#245C45');

  if (!isOpen) return null;

  const handleConfirm = () => {
    const rows = Array.from({ length: Math.max(1, Math.min(12, rowCount)) }, (_, r) =>
      Array.from({ length: Math.max(1, Math.min(8, colCount)) }, (_, c) =>
        r === 0 ? `Header ${c + 1}` : `Cell ${r},${c + 1}`
      )
    );
    onInsert(rows, accentColor);
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4" onClick={onClose}>
      <div onClick={(e) => e.stopPropagation()} className="w-full max-w-sm rounded-2xl border border-[var(--border)] bg-[var(--surface)] shadow-2xl overflow-hidden text-xs text-[var(--text)]">
        <div className="flex items-center justify-between border-b border-[var(--border)] px-4 py-3 font-semibold text-sm">
          <div className="flex items-center gap-2">
            <TableIcon className="h-4 w-4 text-[var(--primary)]" />
            <span>Insert Slide Table</span>
          </div>
          <button onClick={onClose} className="rounded p-1 hover:bg-[var(--accent)] cursor-pointer"><X className="h-4 w-4" /></button>
        </div>

        <div className="p-4 space-y-3">
          <div className="grid grid-cols-2 gap-3">
            <label className="space-y-1 block">
              <span className="font-medium text-[var(--text-muted)]">Rows (1-12)</span>
              <input
                type="number"
                min={1}
                max={12}
                value={rowCount}
                onChange={(e) => setRowCount(Number(e.target.value))}
                className="w-full rounded-lg border border-[var(--border)] bg-[var(--background)] px-2.5 py-1.5 outline-none focus:border-[var(--primary)]"
              />
            </label>
            <label className="space-y-1 block">
              <span className="font-medium text-[var(--text-muted)]">Columns (1-8)</span>
              <input
                type="number"
                min={1}
                max={8}
                value={colCount}
                onChange={(e) => setColCount(Number(e.target.value))}
                className="w-full rounded-lg border border-[var(--border)] bg-[var(--background)] px-2.5 py-1.5 outline-none focus:border-[var(--primary)]"
              />
            </label>
          </div>

          <label className="space-y-1 block">
            <span className="font-medium text-[var(--text-muted)]">Header Accent Color</span>
            <div className="flex items-center gap-2">
              {['#245C45', '#2563EB', '#7C3AED', '#B45309', '#1E293B'].map((c) => (
                <button
                  key={c}
                  type="button"
                  onClick={() => setAccentColor(c)}
                  style={{ backgroundColor: c }}
                  className={`h-6 w-6 rounded-full border-2 cursor-pointer ${
                    accentColor === c ? 'border-white ring-2 ring-[var(--primary)]' : 'border-transparent'
                  }`}
                />
              ))}
            </div>
          </label>

          <div className="flex justify-end gap-2 pt-2">
            <button onClick={onClose} className="rounded-lg border border-[var(--border)] px-3 py-1.5 hover:bg-[var(--accent)] cursor-pointer">Cancel</button>
            <button onClick={handleConfirm} className="rounded-lg bg-[var(--primary)] px-4 py-1.5 font-semibold text-white hover:opacity-90 cursor-pointer">
              Insert Table
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

// 2. Insert Chart Modal
export function SlideChartModal({
  isOpen,
  defaultType,
  onClose,
  onInsert,
}: {
  isOpen: boolean;
  defaultType: SlideChartData['chartType'];
  onClose: () => void;
  onInsert: (chart: SlideChartData) => void;
}) {
  const [chartType, setChartType] = useState<SlideChartData['chartType']>(defaultType || 'bar');
  const [title, setTitle] = useState('Quarterly Performance');
  const [categoriesRaw, setCategoriesRaw] = useState('Q1, Q2, Q3, Q4');
  const [seriesName, setSeriesName] = useState('Revenue ($K)');
  const [valuesRaw, setValuesRaw] = useState('120, 165, 210, 275');

  useEffect(() => {
    if (isOpen && defaultType) {
      setChartType(defaultType);
    }
  }, [isOpen, defaultType]);

  if (!isOpen) return null;

  const handleConfirm = () => {
    const categories = categoriesRaw.split(',').map((s) => s.trim()).filter(Boolean);
    const values = valuesRaw.split(',').map((s) => Number(s.trim())).filter((n) => Number.isFinite(n));
    onInsert({
      chartType,
      title: title.trim() || 'Chart',
      categories: categories.length ? categories : ['A', 'B', 'C', 'D'],
      series: [{ name: seriesName.trim() || 'Series 1', values: values.length ? values : [40, 65, 80, 95], color: '#245C45' }],
    });
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4" onClick={onClose}>
      <div onClick={(e) => e.stopPropagation()} className="w-full max-w-md rounded-2xl border border-[var(--border)] bg-[var(--surface)] shadow-2xl overflow-hidden text-xs text-[var(--text)]">
        <div className="flex items-center justify-between border-b border-[var(--border)] px-4 py-3 font-semibold text-sm">
          <div className="flex items-center gap-2">
            <BarChart3 className="h-4 w-4 text-[var(--primary)]" />
            <span>Insert Slide Chart</span>
          </div>
          <button onClick={onClose} className="rounded p-1 hover:bg-[var(--accent)] cursor-pointer"><X className="h-4 w-4" /></button>
        </div>

        <div className="p-4 space-y-3">
          <div className="grid grid-cols-4 gap-1.5">
            {(['bar', 'line', 'area', 'pie'] as const).map((tp) => (
              <button
                key={tp}
                type="button"
                onClick={() => setChartType(tp)}
                className={`rounded-lg border py-1.5 capitalize font-medium cursor-pointer ${
                  chartType === tp ? 'border-[var(--primary)] bg-[var(--primary-light)] text-[var(--primary)]' : 'border-[var(--border)] hover:bg-[var(--accent)]'
                }`}
              >
                {tp}
              </button>
            ))}
          </div>

          <label className="block space-y-1">
            <span className="font-medium text-[var(--text-muted)]">Chart Title</span>
            <input value={title} onChange={(e) => setTitle(e.target.value)} className="w-full rounded-lg border border-[var(--border)] bg-[var(--background)] px-2.5 py-1.5 outline-none focus:border-[var(--primary)]" />
          </label>
          <label className="block space-y-1">
            <span className="font-medium text-[var(--text-muted)]">Categories (comma-separated)</span>
            <input value={categoriesRaw} onChange={(e) => setCategoriesRaw(e.target.value)} className="w-full rounded-lg border border-[var(--border)] bg-[var(--background)] px-2.5 py-1.5 outline-none focus:border-[var(--primary)] font-mono" />
          </label>
          <div className="grid grid-cols-2 gap-2">
            <label className="block space-y-1">
              <span className="font-medium text-[var(--text-muted)]">Series Name</span>
              <input value={seriesName} onChange={(e) => setSeriesName(e.target.value)} className="w-full rounded-lg border border-[var(--border)] bg-[var(--background)] px-2.5 py-1.5 outline-none focus:border-[var(--primary)]" />
            </label>
            <label className="block space-y-1">
              <span className="font-medium text-[var(--text-muted)]">Values (comma-separated)</span>
              <input value={valuesRaw} onChange={(e) => setValuesRaw(e.target.value)} className="w-full rounded-lg border border-[var(--border)] bg-[var(--background)] px-2.5 py-1.5 outline-none focus:border-[var(--primary)] font-mono" />
            </label>
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <button onClick={onClose} className="rounded-lg border border-[var(--border)] px-3 py-1.5 hover:bg-[var(--accent)] cursor-pointer">Cancel</button>
            <button onClick={handleConfirm} className="rounded-lg bg-[var(--primary)] px-4 py-1.5 font-semibold text-white hover:opacity-90 cursor-pointer">
              Insert Chart
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

// 3. Find & Replace Modal
export function SlideFindReplaceModal({
  isOpen,
  onClose,
  onReplaceAll,
}: {
  isOpen: boolean;
  onClose: () => void;
  onReplaceAll: (findText: string, replaceText: string) => number;
}) {
  const [findText, setFindText] = useState('');
  const [replaceText, setReplaceText] = useState('');
  const [status, setStatus] = useState('');

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4" onClick={onClose}>
      <div onClick={(e) => e.stopPropagation()} className="w-full max-w-sm rounded-2xl border border-[var(--border)] bg-[var(--surface)] shadow-2xl overflow-hidden text-xs text-[var(--text)]">
        <div className="flex items-center justify-between border-b border-[var(--border)] px-4 py-3 font-semibold text-sm">
          <div className="flex items-center gap-2">
            <Search className="h-4 w-4 text-[var(--primary)]" />
            <span>Find &amp; Replace Across Deck</span>
          </div>
          <button onClick={onClose} className="rounded p-1 hover:bg-[var(--accent)] cursor-pointer"><X className="h-4 w-4" /></button>
        </div>
        <div className="p-4 space-y-3">
          <input value={findText} onChange={(e) => setFindText(e.target.value)} placeholder="Find text across all slides..." className="w-full rounded-lg border border-[var(--border)] bg-[var(--background)] px-3 py-1.5 outline-none focus:border-[var(--primary)]" />
          <input value={replaceText} onChange={(e) => setReplaceText(e.target.value)} placeholder="Replace with..." className="w-full rounded-lg border border-[var(--border)] bg-[var(--background)] px-3 py-1.5 outline-none focus:border-[var(--primary)]" />
          {status && <p className="text-[11px] font-medium text-[var(--primary)]">{status}</p>}
          <div className="flex justify-end gap-2">
            <button onClick={onClose} className="rounded-lg border border-[var(--border)] px-3 py-1.5 hover:bg-[var(--accent)] cursor-pointer">Close</button>
            <button
              onClick={() => {
                if (!findText) return;
                const count = onReplaceAll(findText, replaceText);
                setStatus(`Replaced ${count} occurrence(s) across presentation.`);
              }}
              className="rounded-lg bg-[var(--primary)] px-4 py-1.5 font-semibold text-white hover:opacity-90 cursor-pointer"
            >
              Replace All
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

// 4. Deck Statistics Modal
export function SlideStatsModal({
  isOpen,
  onClose,
  slides,
  title,
}: {
  isOpen: boolean;
  onClose: () => void;
  slides: SlidePage[];
  title: string;
}) {
  if (!isOpen) return null;
  const totalElements = slides.reduce((a, s) => a + s.elements.length, 0);
  const animatedElements = slides.reduce(
    (a, s) => a + s.elements.filter((e) => Boolean(e.animation) || (e.animations?.length || 0) > 0).length,
    0
  );
  const wordCount = slides.reduce(
    (a, s) =>
      a +
      s.elements.reduce((b, e) => b + (e.content ? e.content.trim().split(/\s+/).filter(Boolean).length : 0), 0) +
      (s.notes ? s.notes.trim().split(/\s+/).filter(Boolean).length : 0),
    0
  );
  const hiddenCount = slides.filter((s) => s.hidden).length;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4" onClick={onClose}>
      <div onClick={(e) => e.stopPropagation()} className="w-full max-w-sm rounded-2xl border border-[var(--border)] bg-[var(--surface)] shadow-2xl overflow-hidden text-xs text-[var(--text)]">
        <div className="flex items-center justify-between border-b border-[var(--border)] px-4 py-3 font-semibold text-sm">
          <span>Presentation Statistics</span>
          <button onClick={onClose} className="rounded p-1 hover:bg-[var(--accent)] cursor-pointer"><X className="h-4 w-4" /></button>
        </div>
        <div className="p-4 space-y-2.5">
          <div className="font-semibold text-sm text-[var(--primary)] truncate">{title}</div>
          <div className="grid grid-cols-2 gap-2">
            <div className="rounded-lg border border-[var(--border)] bg-[var(--surface-elevated)] p-2.5">
              <div className="text-[10px] text-[var(--text-muted)]">Total Slides</div>
              <div className="text-lg font-bold">{slides.length}</div>
            </div>
            <div className="rounded-lg border border-[var(--border)] bg-[var(--surface-elevated)] p-2.5">
              <div className="text-[10px] text-[var(--text-muted)]">Objects &amp; Shapes</div>
              <div className="text-lg font-bold">{totalElements}</div>
            </div>
            <div className="rounded-lg border border-[var(--border)] bg-[var(--surface-elevated)] p-2.5">
              <div className="text-[10px] text-[var(--text-muted)]">Animated Objects</div>
              <div className="text-lg font-bold">{animatedElements}</div>
            </div>
            <div className="rounded-lg border border-[var(--border)] bg-[var(--surface-elevated)] p-2.5">
              <div className="text-[10px] text-[var(--text-muted)]">Total Words (w/ Notes)</div>
              <div className="text-lg font-bold">{wordCount}</div>
            </div>
          </div>
          {hiddenCount > 0 && <div className="text-[11px] text-[var(--text-muted)]">Hidden slides: {hiddenCount}</div>}
          <div className="flex justify-end pt-1">
            <button onClick={onClose} className="rounded-lg bg-[var(--primary)] px-4 py-1.5 font-semibold text-white cursor-pointer">Done</button>
          </div>
        </div>
      </div>
    </div>
  );
}

// 5. Version History Modal
export function SlideVersionHistoryModal({
  isOpen,
  onClose,
  snapshots,
  onSaveSnapshot,
  onRestore,
  onDeleteSnapshot,
}: {
  isOpen: boolean;
  onClose: () => void;
  snapshots: SlideVersionSnapshot[];
  onSaveSnapshot: (label?: string) => void;
  onRestore: (snap: SlideVersionSnapshot) => void;
  onDeleteSnapshot?: (snapshotId: string) => void;
}) {
  const [label, setLabel] = useState('');
  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4" onClick={onClose}>
      <div onClick={(e) => e.stopPropagation()} className="w-full max-w-md rounded-2xl border border-[var(--border)] bg-[var(--surface)] shadow-2xl overflow-hidden text-xs text-[var(--text)]">
        <div className="flex items-center justify-between border-b border-[var(--border)] px-4 py-3 font-semibold text-sm">
          <div className="flex items-center gap-2">
            <History className="h-4 w-4 text-[var(--primary)]" />
            <span>Deck Version History</span>
          </div>
          <button onClick={onClose} className="rounded p-1 hover:bg-[var(--accent)] cursor-pointer"><X className="h-4 w-4" /></button>
        </div>

        <div className="p-4 space-y-3">
          <div className="flex gap-2">
            <input
              value={label}
              onChange={(e) => setLabel(e.target.value)}
              placeholder="Snapshot label (e.g. Board Review v2)..."
              className="flex-1 rounded-lg border border-[var(--border)] bg-[var(--background)] px-3 py-1.5 outline-none focus:border-[var(--primary)]"
            />
            <button
              onClick={() => {
                onSaveSnapshot(label.trim() || undefined);
                setLabel('');
              }}
              className="rounded-lg bg-[var(--primary)] px-3 py-1.5 font-semibold text-white hover:opacity-90 cursor-pointer"
            >
              Save Snapshot
            </button>
          </div>

          <div className="max-h-60 overflow-y-auto space-y-1.5">
            {snapshots.length === 0 ? (
              <div className="rounded-lg border border-dashed border-[var(--border)] py-8 text-center text-[var(--text-muted)]">
                No snapshots saved yet.
              </div>
            ) : (
              snapshots.map((snap) => (
                <div key={snap.id} className="flex items-center justify-between rounded-lg border border-[var(--border)] bg-[var(--surface-elevated)] px-3 py-2">
                  <div className="min-w-0 pr-2">
                    <div className="font-semibold truncate">{snap.label || 'Saved Snapshot'}</div>
                    <div className="text-[10px] text-[var(--text-muted)]">
                      {new Date(snap.timestamp).toLocaleString()} • {snap.slideCount} slides
                    </div>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      onClick={() => { onRestore(snap); onClose(); }}
                      className="inline-flex items-center gap-1 rounded border border-[var(--border)] bg-[var(--surface)] px-2.5 py-1 hover:bg-[var(--primary-light)] hover:text-[var(--primary)] cursor-pointer"
                    >
                      <RotateCcw className="h-3 w-3" /> Restore
                    </button>
                    {onDeleteSnapshot && (
                      <button
                        onClick={() => onDeleteSnapshot(snap.id)}
                        className="rounded p-1 text-[var(--text-muted)] hover:bg-rose-500/10 hover:text-rose-600 cursor-pointer"
                        title="Delete Snapshot"
                      >
                        <X className="h-3.5 w-3.5" />
                      </button>
                    )}
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

// 6. Hyperlink Modal
export function SlideLinkModal({
  isOpen,
  initialUrl,
  onClose,
  onSave,
}: {
  isOpen: boolean;
  initialUrl?: string;
  onClose: () => void;
  onSave: (url: string | undefined) => void;
}) {
  const [url, setUrl] = useState(initialUrl || 'https://');
  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4" onClick={onClose}>
      <div onClick={(e) => e.stopPropagation()} className="w-full max-w-sm rounded-2xl border border-[var(--border)] bg-[var(--surface)] shadow-2xl overflow-hidden text-xs text-[var(--text)]">
        <div className="flex items-center justify-between border-b border-[var(--border)] px-4 py-3 font-semibold text-sm">
          <div className="flex items-center gap-2">
            <Link2 className="h-4 w-4 text-[var(--primary)]" />
            <span>Object Hyperlink</span>
          </div>
          <button onClick={onClose} className="rounded p-1 hover:bg-[var(--accent)] cursor-pointer"><X className="h-4 w-4" /></button>
        </div>
        <div className="p-4 space-y-3">
          <input
            value={url}
            onChange={(e) => setUrl(e.target.value)}
            placeholder="https://..."
            className="w-full rounded-lg border border-[var(--border)] bg-[var(--background)] px-3 py-1.5 outline-none focus:border-[var(--primary)]"
          />
          <div className="flex justify-between pt-1">
            <button onClick={() => { onSave(undefined); onClose(); }} className="rounded-lg border border-[var(--border)] px-3 py-1.5 text-rose-600 hover:bg-rose-50 cursor-pointer">
              Remove Link
            </button>
            <div className="flex gap-2">
              <button onClick={onClose} className="rounded-lg border border-[var(--border)] px-3 py-1.5 hover:bg-[var(--accent)] cursor-pointer">Cancel</button>
              <button onClick={() => { onSave(url.trim() || undefined); onClose(); }} className="rounded-lg bg-[var(--primary)] px-4 py-1.5 font-semibold text-white cursor-pointer">
                Apply
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

// 7. Customizable Slide Number & Footer Dialog (PowerPoint Header & Footer style)
export function SlideNumberModal({
  isOpen,
  config,
  currentSlideShowOverride,
  currentFooterText,
  onClose,
  onSave,
}: {
  isOpen: boolean;
  config?: SlideNumberConfig;
  currentSlideShowOverride?: boolean;
  currentFooterText?: string;
  onClose: () => void;
  onSave: (
    nextConfig: SlideNumberConfig,
    footerText: string | undefined,
    applyFooterToAll: boolean,
    perSlideOverride: boolean | undefined
  ) => void;
}) {
  const [enabled, setEnabled] = useState(Boolean(config?.enabled));
  const [position, setPosition] = useState<NonNullable<SlideNumberConfig['position']>>(config?.position || 'bottom-right');
  const [format, setFormat] = useState<NonNullable<SlideNumberConfig['format']>>(config?.format || 'number');
  const [customTemplate, setCustomTemplate] = useState(config?.customTemplate || '{n} / {total}');
  const [startFrom, setStartFrom] = useState(config?.startFrom ?? 1);
  const [skipTitleSlide, setSkipTitleSlide] = useState(Boolean(config?.skipTitleSlide));
  const [fontSize, setFontSize] = useState(config?.fontSize ?? 11);
  const [color, setColor] = useState(config?.color || '');
  const [footerText, setFooterText] = useState(currentFooterText || '');
  const [applyFooterToAll, setApplyFooterToAll] = useState(true);
  const [overrideMode, setOverrideMode] = useState<'inherit' | 'show' | 'hide'>(
    currentSlideShowOverride === true ? 'show' : currentSlideShowOverride === false ? 'hide' : 'inherit'
  );

  useEffect(() => {
    if (!isOpen) return;
    setEnabled(Boolean(config?.enabled));
    setPosition(config?.position || 'bottom-right');
    setFormat(config?.format || 'number');
    setCustomTemplate(config?.customTemplate || '{n} / {total}');
    setStartFrom(config?.startFrom ?? 1);
    setSkipTitleSlide(Boolean(config?.skipTitleSlide));
    setFontSize(config?.fontSize ?? 11);
    setColor(config?.color || '');
    setFooterText(currentFooterText || '');
    setOverrideMode(
      currentSlideShowOverride === true ? 'show' : currentSlideShowOverride === false ? 'hide' : 'inherit'
    );
  }, [isOpen, config, currentFooterText, currentSlideShowOverride]);

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4" onClick={onClose}>
      <div onClick={(e) => e.stopPropagation()} className="w-full max-w-md rounded-2xl border border-[var(--border)] bg-[var(--surface)] shadow-2xl overflow-hidden text-xs text-[var(--text)]">
        <div className="flex items-center justify-between border-b border-[var(--border)] px-4 py-3 font-semibold text-sm">
          <div className="flex items-center gap-2">
            <Hash className="h-4 w-4 text-[var(--primary)]" />
            <span>Slide Number &amp; Footer Options</span>
          </div>
          <button onClick={onClose} className="rounded p-1 hover:bg-[var(--accent)] cursor-pointer"><X className="h-4 w-4" /></button>
        </div>

        <div className="p-4 space-y-3.5 max-h-[75vh] overflow-y-auto">
          <label className="flex items-center justify-between rounded-lg border border-[var(--border)] bg-[var(--surface-elevated)] px-3 py-2 cursor-pointer">
            <div>
              <div className="font-semibold">Show Slide Numbers on Slides</div>
              <div className="text-[10px] text-[var(--text-muted)]">Off by default like Microsoft PowerPoint</div>
            </div>
            <input type="checkbox" checked={enabled} onChange={(e) => setEnabled(e.target.checked)} className="h-4 w-4 accent-[var(--primary)]" />
          </label>

          <label className="flex items-center gap-2 cursor-pointer">
            <input type="checkbox" checked={skipTitleSlide} onChange={(e) => setSkipTitleSlide(e.target.checked)} className="accent-[var(--primary)]" />
            <span>Don&apos;t show on title slide</span>
          </label>

          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1">
              <span className="font-medium text-[var(--text-muted)] block">Position on Slide</span>
              <Select
                value={position}
                onChange={(val) => setPosition(val as NonNullable<SlideNumberConfig['position']>)}
                size="sm"
                options={[
                  { value: 'bottom-right', label: 'Bottom Right' },
                  { value: 'bottom-center', label: 'Bottom Center' },
                  { value: 'bottom-left', label: 'Bottom Left' },
                  { value: 'top-right', label: 'Top Right' },
                  { value: 'top-left', label: 'Top Left' },
                ]}
              />
            </div>

            <div className="space-y-1">
              <span className="font-medium text-[var(--text-muted)] block">Number Format</span>
              <Select
                value={format}
                onChange={(val) => setFormat(val as NonNullable<SlideNumberConfig['format']>)}
                size="sm"
                options={[
                  { value: 'number', label: '1, 2, 3...' },
                  { value: 'number_of_total', label: '1 / 10' },
                  { value: 'slide_n', label: 'Slide 1' },
                  { value: 'slide_n_of_total', label: 'Slide 1 of 10' },
                  { value: 'custom', label: 'Custom Template' },
                ]}
              />
            </div>
          </div>

          {format === 'custom' && (
            <label className="block space-y-1">
              <span className="font-medium text-[var(--text-muted)]">Custom Template (use {'{n}'} and {'{total}'})</span>
              <input
                value={customTemplate}
                onChange={(e) => setCustomTemplate(e.target.value)}
                placeholder="Page {n} of {total}"
                className="w-full rounded-lg border border-[var(--border)] bg-[var(--background)] px-2.5 py-1.5 font-mono outline-none"
              />
            </label>
          )}

          <div className="grid grid-cols-3 gap-2.5">
            <label className="block space-y-1">
              <span className="font-medium text-[var(--text-muted)]">Start At</span>
              <input
                type="number"
                min={0}
                value={startFrom}
                onChange={(e) => setStartFrom(Math.max(0, Number(e.target.value)))}
                className="w-full rounded-lg border border-[var(--border)] bg-[var(--background)] px-2.5 py-1.5 font-mono outline-none"
              />
            </label>
            <label className="block space-y-1">
              <span className="font-medium text-[var(--text-muted)]">Font Size (px)</span>
              <input
                type="number"
                min={8}
                max={28}
                value={fontSize}
                onChange={(e) => setFontSize(Math.max(8, Math.min(28, Number(e.target.value))))}
                className="w-full rounded-lg border border-[var(--border)] bg-[var(--background)] px-2.5 py-1.5 font-mono outline-none"
              />
            </label>
            <label className="block space-y-1">
              <span className="font-medium text-[var(--text-muted)]">Custom Color</span>
              <div className="flex items-center gap-1.5">
                <input
                  type="color"
                  value={color || '#64748B'}
                  onChange={(e) => setColor(e.target.value)}
                  className="h-8 w-10 rounded border border-[var(--border)] bg-transparent cursor-pointer"
                />
                {color && (
                  <button type="button" onClick={() => setColor('')} className="text-[10px] text-[var(--text-muted)] hover:text-rose-600 cursor-pointer">
                    Auto
                  </button>
                )}
              </div>
            </label>
          </div>

          <div className="border-t border-[var(--border)] pt-3 space-y-2">
            <label className="block space-y-1">
              <span className="font-medium text-[var(--text-muted)]">Slide Footer Text (Optional)</span>
              <input
                value={footerText}
                onChange={(e) => setFooterText(e.target.value)}
                placeholder="e.g. Confidential — Docium Strategy Deck"
                className="w-full rounded-lg border border-[var(--border)] bg-[var(--background)] px-2.5 py-1.5 outline-none"
              />
            </label>
            <label className="flex items-center gap-2 cursor-pointer text-[11px]">
              <input type="checkbox" checked={applyFooterToAll} onChange={(e) => setApplyFooterToAll(e.target.checked)} className="accent-[var(--primary)]" />
              <span>Apply footer text to all slides</span>
            </label>
          </div>

          <div className="space-y-1">
            <span className="font-medium text-[var(--text-muted)] block">Current Slide Override</span>
            <Select
              value={overrideMode}
              onChange={(val) => setOverrideMode(val as 'inherit' | 'show' | 'hide')}
              size="sm"
              options={[
                { value: 'inherit', label: 'Use Deck Setting (Recommended)' },
                { value: 'show', label: 'Always Show on This Slide' },
                { value: 'hide', label: 'Hide on This Slide Only' },
              ]}
            />
          </div>

          <div className="flex justify-end gap-2 pt-2 border-t border-[var(--border)]">
            <button onClick={onClose} className="rounded-lg border border-[var(--border)] px-3 py-1.5 hover:bg-[var(--accent)] cursor-pointer">Cancel</button>
            <button
              onClick={() => {
                onSave(
                  {
                    enabled,
                    position,
                    format,
                    customTemplate: customTemplate.trim() || undefined,
                    startFrom,
                    skipTitleSlide,
                    fontSize,
                    color: color || undefined,
                  },
                  footerText.trim() || undefined,
                  applyFooterToAll,
                  overrideMode === 'show' ? true : overrideMode === 'hide' ? false : undefined
                );
                onClose();
              }}
              className="rounded-lg bg-[var(--primary)] px-4 py-1.5 font-semibold text-white hover:opacity-90 cursor-pointer"
            >
              Apply Settings
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

