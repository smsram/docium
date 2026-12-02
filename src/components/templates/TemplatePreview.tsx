'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import type { RichTemplateDefinition } from '@/lib/templatesCatalog';
import type { PresentationItem } from '@/lib/types';
import { SlideThumbnailPreview } from '@/components/slides/SlideCanvasStage';
import { RenderSlideStage } from '@/components/slides/PresenterOverlay';
import { evaluateWorkbook } from '@/lib/sheets/formulaEngine';
import { formatCellValue } from '@/lib/sheets/numberFormat';
import { colIndexToLetter, formatCoord } from '@/lib/sheets/cellUtils';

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
