'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import type { RichTemplateDefinition } from '@/lib/templatesCatalog';
import type { PresentationItem } from '@/lib/types';
import { SlideThumbnailPreview } from '@/components/slides/SlideCanvasStage';

export const TemplatePreview = React.memo(function TemplatePreview({
  template,
  expanded = false,
}: {
  template: RichTemplateDefinition;
  expanded?: boolean;
}) {
  const containerRef = useRef<HTMLDivElement>(null);
  const [containerWidth, setContainerWidth] = useState(expanded ? 680 : 320);
  const [activeSlideIdx, setActiveSlideIdx] = useState(0);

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

  const sheetData = useMemo(() => {
    if (template.type !== 'sheet' || !template.buildSheetData) return null;
    const built = template.buildSheetData();
    const sheet = built.sheets[0];
    if (!sheet) return null;

    const maxRows = expanded ? 14 : 8;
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
        const cell = sheet.cells[`${r}:${c}`];
        const raw =
          cell?.computed !== undefined
            ? String(cell.computed)
            : cell?.value !== undefined && cell?.value !== null
            ? String(cell.value)
            : '';
        row.push({
          value: raw.startsWith('=') ? '∑' : raw,
          bold: cell?.bold,
          italic: cell?.italic,
          bg: cell?.bg,
          color: cell?.color,
          align: cell?.align,
        });
      }
      rows.push(row);
    }
    return {
      sheetName: sheet.name,
      allSheets: built.sheets.map((s) => s.name),
      rows,
      colCount: maxCols,
      firstFormula: sheet.cells['0:0']?.value || '',
    };
  }, [template, expanded]);

  // 1. Presentation Preview (Actual Slide Canvas + Multi-Slide Switcher in Modal)
  if (template.type === 'slide' && slideData && slideData.slides.length > 0) {
    const safeIdx = Math.min(activeSlideIdx, slideData.slides.length - 1);
    return (
      <div className="w-full h-full flex flex-col bg-slate-950/95 overflow-hidden select-none">
        <div className="flex-1 flex items-center justify-center overflow-hidden p-1.5">
          <div className="w-full">
            <SlideThumbnailPreview
              doc={slideData.doc}
              slide={slideData.slides[safeIdx]}
              slideIndex={safeIdx}
            />
          </div>
        </div>
        {expanded && slideData.slides.length > 1 && (
          <div className="flex items-center gap-2 px-3 py-2 bg-[var(--surface)] border-t border-[var(--border)] overflow-x-auto">
            {slideData.slides.map((sl, idx) => (
              <button
                key={sl.id}
                type="button"
                onClick={() => setActiveSlideIdx(idx)}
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

  // 2. Spreadsheet Workspace Preview (Formula bar + Grid + Sheet Tabs)
  if (template.type === 'sheet' && sheetData) {
    const colLetters = ['A', 'B', 'C', 'D', 'E', 'F', 'G'];
    return (
      <div className="w-full h-full bg-[var(--background)] flex flex-col overflow-hidden select-none text-[var(--text)]">
        {/* Mini Formula Bar */}
        <div className="flex items-center gap-2 px-2.5 py-1 border-b border-[var(--border)] bg-[var(--surface)] text-[9px]">
          <span className="px-1.5 py-0.5 rounded bg-[var(--surface-2)] border border-[var(--border)] font-mono text-[var(--text-muted)]">
            A1
          </span>
          <span className="font-serif italic text-[var(--primary)] font-semibold">fx</span>
          <span className="truncate text-[var(--text-muted)]">{sheetData.firstFormula}</span>
        </div>

        {/* Column Headers */}
        <div
          className="grid border-b border-[var(--border)] bg-[var(--surface-2)] text-[8px] font-semibold text-[var(--text-muted)] shrink-0"
          style={{ gridTemplateColumns: `22px repeat(${sheetData.colCount}, minmax(0, 1fr))` }}
        >
          <div className="py-0.5 text-center border-r border-[var(--border)]" />
          {colLetters.slice(0, sheetData.colCount).map((col) => (
            <div key={col} className="py-0.5 text-center border-r border-[var(--border)] last:border-r-0">
              {col}
            </div>
          ))}
        </div>

        {/* Sheet Cells */}
        <div className="flex-1 divide-y divide-[var(--sheet-gridline)] overflow-hidden bg-[var(--surface)]">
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
            <span
              key={name}
              className={`px-2 py-0.5 rounded-t border ${
                i === 0
                  ? 'bg-[var(--surface)] border-[var(--border)] font-semibold text-[var(--primary)]'
                  : 'border-transparent text-[var(--text-muted)]'
              }`}
            >
              {name}
            </span>
          ))}
        </div>
      </div>
    );
  }

  // 3. Document Workspace Preview (Actual Scaled A4 Page with Rendered HTML)
  const a4Width = 794;
  const targetWidth = Math.max(200, containerWidth - (expanded ? 40 : 24));
  const scale = Math.min(1, targetWidth / a4Width);

  return (
    <div
      ref={containerRef}
      className="w-full h-full bg-[#EBEDE8] dark:bg-[#121614] p-3 flex justify-center overflow-hidden select-none"
    >
      <div
        style={{
          width: a4Width * scale,
          height: expanded ? undefined : '100%',
        }}
        className="relative overflow-hidden shadow-md rounded-xs bg-white text-[#151A17] border border-black/10"
      >
        <div
          style={{
            width: a4Width,
            transform: `scale(${scale})`,
            transformOrigin: 'top left',
            padding: '48px 56px',
          }}
          className="ProseMirror pointer-events-none text-[14px] leading-relaxed [&_h1]:text-2xl [&_h1]:font-bold [&_h1]:mb-3 [&_h1]:text-[#151A17] [&_h2]:text-lg [&_h2]:font-semibold [&_h2]:mt-4 [&_h2]:mb-2 [&_h2]:text-[#245C45] [&_h3]:text-base [&_h3]:font-semibold [&_h3]:mt-3 [&_p]:mb-2.5 [&_ul]:list-disc [&_ul]:pl-5 [&_ul]:mb-2.5 [&_ol]:list-decimal [&_ol]:pl-5 [&_table]:w-full [&_table]:border-collapse [&_table]:my-3 [&_th]:border [&_th]:border-[#D2DAD1] [&_th]:bg-[#EAF2ED] [&_th]:px-2.5 [&_th]:py-1.5 [&_th]:text-left [&_th]:text-xs [&_td]:border [&_td]:border-[#E1E5DF] [&_td]:px-2.5 [&_td]:py-1.5 [&_td]:text-xs"
          dangerouslySetInnerHTML={{ __html: template.content || '<p></p>' }}
        />
      </div>
    </div>
  );
});
