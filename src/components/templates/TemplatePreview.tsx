'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import type { RichTemplateDefinition } from '@/lib/templatesCatalog';
import type { PresentationItem } from '@/lib/types';
import { SlideThumbnailPreview } from '@/components/slides/SlideCanvasStage';
import { RenderSlideStage } from '@/components/slides/PresenterOverlay';
import { evaluateWorkbook } from '@/lib/sheets/formulaEngine';
import { formatCellValue, extractNumericValue } from '@/lib/sheets/numberFormat';
import { colIndexToLetter, formatCoord, parseRange } from '@/lib/sheets/cellUtils';
import type { SheetChart } from '@/lib/types';

const PREVIEW_CHART_PALETTES: Record<string, string[]> = {
  forest: ['#245C45', '#398568', '#54B68E', '#84CC16', '#0D9488'],
  corporate: ['#312E81', '#2563EB', '#3B82F6', '#60A5FA', '#6366F1'],
  vibrant: ['#D97706', '#7C3AED', '#059669', '#E11D48', '#2563EB'],
};

interface ResolvedPreviewChart {
  chart: SheetChart;
  labels: string[];
  values: number[];
  secondaryValues?: number[];
  colors: string[];
}

function MiniSheetChartSvg({ item, compact }: { item: ResolvedPreviewChart; compact?: boolean }) {
  const { chart, labels, values, secondaryValues, colors } = item;
  const maxVal = Math.max(1, ...values, ...(secondaryValues || []));

  if (chart.type === 'pie' || chart.type === 'doughnut') {
    const total = Math.max(1, values.reduce((a, b) => a + Math.max(0, b), 0));
    let accAngle = -90;
    const cx = 44;
    const cy = 44;
    const r = 34;
    const innerR = chart.type === 'doughnut' ? 20 : 0;

    return (
      <div className="flex flex-col h-full justify-between rounded-lg border border-[var(--border)] bg-[var(--surface)] p-2 shadow-xs">
        <div className="text-[8.5px] font-semibold text-[var(--text)] truncate">{chart.title}</div>
        <div className="flex items-center justify-center gap-2.5 flex-1 min-h-0 py-1">
          <svg viewBox="0 0 88 88" className={compact ? 'w-16 h-16 shrink-0' : 'w-24 h-24 shrink-0'}>
            {values.slice(0, 5).map((val, idx) => {
              const frac = Math.max(0, val) / total;
              const sweep = Math.max(2, frac * 360);
              const startRad = (accAngle * Math.PI) / 180;
              const endRad = ((accAngle + sweep) * Math.PI) / 180;
              accAngle += sweep;
              const x1 = cx + r * Math.cos(startRad);
              const y1 = cy + r * Math.sin(startRad);
              const x2 = cx + r * Math.cos(endRad);
              const y2 = cy + r * Math.sin(endRad);
              const largeArc = sweep > 180 ? 1 : 0;
              let d = `M ${cx} ${cy} L ${x1} ${y1} A ${r} ${r} 0 ${largeArc} 1 ${x2} ${y2} Z`;
              if (innerR > 0) {
                const ix1 = cx + innerR * Math.cos(endRad);
                const iy1 = cy + innerR * Math.sin(endRad);
                const ix2 = cx + innerR * Math.cos(startRad);
                const iy2 = cy + innerR * Math.sin(startRad);
                d = `M ${x1} ${y1} A ${r} ${r} 0 ${largeArc} 1 ${x2} ${y2} L ${ix1} ${iy1} A ${innerR} ${innerR} 0 ${largeArc} 0 ${ix2} ${iy2} Z`;
              }
              return <path key={idx} d={d} fill={colors[idx % colors.length]} stroke="var(--surface)" strokeWidth="1" />;
            })}
          </svg>
          <div className="space-y-1 min-w-0 flex-1">
            {labels.slice(0, 4).map((lbl, idx) => (
              <div key={idx} className="flex items-center gap-1 text-[7.5px] text-[var(--text-muted)]">
                <span className="w-1.5 h-1.5 rounded-full shrink-0" style={{ backgroundColor: colors[idx % colors.length] }} />
                <span className="truncate">{lbl}</span>
              </div>
            ))}
          </div>
        </div>
      </div>
    );
  }

  if (chart.type === 'line' || chart.type === 'area') {
    const pts = values.slice(0, 6);
    const w = 140;
    const h = 64;
    const stepX = pts.length > 1 ? w / (pts.length - 1) : w;
    const coords = pts.map((v, i) => ({
      x: i * stepX,
      y: h - 8 - (Math.max(0, v) / maxVal) * (h - 16),
    }));
    const polyPts = coords.map((p) => `${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(' ');
    const areaPath = coords.length
      ? `M 0 ${h} L ${coords.map((p) => `${p.x.toFixed(1)} ${p.y.toFixed(1)}`).join(' L ')} L ${coords[coords.length - 1].x.toFixed(1)} ${h} Z`
      : '';
    return (
      <div className="flex flex-col h-full justify-between rounded-lg border border-[var(--border)] bg-[var(--surface)] p-2 shadow-xs">
        <div className="text-[8.5px] font-semibold text-[var(--text)] truncate">{chart.title}</div>
        <svg viewBox={`0 0 ${w} ${h}`} className="w-full flex-1 min-h-0 overflow-visible py-1">
          {[0.25, 0.55, 0.85].map((f, idx) => (
            <line key={idx} x1="0" y1={h * f} x2={w} y2={h * f} stroke="var(--border)" strokeWidth="0.6" strokeDasharray="2 2" />
          ))}
          {chart.type === 'area' && areaPath && (
            <path d={areaPath} fill={colors[0]} fillOpacity="0.18" />
          )}
          {coords.length > 1 && (
            <polyline fill="none" stroke={colors[0]} strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" points={polyPts} />
          )}
          {coords.map((p, idx) => (
            <circle key={idx} cx={p.x} cy={p.y} r="2.6" fill={colors[0]} stroke="var(--surface)" strokeWidth="1" />
          ))}
        </svg>
        <div className="flex justify-between gap-1 text-[7px] text-[var(--text-muted)]">
          {labels.slice(0, 4).map((lbl, idx) => (
            <span key={idx} className="truncate">{lbl}</span>
          ))}
        </div>
      </div>
    );
  }

  // Column or horizontal Bar chart
  const barCount = Math.min(5, values.length);
  return (
    <div className="flex flex-col h-full justify-between rounded-lg border border-[var(--border)] bg-[var(--surface)] p-2 shadow-xs">
      <div className="text-[8.5px] font-semibold text-[var(--text)] truncate">{chart.title}</div>
      {chart.type === 'bar' ? (
        <div className="flex flex-col justify-center gap-1.5 flex-1 min-h-0 py-1">
          {values.slice(0, barCount).map((val, idx) => {
            const pct = Math.max(8, Math.round((Math.max(0, val) / maxVal) * 100));
            const pct2 = secondaryValues?.[idx]
              ? Math.max(8, Math.round((Math.max(0, secondaryValues[idx]) / maxVal) * 100))
              : null;
            return (
              <div key={idx} className="space-y-0.5">
                <div className="text-[7px] text-[var(--text-muted)] truncate">{labels[idx]}</div>
                <div className="flex flex-col gap-0.5">
                  <div className="h-1.5 rounded-full" style={{ width: `${pct}%`, backgroundColor: colors[0] }} />
                  {pct2 !== null && (
                    <div className="h-1.5 rounded-full opacity-75" style={{ width: `${pct2}%`, backgroundColor: colors[1] }} />
                  )}
                </div>
              </div>
            );
          })}
        </div>
      ) : (
        <div className="flex items-end justify-between gap-1.5 flex-1 min-h-0 pt-2 pb-0.5 px-1">
          {values.slice(0, barCount).map((val, idx) => {
            const hPct = Math.max(12, Math.round((Math.max(0, val) / maxVal) * 100));
            const hPct2 = secondaryValues?.[idx]
              ? Math.max(12, Math.round((Math.max(0, secondaryValues[idx]) / maxVal) * 100))
              : null;
            return (
              <div key={idx} className="flex-1 h-full flex flex-col items-center justify-end gap-0.5 min-w-0">
                <div className="w-full flex-1 flex items-end justify-center gap-0.5">
                  <div
                    className="w-full max-w-[12px] rounded-t"
                    style={{ height: `${hPct}%`, backgroundColor: colors[idx % colors.length] }}
                  />
                  {hPct2 !== null && (
                    <div
                      className="w-full max-w-[12px] rounded-t opacity-70"
                      style={{ height: `${hPct2}%`, backgroundColor: colors[(idx + 1) % colors.length] }}
                    />
                  )}
                </div>
                <span className="text-[7px] text-[var(--text-muted)] truncate w-full text-center">
                  {(labels[idx] || '').slice(0, 6)}
                </span>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

/**
 * Smooth requestAnimationFrame vertical auto-scroll loop that scrolls from top
 * to bottom, pauses briefly, resets to top, and repeats while active.
 */
function useAutoScrollLoop(
  scrollRef: React.RefObject<HTMLDivElement | null>,
  active: boolean,
  speedPxPerSec = 38
) {
  useEffect(() => {
    const el = scrollRef.current;
    if (!el) return;
    if (!active) {
      el.scrollTop = 0;
      return;
    }

    let rafId = 0;
    let lastTs = 0;
    let phase: 'pause_top' | 'scrolling' | 'pause_bottom' = 'pause_top';
    let pauseMs = 300;
    let exactTop = el.scrollTop || 0;

    const step = (ts: number) => {
      const node = scrollRef.current;
      if (!node) return;
      if (!lastTs) {
        lastTs = ts;
        rafId = requestAnimationFrame(step);
        return;
      }
      const dt = Math.min(64, ts - lastTs);
      lastTs = ts;
      const maxScroll = Math.max(0, node.scrollHeight - node.clientHeight);

      if (maxScroll <= 2) {
        rafId = requestAnimationFrame(step);
        return;
      }

      if (phase === 'pause_top') {
        pauseMs -= dt;
        if (pauseMs <= 0) phase = 'scrolling';
      } else if (phase === 'scrolling') {
        exactTop += (speedPxPerSec * dt) / 1000;
        if (exactTop >= maxScroll) {
          exactTop = maxScroll;
          node.scrollTop = maxScroll;
          phase = 'pause_bottom';
          pauseMs = 750;
        } else {
          node.scrollTop = exactTop;
        }
      } else if (phase === 'pause_bottom') {
        pauseMs -= dt;
        if (pauseMs <= 0) {
          exactTop = 0;
          node.scrollTop = 0;
          phase = 'pause_top';
          pauseMs = 450;
        }
      }

      rafId = requestAnimationFrame(step);
    };

    rafId = requestAnimationFrame(step);
    return () => {
      if (rafId) cancelAnimationFrame(rafId);
    };
  }, [scrollRef, active, speedPxPerSec]);
}

export const TemplatePreview = React.memo(function TemplatePreview({
  template,
  expanded = false,
  hovered = false,
}: {
  template: RichTemplateDefinition;
  expanded?: boolean;
  hovered?: boolean;
}) {
  const containerRef = useRef<HTMLDivElement>(null);
  const docScrollRef = useRef<HTMLDivElement>(null);
  const sheetScrollRef = useRef<HTMLDivElement>(null);
  const [selfHovered, setSelfHovered] = useState(false);
  const [containerWidth, setContainerWidth] = useState(expanded ? 680 : 320);

  const [activeSlideIdx, setActiveSlideIdx] = useState(0);
  const [prevSlideIdx, setPrevSlideIdx] = useState<number | null>(null);
  const [morphTick, setMorphTick] = useState(0);
  const [animRevealed, setAnimRevealed] = useState(999);

  const [activeSheetIdx, setActiveSheetIdx] = useState(0);
  const isHovered = Boolean(hovered || selfHovered);

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const update = () => {
      if (el.clientWidth > 20) setContainerWidth(el.clientWidth);
    };
    update();
    if (typeof ResizeObserver !== 'undefined') {
      const ro = new ResizeObserver(update);
      ro.observe(el);
      return () => ro.disconnect();
    }
  }, []);

  const slideData = useMemo(() => {
    if (template.type !== 'slide' || !template.buildSlideDeck) return null;
    const deck = template.buildSlideDeck();
    const mockDoc: PresentationItem = {
      id: `preview-${template.id}`,
      title: template.title,
      type: 'slide',
      createdAt: '',
      updatedAt: '',
      starred: false,
      trashed: false,
      owner: { name: 'Docium', email: '', avatar: '' },
      tags: [],
      size: '0 KB',
      theme: deck.theme,
      aspectRatio: deck.aspectRatio,
      slides: deck.slides,
    };
    return { doc: mockDoc, slides: deck.slides };
  }, [template]);

  // Reset slide preview when template changes or hover ends on card
  useEffect(() => {
    if (expanded) return;
    if (!isHovered) {
      setActiveSlideIdx(0);
      setPrevSlideIdx(null);
      setAnimRevealed(999);
    }
  }, [isHovered, expanded, template.id]);

  // Live animated slide cycling + progressive element animation reveal when hovered on card
  useEffect(() => {
    if (!slideData || slideData.slides.length === 0) return;
    if (!isHovered || expanded) return;

    const totalSlides = slideData.slides.length;
    let currentIdx = 0;
    let animCount = 1;
    let timer: ReturnType<typeof setTimeout> | null = null;
    let cancelled = false;

    const getSlideAnimTotal = (idx: number) => {
      const sl = slideData.slides[idx];
      if (!sl) return 0;
      let count = 0;
      for (const el of sl.elements) {
        if (el.hidden) continue;
        count += el.animations?.length ? el.animations.length : el.animation ? 1 : 0;
      }
      return count;
    };

    setActiveSlideIdx(0);
    setPrevSlideIdx(null);
    setMorphTick((t) => t + 1);
    setAnimRevealed(1);

    const scheduleStep = () => {
      if (cancelled) return;
      const totalAnims = getSlideAnimTotal(currentIdx);
      if (animCount < totalAnims) {
        timer = setTimeout(() => {
          if (cancelled) return;
          animCount += 1;
          setAnimRevealed(animCount);
          scheduleStep();
        }, 210);
      } else {
        // Hold briefly so user reads the completed slide, then advance with transition/Morph
        timer = setTimeout(() => {
          if (cancelled) return;
          const prev = currentIdx;
          currentIdx = (currentIdx + 1) % totalSlides;
          animCount = 1;
          setPrevSlideIdx(prev);
          setActiveSlideIdx(currentIdx);
          setAnimRevealed(1);
          setMorphTick((t) => t + 1);
          scheduleStep();
        }, 1250);
      }
    };

    scheduleStep();
    return () => {
      cancelled = true;
      if (timer) clearTimeout(timer);
    };
  }, [slideData, isHovered, expanded]);

  // Auto-scroll loop for hovered documents & spreadsheets
  useAutoScrollLoop(docScrollRef, !expanded && isHovered && template.type === 'doc', 38);
  useAutoScrollLoop(sheetScrollRef, !expanded && isHovered && template.type === 'sheet', 34);

  const sheetData = useMemo(() => {
    if (template.type !== 'sheet' || !template.buildSheetData) return null;
    const built = template.buildSheetData();
    const safeIdx = Math.min(activeSheetIdx, Math.max(0, built.sheets.length - 1));
    const sheet = built.sheets[safeIdx] || built.sheets[0];
    if (!sheet) return null;

    const evaluated = evaluateWorkbook({ sheets: built.sheets, activeSheetId: sheet.id });

    // Determine populated row span so hover scroll traverses every data row
    let highestPopulatedRow = 12;
    for (const coord of Object.keys(sheet.cells)) {
      const m = coord.match(/^[A-Z]+(\d+)$/i);
      if (m) {
        const rn = parseInt(m[1], 10);
        if (rn > highestPopulatedRow) highestPopulatedRow = rn;
      }
    }

    const maxRows = Math.min(32, Math.max(expanded ? 22 : 16, highestPopulatedRow));
    const maxCols = expanded ? 7 : 5;
    const rows: Array<
      Array<{
        value: string;
        bold?: boolean;
        italic?: boolean;
        bg?: string;
        color?: string;
        align?: 'left' | 'center' | 'right' | 'justify';
      }>
    > = [];
    for (let r = 0; r < maxRows; r++) {
      const row: Array<{
        value: string;
        bold?: boolean;
        italic?: boolean;
        bg?: string;
        color?: string;
        align?: 'left' | 'center' | 'right' | 'justify';
      }> = [];
      for (let c = 0; c < maxCols; c++) {
        const coord = formatCoord(c, r + 1);
        const cell = sheet.cells[coord] || sheet.cells[`${r}:${c}`];
        const evalKey = `${sheet.id}::${coord}`;
        const rawEval = evaluated.get(evalKey);
        const raw =
          rawEval !== undefined
            ? rawEval
            : cell?.computed !== undefined
            ? String(cell.computed)
            : cell?.value !== undefined && cell?.value !== null
            ? String(cell.value)
            : '';
        const formatted = cell ? formatCellValue(raw, cell) : raw;
        row.push({
          value: formatted.startsWith('=') ? '∑' : formatted,
          bold: cell?.bold,
          italic: cell?.italic,
          bg: cell?.bg,
          color: cell?.color,
          align: cell?.align,
        });
      }
      rows.push(row);
    }
    const resolvedCharts: ResolvedPreviewChart[] = (sheet.charts || []).slice(0, 2).map((ch) => {
      const range = parseRange(ch.dataRange || 'A1:D6');
      const labels: string[] = [];
      const values: number[] = [];
      const secondaryValues: number[] = [];
      if (range) {
        const numCols = range.end.col - range.start.col + 1;
        const startR = range.start.row + (range.end.row > range.start.row ? 1 : 0);
        for (let r = startR; r <= range.end.row; r++) {
          const lblCoord = formatCoord(range.start.col, r);
          const lblVal = evaluated.get(`${sheet.id}::${lblCoord}`) ?? sheet.cells[lblCoord]?.value ?? `R${r}`;
          labels.push(String(lblVal));
          const v1Coord = formatCoord(Math.min(range.end.col, range.start.col + 1), r);
          const v1 = extractNumericValue(evaluated.get(`${sheet.id}::${v1Coord}`) ?? sheet.cells[v1Coord]?.value ?? '') ?? 0;
          values.push(v1);
          if (numCols >= 3) {
            const v2Coord = formatCoord(range.start.col + 2, r);
            const v2 = extractNumericValue(evaluated.get(`${sheet.id}::${v2Coord}`) ?? sheet.cells[v2Coord]?.value ?? '') ?? 0;
            secondaryValues.push(v2);
          }
        }
      }
      return {
        chart: ch,
        labels,
        values,
        secondaryValues: secondaryValues.length > 0 ? secondaryValues : undefined,
        colors: PREVIEW_CHART_PALETTES[ch.palette || 'forest'] || PREVIEW_CHART_PALETTES.forest,
      };
    });

    const firstNonEmpty =
      sheet.cells['B3']?.value ||
      sheet.cells['F3']?.value ||
      sheet.cells['D2']?.value ||
      sheet.cells['A1']?.value ||
      '';
    return {
      sheetName: sheet.name,
      activeIdx: safeIdx,
      allSheets: built.sheets.map((s) => s.name),
      rows,
      colCount: maxCols,
      firstFormula: String(firstNonEmpty),
      charts: resolvedCharts,
    };
  }, [template, expanded, activeSheetIdx]);

  // 1. Presentation Preview (Static Thumbnail at rest -> Live Animated Presenter on hover / modal)
  if (template.type === 'slide' && slideData && slideData.slides.length > 0) {
    const safeIdx = Math.min(activeSlideIdx, slideData.slides.length - 1);
    const activeSlide = slideData.slides[safeIdx];
    const prevSlide =
      prevSlideIdx !== null && prevSlideIdx >= 0 && prevSlideIdx < slideData.slides.length
        ? slideData.slides[prevSlideIdx]
        : null;
    const playLiveStage = isHovered || expanded;

    return (
      <div
        onMouseEnter={() => setSelfHovered(true)}
        onMouseLeave={() => setSelfHovered(false)}
        className="w-full h-full flex flex-col bg-slate-950/95 overflow-hidden select-none relative"
      >
        <div className="flex-1 flex items-center justify-center overflow-hidden p-1.5 relative">
          <div className="w-full">
            {playLiveStage ? (
              <RenderSlideStage
                doc={slideData.doc}
                slide={activeSlide}
                prevSlide={prevSlide}
                morphTick={morphTick}
                revealedAnimCount={expanded ? 999 : animRevealed}
              />
            ) : (
              <SlideThumbnailPreview
                doc={slideData.doc}
                slide={activeSlide}
                slideIndex={safeIdx}
              />
            )}
          </div>
          {!expanded && isHovered && (
            <div className="pointer-events-none absolute top-2 left-2 z-20 flex items-center gap-1.5 rounded-full bg-black/70 px-2 py-0.5 text-[9.5px] font-medium text-white backdrop-blur-xs border border-white/15">
              <span className="h-1.5 w-1.5 rounded-full bg-emerald-400 animate-pulse" />
              <span>
                Slide {safeIdx + 1}/{slideData.slides.length}
              </span>
            </div>
          )}
        </div>
        {expanded && slideData.slides.length > 1 && (
          <div className="flex items-center gap-2 px-3 py-2 bg-[var(--surface)] border-t border-[var(--border)] overflow-x-auto">
            {slideData.slides.map((sl, idx) => (
              <button
                key={sl.id}
                type="button"
                onClick={() => {
                  setPrevSlideIdx(safeIdx);
                  setActiveSlideIdx(idx);
                  setAnimRevealed(999);
                  setMorphTick((t) => t + 1);
                }}
                className={`w-24 shrink-0 rounded-md overflow-hidden border-2 transition-all cursor-pointer ${
                  idx === safeIdx
                    ? 'border-[var(--primary)] shadow-sm'
                    : 'border-[var(--border)] opacity-70 hover:opacity-100'
                }`}
                title={`Slide ${idx + 1}: ${sl.title || 'Untitled'}`}
              >
                <SlideThumbnailPreview doc={slideData.doc} slide={sl} slideIndex={idx} />
              </button>
            ))}
          </div>
        )}
      </div>
    );
  }

  // 2. Spreadsheet Workspace Preview (Formula bar + Sticky Columns + Auto-Scrolling Grid + Sheet Tabs)
  if (template.type === 'sheet' && sheetData) {
    return (
      <div
        onMouseEnter={() => setSelfHovered(true)}
        onMouseLeave={() => setSelfHovered(false)}
        className="w-full h-full bg-[var(--background)] flex flex-col overflow-hidden select-none text-[var(--text)] relative"
      >
        {/* Mini Formula Bar */}
        <div className="flex items-center gap-2 px-2.5 py-1 border-b border-[var(--border)] bg-[var(--surface)] text-[9px] shrink-0">
          <span className="px-1.5 py-0.5 rounded bg-[var(--surface-2)] border border-[var(--border)] font-mono text-[var(--text-muted)]">
            fx
          </span>
          <span className="truncate text-[var(--text-muted)] font-mono">{sheetData.firstFormula}</span>
        </div>

        {/* Grid + Visual Chart Dashboard */}
        <div className="flex-1 flex min-h-0 overflow-hidden bg-[var(--surface)]">
          <div className={`${sheetData.charts.length > 0 ? (expanded ? 'w-[56%]' : 'w-[54%]') : 'w-full'} flex flex-col min-w-0 overflow-hidden`}>
            {/* Column Headers */}
            <div
              className="grid border-b border-[var(--border)] bg-[var(--surface-2)] text-[8px] font-semibold text-[var(--text-muted)] shrink-0"
              style={{ gridTemplateColumns: `22px repeat(${sheetData.colCount}, minmax(0, 1fr))` }}
            >
              <div className="py-0.5 text-center border-r border-[var(--border)]" />
              {Array.from({ length: sheetData.colCount }, (_, i) => colIndexToLetter(i)).map((col) => (
                <div key={col} className="py-0.5 text-center border-r border-[var(--border)] last:border-r-0">
                  {col}
                </div>
              ))}
            </div>

            {/* Scrollable Sheet Cells */}
            <div
              ref={sheetScrollRef}
              className={`flex-1 divide-y divide-[var(--sheet-gridline)] bg-[var(--surface)] ${
                expanded ? 'overflow-y-auto' : 'overflow-hidden'
              }`}
            >
              {sheetData.rows.map((row, rIdx) => (
                <div
                  key={rIdx}
                  className="grid text-[8.5px] leading-tight"
                  style={{ gridTemplateColumns: `22px repeat(${sheetData.colCount}, minmax(0, 1fr))` }}
                >
                  <div className="py-1 text-center bg-[var(--surface-2)] text-[var(--text-muted)] border-r border-[var(--border)] font-mono">
                    {rIdx + 1}
                  </div>
                  {row.map((cell, cIdx) => (
                    <div
                      key={cIdx}
                      style={{
                        backgroundColor: cell.bg || undefined,
                        color: cell.color || undefined,
                        textAlign: cell.align || 'left',
                      }}
                      className={`px-1.5 py-1 truncate border-r border-[var(--sheet-gridline)] last:border-r-0 ${
                        cell.bold ? 'font-semibold' : ''
                      } ${cell.italic ? 'italic' : ''}`}
                    >
                      {cell.value}
                    </div>
                  ))}
                </div>
              ))}
            </div>
          </div>

          {sheetData.charts.length > 0 && (
            <div className={`${expanded ? 'w-[44%] p-2.5 gap-2.5' : 'w-[46%] p-1.5 gap-1.5'} border-l border-[var(--border)] bg-[var(--background)]/75 flex flex-col min-w-0 overflow-hidden`}>
              {(expanded ? sheetData.charts : sheetData.charts.slice(0, 1)).map((chItem) => (
                <div key={chItem.chart.id} className="flex-1 min-h-0">
                  <MiniSheetChartSvg item={chItem} compact={!expanded} />
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Bottom Sheet Tabs */}
        <div className="flex items-center gap-1 px-2 py-1 border-t border-[var(--border)] bg-[var(--surface-2)] text-[8px] shrink-0">
          {sheetData.allSheets.slice(0, 4).map((name, i) => (
            <button
              key={name}
              type="button"
              onClick={expanded ? () => setActiveSheetIdx(i) : undefined}
              className={`px-2 py-0.5 rounded-t border ${expanded ? 'cursor-pointer' : 'pointer-events-none'} ${
                i === sheetData.activeIdx
                  ? 'bg-[var(--surface)] border-[var(--border)] font-semibold text-[var(--primary)]'
                  : 'border-transparent text-[var(--text-muted)] hover:text-[var(--text)]'
              }`}
            >
              {name}
            </button>
          ))}
        </div>
      </div>
    );
  }

  // 3. Document Workspace Preview (Scaled A4 Page + Auto-Scroll Loop on Card Hover)
  const a4Width = 794;
  const targetWidth = Math.max(200, containerWidth - (expanded ? 40 : 24));
  const scale = Math.min(1, targetWidth / a4Width);
  const docCols = template.docLayout?.columns || 1;
  const docPageBg = template.docLayout?.pageColor || '#FFFFFF';
  const docFont = template.docLayout?.fontFamily || undefined;
  const docBorder = template.docLayout?.pageBorder;
  const docBorderColor = template.docLayout?.pageBorderColor || '#CBD5E1';

  return (
    <div
      ref={containerRef}
      onMouseEnter={() => setSelfHovered(true)}
      onMouseLeave={() => setSelfHovered(false)}
      className="w-full h-full bg-[#EBEDE8] dark:bg-[#121614] p-3 flex justify-center overflow-hidden select-none relative"
    >
      <div
        ref={docScrollRef}
        style={{
          width: a4Width * scale,
          height: expanded ? undefined : '100%',
          backgroundColor: docPageBg,
          borderColor: docBorder && docBorder !== 'none' ? docBorderColor : undefined,
          borderWidth: docBorder === 'double' ? 3 : docBorder && docBorder !== 'none' ? 1.5 : undefined,
          borderStyle: docBorder === 'double' ? 'double' : 'solid',
        }}
        className={`relative shadow-md rounded-xs text-[#151A17] border border-black/10 ${
          expanded ? 'overflow-y-auto max-h-full' : 'overflow-hidden'
        }`}
      >
        <div style={{ width: a4Width * scale, zoom: scale }}>
          <div
            style={{
              width: a4Width,
              minHeight: 1123,
              padding: docCols > 1 ? '44px 48px' : '48px 56px',
              columnCount: docCols > 1 ? docCols : undefined,
              columnGap: docCols > 1 ? '28px' : undefined,
              columnRule: docCols > 1 ? '1px solid rgba(148,163,184,0.35)' : undefined,
              fontFamily: docFont,
            }}
            className="ProseMirror pointer-events-none text-[14px] leading-relaxed [&_h1]:text-2xl [&_h1]:font-bold [&_h1]:mb-3 [&_h1]:text-[#151A17] [&_h2]:text-lg [&_h2]:font-semibold [&_h2]:mt-4 [&_h2]:mb-2 [&_h2]:text-[#245C45] [&_h3]:text-base [&_h3]:font-semibold [&_h3]:mt-3 [&_p]:mb-2.5 [&_ul]:list-disc [&_ul]:pl-5 [&_ul]:mb-2.5 [&_ol]:list-decimal [&_ol]:pl-5 [&_table]:w-full [&_table]:border-collapse [&_table]:my-3 [&_th]:border [&_th]:border-[#D2DAD1] [&_th]:bg-[#EAF2ED] [&_th]:px-2.5 [&_th]:py-1.5 [&_th]:text-left [&_th]:text-xs [&_td]:border [&_td]:border-[#E1E5DF] [&_td]:px-2.5 [&_td]:py-1.5 [&_td]:text-xs [&_blockquote]:border-l-4 [&_blockquote]:border-[#245C45] [&_blockquote]:pl-3 [&_blockquote]:italic [&_blockquote]:my-3 [&_img]:max-w-full [&_img]:h-auto [&_img]:rounded-md [&_img]:my-2"
            dangerouslySetInnerHTML={{ __html: template.content || '<p></p>' }}
          />
        </div>
      </div>
    </div>
  );
});
