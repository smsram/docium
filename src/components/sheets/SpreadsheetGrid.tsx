'use client';

import React, { useState, useMemo, useRef, useEffect } from 'react';
import { CellData, SheetChart, SheetData, SheetFloatingElement } from '@/lib/types';
import {
  CellCoord,
  CellRange,
  COL_HEADER_HEIGHT,
  colIndexToLetter,
  DEFAULT_COL_WIDTH,
  DEFAULT_ROW_HEIGHT,
  expandRangeCoords,
  formatCoord,
  getMergeMap,
  isCoordInRange,
  normalizeRange,
  parseRange,
  ROW_HEADER_WIDTH,
} from '@/lib/sheets/cellUtils';
import { extractNumericValue, formatCellValue, isNumericValue } from '@/lib/sheets/numberFormat';
import { evaluateConditionalFormattingForCell } from '@/lib/sheets/conditionalFormat';
import { extractCellReferences } from '@/lib/sheets/formulaEngine';
import { resolveFontFamilyValue } from '@/lib/editor/fontCatalog';
import { SheetChartCard } from './SheetChartCard';
import { SheetFloatingElementCard } from './SheetFloatingElementCard';
import {
  Filter,
  Scissors,
  Copy,
  ClipboardPaste,
  Trash2,
  Combine,
  MessageSquarePlus,
  SlidersHorizontal,
  ArrowDownAZ,
  ArrowUpZA,
  Plus,
  CheckSquare,
  Eraser,
  Image as ImageIcon,
} from 'lucide-react';

const REF_HIGHLIGHT_COLORS = ['#2563EB', '#DC2626', '#7C3AED', '#D97706', '#059669', '#0891B2'];

interface SpreadsheetGridProps {
  sheet: SheetData;
  evaluatedMap: Map<string, string>;
  activeCell: CellCoord;
  selection: CellRange;
  isEditing: boolean;
  editDraft: string;
  showFormulas: boolean;
  traceMode: 'none' | 'precedents' | 'dependents';
  zoomLevel: number;
  allSheets: SheetData[];
  onSelectCell: (coord: CellCoord, extend?: boolean) => void;
  onSelectRange: (range: CellRange, anchor?: CellCoord) => void;
  onStartEdit: (initialChar?: string) => void;
  onChangeEditDraft: (val: string) => void;
  onCommitEdit: (moveDir?: 'down' | 'up' | 'right' | 'left' | 'none') => void;
  onCancelEdit: () => void;
  onAutoFillRange: (targetRange: CellRange) => void;
  onResizeCol: (colLetter: string, width: number) => void;
  onResizeRow: (rowNum: number, height: number) => void;
  onAutoFitCol: (colLetter: string) => void;
  onUpdateChart: (chartId: string, patch: Partial<SheetChart>) => void;
  onDeleteChart: (chartId: string) => void;
  onUpdateFloatingElement: (elementId: string, patch: Partial<SheetFloatingElement>) => void;
  onDeleteFloatingElement: (elementId: string) => void;
  onExpandGrid: (addRows: number, addCols: number) => void;
  onSetCellFilter: (colLetter: string, allowedValues: string[] | null) => void;
  onQuickSortCol: (colIndex: number, dir: 'asc' | 'desc') => void;
  // Context Menu actions
  onCut: () => void;
  onCopy: () => void;
  onPaste: (mode?: 'all' | 'values' | 'formats') => void;
  onClearContents: () => void;
  onInsertRowAt: (rowNum: number) => void;
  onDeleteRowAt: (rowNum: number) => void;
  onInsertColAt: (colIdx: number) => void;
  onDeleteColAt: (colIdx: number) => void;
  onMergeToggle: () => void;
  onOpenFormatCells: () => void;
  onInsertComment: () => void;
  onOpenDataValidation: () => void;
  onOpenInsertImage?: () => void;
  onPromptColWidth?: () => void;
  onPromptRowHeight?: () => void;
  onAutoFitRow?: () => void;
  onHideSelection?: (axis: 'row' | 'col', hide: boolean) => void;
  onToggleAutoFilter?: () => void;
  onClearFilters?: () => void;
  onBeforeResize?: () => void;
  onUpdateCellValueDirect: (coord: string, value: string) => void;
}

export function SpreadsheetGrid({
  sheet,
  evaluatedMap,
  activeCell,
  selection,
  isEditing,
  editDraft,
  showFormulas,
  traceMode,
  zoomLevel,
  onSelectCell,
  onSelectRange,
  onStartEdit,
  onChangeEditDraft,
  onCommitEdit,
  onCancelEdit,
  onAutoFillRange,
  onResizeCol,
  onResizeRow,
  onAutoFitCol,
  onUpdateChart,
  onDeleteChart,
  onUpdateFloatingElement,
  onDeleteFloatingElement,
  onExpandGrid,
  onSetCellFilter,
  onQuickSortCol,
  onCut,
  onCopy,
  onPaste,
  onClearContents,
  onInsertRowAt,
  onDeleteRowAt,
  onInsertColAt,
  onDeleteColAt,
  onMergeToggle,
  onOpenFormatCells,
  onInsertComment,
  onOpenDataValidation,
  onOpenInsertImage,
  onPromptColWidth,
  onPromptRowHeight,
  onAutoFitRow,
  onHideSelection,
  onToggleAutoFilter,
  onClearFilters,
  onBeforeResize,
  onUpdateCellValueDirect,
}: SpreadsheetGridProps) {
  const [isSelecting, setIsSelecting] = useState(false);
  const [fillTargetRange, setFillTargetRange] = useState<CellRange | null>(null);
  const fillTargetRangeRef = useRef<CellRange | null>(null);
  const [contextMenu, setContextMenu] = useState<{ x: number; y: number; kind: 'cell' | 'col' | 'row'; coord: CellCoord } | null>(null);
  const [openFilterCol, setOpenFilterCol] = useState<{ colLetter: string; colIdx: number; x: number; y: number } | null>(null);
  const [filterSearch, setFilterSearch] = useState('');
  const [openValidationCoord, setOpenValidationCoord] = useState<string | null>(null);
  const inlineInputRef = useRef<HTMLInputElement>(null);
  const scrollContainerRef = useRef<HTMLDivElement>(null);
  const [scrollWindow, setScrollWindow] = useState({ top: 0, height: 760 });

  const colCount = Math.max(12, sheet.colCount || 26);
  const rowCount = Math.max(20, sheet.rowCount || 100);
  const showGridlines = sheet.gridlinesVisible !== false;
  const showHeadings = sheet.headingsVisible !== false;
  const frozenRows = sheet.frozenPanes?.row || 0;
  const frozenCols = sheet.frozenPanes?.col || 0;

  const { anchors: mergeAnchors, hiddenByMerge } = useMemo(() => getMergeMap(sheet), [sheet]);

  const normSel = useMemo(() => normalizeRange(selection.start, selection.end), [selection]);
  const activeCoordStr = formatCoord(activeCell.col, activeCell.row);

  // Focus inline input when editing begins
  useEffect(() => {
    if (isEditing && inlineInputRef.current) {
      inlineInputRef.current.focus();
    }
  }, [isEditing, activeCoordStr]);

  // Global mouseup to end drag selection
  useEffect(() => {
    if (!isSelecting) return;
    const onUp = () => setIsSelecting(false);
    window.addEventListener('mouseup', onUp);
    return () => window.removeEventListener('mouseup', onUp);
  }, [isSelecting]);

  // Compute column widths and cumulative left positions (for frozen cols)
  const colLetters = useMemo(() => Array.from({ length: colCount }, (_, i) => colIndexToLetter(i)), [colCount]);
  const colWidths = useMemo(
    () =>
      colLetters.map((l) => {
        const p = sheet.colProps?.[l];
        if (p?.hidden) return 0;
        return p?.width || DEFAULT_COL_WIDTH;
      }),
    [colLetters, sheet.colProps]
  );
  const colLeftOffsets = useMemo(() => {
    const offsets: number[] = [];
    let acc = showHeadings ? ROW_HEADER_WIDTH : 0;
    for (let i = 0; i < colWidths.length; i++) {
      offsets.push(acc);
      acc += colWidths[i];
    }
    return offsets;
  }, [colWidths, showHeadings]);

  const totalTableWidth = useMemo(
    () => (showHeadings ? ROW_HEADER_WIDTH : 0) + colWidths.reduce((sum, w) => sum + w, 0),
    [colWidths, showHeadings]
  );

  // Compute row heights and cumulative top positions (for frozen rows)
  const rowTopOffsets = useMemo(() => {
    const offsets: number[] = [];
    let acc = showHeadings ? COL_HEADER_HEIGHT : 0;
    for (let r = 1; r <= rowCount; r++) {
      offsets.push(acc);
      const rp = sheet.rowProps?.[r];
      acc += rp?.hidden ? 0 : rp?.height || DEFAULT_ROW_HEIGHT;
    }
    return offsets;
  }, [rowCount, sheet.rowProps, showHeadings]);

  // AutoFilter range + visible row computation
  const filterRange = useMemo(() => (sheet.autoFilterRange ? parseRange(sheet.autoFilterRange) : null), [sheet.autoFilterRange]);
  const hiddenByFilterRows = useMemo(() => {
    const hidden = new Set<number>();
    if (!filterRange || !sheet.activeFilters || Object.keys(sheet.activeFilters).length === 0) return hidden;
    const headerRow = filterRange.start.row;
    for (let r = headerRow + 1; r <= rowCount; r++) {
      // Only filter rows that actually have content in filter range or up to filterRange.end.row
      if (r > Math.max(filterRange.end.row, headerRow + 1) && !colLetters.some((cl) => sheet.cells[`${cl}${r}`]?.value)) {
        continue;
      }
      for (const [colLetter, allowed] of Object.entries(sheet.activeFilters)) {
        const coord = `${colLetter}${r}`;
        const cell = sheet.cells[coord];
        const evalVal = evaluatedMap.get(`${sheet.id}::${coord}`) ?? cell?.value ?? '';
        const disp = formatCellValue(evalVal, cell);
        if (!allowed.includes(disp)) {
          hidden.add(r);
          break;
        }
      }
    }
    return hidden;
  }, [filterRange, sheet.activeFilters, sheet.cells, sheet.id, evaluatedMap, rowCount, colLetters]);

  // Referenced cells highlighting when editing a formula OR Trace Precedents/Dependents
  const highlightedRefs = useMemo(() => {
    const map = new Map<string, string>();
    const draftSource = isEditing ? editDraft : sheet.cells[activeCoordStr]?.value || '';

    if (isEditing && draftSource.startsWith('=')) {
      const refs = extractCellReferences(draftSource);
      refs.forEach((r, idx) => {
        const color = REF_HIGHLIGHT_COLORS[idx % REF_HIGHLIGHT_COLORS.length];
        const parsed = parseRange(r);
        if (!parsed) return;
        for (let row = parsed.start.row; row <= Math.min(parsed.end.row, parsed.start.row + 100); row++) {
          for (let col = parsed.start.col; col <= Math.min(parsed.end.col, parsed.start.col + 30); col++) {
            map.set(formatCoord(col, row), color);
          }
        }
      });
      return map;
    }

    if (traceMode === 'precedents') {
      const raw = sheet.cells[activeCoordStr]?.value || '';
      if (raw.startsWith('=')) {
        for (const r of extractCellReferences(raw)) {
          const parsed = parseRange(r);
          if (!parsed) continue;
          for (let row = parsed.start.row; row <= Math.min(parsed.end.row, parsed.start.row + 100); row++) {
            for (let col = parsed.start.col; col <= Math.min(parsed.end.col, parsed.start.col + 30); col++) {
              map.set(formatCoord(col, row), '#2563EB');
            }
          }
        }
      }
    } else if (traceMode === 'dependents') {
      for (const [coord, cell] of Object.entries(sheet.cells)) {
        if (!cell?.value?.startsWith('=')) continue;
        const refs = extractCellReferences(cell.value);
        for (const r of refs) {
          const parsed = parseRange(r);
          if (parsed && isCoordInRange(activeCell, parsed)) {
            map.set(coord.toUpperCase(), '#059669');
            break;
          }
        }
      }
    }

    return map;
  }, [isEditing, editDraft, sheet.cells, activeCoordStr, traceMode, activeCell]);

  // Viewport tracking for row virtualization on large sheets (60fps smooth scrolling)
  useEffect(() => {
    const el = scrollContainerRef.current;
    if (!el) return;
    let rafId: number | null = null;
    const syncViewport = () => {
      rafId = null;
      setScrollWindow((prev) => {
        const nextTop = el.scrollTop;
        const nextH = el.clientHeight || 760;
        if (Math.abs(prev.top - nextTop) < 8 && Math.abs(prev.height - nextH) < 8) return prev;
        return { top: nextTop, height: nextH };
      });
    };
    const onScroll = () => {
      if (rafId === null) rafId = requestAnimationFrame(syncViewport);
    };
    el.addEventListener('scroll', onScroll, { passive: true });
    const ro = new ResizeObserver(onScroll);
    ro.observe(el);
    syncViewport();
    return () => {
      el.removeEventListener('scroll', onScroll);
      ro.disconnect();
      if (rafId !== null) cancelAnimationFrame(rafId);
    };
  }, []);

  // AutoFill handle drag logic (ref-backed so parent callbacks never fire inside state updaters)
  const handleFillHandleMouseDown = (e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    fillTargetRangeRef.current = normSel;
    setFillTargetRange(normSel);

    const setPreview = (next: CellRange) => {
      fillTargetRangeRef.current = next;
      setFillTargetRange(next);
    };

    const onMove = (ev: MouseEvent) => {
      const el = document.elementFromPoint(ev.clientX, ev.clientY) as HTMLElement | null;
      const cellEl = el?.closest('[data-sheet-coord]') as HTMLElement | null;
      if (!cellEl) return;
      const cCol = Number(cellEl.getAttribute('data-col'));
      const cRow = Number(cellEl.getAttribute('data-row'));
      if (Number.isNaN(cCol) || Number.isNaN(cRow)) return;

      // Snap to vertical or horizontal axis away from normSel (Excel behavior)
      const dDown = Math.max(0, cRow - normSel.end.row);
      const dUp = Math.max(0, normSel.start.row - cRow);
      const dRight = Math.max(0, cCol - normSel.end.col);
      const dLeft = Math.max(0, normSel.start.col - cCol);
      const maxDelta = Math.max(dDown, dUp, dRight, dLeft);
      if (maxDelta === 0) {
        setPreview(normSel);
        return;
      }
      if (dDown === maxDelta) {
        setPreview({ start: normSel.start, end: { col: normSel.end.col, row: cRow } });
      } else if (dUp === maxDelta) {
        setPreview({ start: { col: normSel.start.col, row: cRow }, end: normSel.end });
      } else if (dRight === maxDelta) {
        setPreview({ start: normSel.start, end: { col: cCol, row: normSel.end.row } });
      } else {
        setPreview({ start: { col: cCol, row: normSel.start.row }, end: normSel.end });
      }
    };

    const onUp = () => {
      window.removeEventListener('mousemove', onMove);
      window.removeEventListener('mouseup', onUp);
      const latest = fillTargetRangeRef.current;
      fillTargetRangeRef.current = null;
      setFillTargetRange(null);
      if (
        latest &&
        (latest.start.col !== normSel.start.col ||
          latest.start.row !== normSel.start.row ||
          latest.end.col !== normSel.end.col ||
          latest.end.row !== normSel.end.row)
      ) {
        onAutoFillRange(latest);
      }
    };

    window.addEventListener('mousemove', onMove);
    window.addEventListener('mouseup', onUp);
  };

  // Column Resize drag
  const handleColResizeStart = (e: React.MouseEvent, colLetter: string, currentW: number) => {
    e.preventDefault();
    e.stopPropagation();
    onBeforeResize?.();
    const startX = e.clientX;
    const scale = zoomLevel / 100;
    const onMove = (ev: MouseEvent) => {
      const next = Math.max(36, Math.min(600, Math.round(currentW + (ev.clientX - startX) / scale)));
      onResizeCol(colLetter, next);
    };
    const onUp = () => {
      window.removeEventListener('mousemove', onMove);
      window.removeEventListener('mouseup', onUp);
    };
    window.addEventListener('mousemove', onMove);
    window.addEventListener('mouseup', onUp);
  };

  // Row Resize drag
  const handleRowResizeStart = (e: React.MouseEvent, rowNum: number, currentH: number) => {
    e.preventDefault();
    e.stopPropagation();
    onBeforeResize?.();
    const startY = e.clientY;
    const scale = zoomLevel / 100;
    const onMove = (ev: MouseEvent) => {
      const next = Math.max(18, Math.min(360, Math.round(currentH + (ev.clientY - startY) / scale)));
      onResizeRow(rowNum, next);
    };
    const onUp = () => {
      window.removeEventListener('mousemove', onMove);
      window.removeEventListener('mouseup', onUp);
    };
    window.addEventListener('mousemove', onMove);
    window.addEventListener('mouseup', onUp);
  };

  const borderToCss = (b?: { style?: string; color?: string }) => {
    if (!b || !b.style || b.style === 'none') return undefined;
    const w = b.style === 'thick' ? '2.5px' : b.style === 'medium' ? '1.8px' : b.style === 'double' ? '3px' : '1px';
    const st = b.style === 'dashed' ? 'dashed' : b.style === 'dotted' ? 'dotted' : b.style === 'double' ? 'double' : 'solid';
    return `${w} ${st} ${b.color || '#171C19'}`;
  };

  const evalCellLookup = (c: string) => evaluatedMap.get(`${sheet.id}::${c.toUpperCase()}`) ?? sheet.cells[c.toUpperCase()]?.value ?? '';

  // Unique values for currently open AutoFilter column
  const filterUniqueValues = useMemo(() => {
    if (!openFilterCol || !filterRange) return [];
    const set = new Set<string>();
    for (let r = filterRange.start.row + 1; r <= Math.min(rowCount, Math.max(filterRange.end.row, rowCount)); r++) {
      const coord = `${openFilterCol.colLetter}${r}`;
      const cell = sheet.cells[coord];
      if (!cell && r > filterRange.end.row) continue;
      const rawEval = evaluatedMap.get(`${sheet.id}::${coord}`) ?? cell?.value ?? '';
      set.add(formatCellValue(rawEval, cell));
    }
    return Array.from(set).sort();
  }, [openFilterCol, filterRange, rowCount, sheet.cells, sheet.id, evaluatedMap]);

  // Compute virtualized visible non-frozen rows (keeps large 500+ row sheets fast at 60fps)
  const visibleRowPlan = useMemo(() => {
    const frozenNums: number[] = [];
    const scrollNums: number[] = [];
    const effScale = zoomLevel / 100 || 1;
    for (let r = 1; r <= rowCount; r++) {
      if (hiddenByFilterRows.has(r) || sheet.rowProps?.[r]?.hidden) continue;
      if (r <= frozenRows) frozenNums.push(r);
      else scrollNums.push(r);
    }

    // If <= 60 scrollable rows, render all directly without spacer overhead
    if (scrollNums.length <= 60) {
      return { frozenNums, visibleNums: scrollNums, topSpacerH: 0, bottomSpacerH: 0 };
    }

    const vTop = Math.max(0, scrollWindow.top / effScale - (showHeadings ? COL_HEADER_HEIGHT : 0));
    const vBottom = vTop + scrollWindow.height / effScale;
    const OVERSCAN = 12;

    let accH = 0;
    let firstVis = 0;
    let lastVis = scrollNums.length - 1;
    let foundFirst = false;

    for (let i = 0; i < scrollNums.length; i++) {
      const rn = scrollNums[i];
      const h = sheet.rowProps?.[rn]?.height || DEFAULT_ROW_HEIGHT;
      if (!foundFirst && accH + h >= vTop) {
        firstVis = Math.max(0, i - OVERSCAN);
        foundFirst = true;
      }
      if (foundFirst && accH > vBottom) {
        lastVis = Math.min(scrollNums.length - 1, i + OVERSCAN);
        break;
      }
      accH += h;
    }

    // Keep merged cells intact near boundaries by expanding slightly if needed
    let topSpacerH = 0;
    for (let i = 0; i < firstVis; i++) {
      topSpacerH += sheet.rowProps?.[scrollNums[i]]?.height || DEFAULT_ROW_HEIGHT;
    }
    let bottomSpacerH = 0;
    for (let i = lastVis + 1; i < scrollNums.length; i++) {
      bottomSpacerH += sheet.rowProps?.[scrollNums[i]]?.height || DEFAULT_ROW_HEIGHT;
    }

    return {
      frozenNums,
      visibleNums: scrollNums.slice(firstVis, lastVis + 1),
      topSpacerH,
      bottomSpacerH,
    };
  }, [rowCount, frozenRows, hiddenByFilterRows, sheet.rowProps, scrollWindow, zoomLevel, showHeadings]);

  const rowsToRender = useMemo(
    () => [...visibleRowPlan.frozenNums, ...visibleRowPlan.visibleNums],
    [visibleRowPlan]
  );

  const floatingCanvasBounds = useMemo(() => {
    let maxRight = totalTableWidth;
    let maxBottom = 0;
    for (const c of sheet.charts || []) {
      maxRight = Math.max(maxRight, (c.x ?? 420) + (c.width ?? 460) + 40);
      maxBottom = Math.max(maxBottom, (c.y ?? 60) + (c.height ?? 310) + 40);
    }
    for (const el of sheet.floatingElements || []) {
      maxRight = Math.max(maxRight, (el.x ?? 420) + (el.width ?? 280) + 40);
      maxBottom = Math.max(maxBottom, (el.y ?? 60) + (el.height ?? 140) + 40);
    }
    return { maxRight, maxBottom };
  }, [sheet.charts, sheet.floatingElements, totalTableWidth]);

  return (
    <div
      ref={scrollContainerRef}
      style={{ overflowAnchor: 'none' }}
      className="relative flex-1 overflow-auto bg-[var(--background)] select-none"
      onClick={() => {
        setContextMenu(null);
        setOpenFilterCol(null);
        setOpenValidationCoord(null);
      }}
    >
      <div
        style={{
          transform: zoomLevel !== 100 ? `scale(${zoomLevel / 100})` : undefined,
          transformOrigin: 'top left',
          width: floatingCanvasBounds.maxRight,
          minWidth: floatingCanvasBounds.maxRight,
          minHeight: floatingCanvasBounds.maxBottom > 0 ? floatingCanvasBounds.maxBottom : undefined,
        }}
        className="relative bg-[var(--surface)]"
      >
        <table
          style={{ width: totalTableWidth, minWidth: totalTableWidth, tableLayout: 'fixed' }}
          className="border-collapse table-fixed text-xs"
        >
          <colgroup>
            {showHeadings && <col style={{ width: ROW_HEADER_WIDTH }} />}
            {colLetters.map((colLetter, idx) =>
              colWidths[idx] > 0 ? <col key={colLetter} style={{ width: colWidths[idx] }} /> : null
            )}
          </colgroup>
          {showHeadings && (
            <thead>
              <tr>
                {/* Select-All Corner */}
                <th
                  onClick={() =>
                    onSelectRange({ start: { col: 0, row: 1 }, end: { col: colCount - 1, row: rowCount } }, { col: 0, row: 1 })
                  }
                  style={{ width: ROW_HEADER_WIDTH, height: COL_HEADER_HEIGHT }}
                  className="sticky left-0 top-0 z-30 border border-[var(--border)] bg-[var(--surface-elevated)] hover:bg-[var(--accent)] cursor-pointer"
                  title="Select All (Ctrl+A)"
                >
                  <div className="mx-auto h-0 w-0 border-b-[6px] border-l-[6px] border-b-[var(--text-muted)] border-l-transparent opacity-50" />
                </th>

                {colLetters.map((colLetter, cIdx) => {
                  const w = colWidths[cIdx];
                  if (w === 0) return null;
                  const isColSelected = cIdx >= normSel.start.col && cIdx <= normSel.end.col;
                  const isFrozenCol = cIdx < frozenCols;
                  return (
                    <th
                      key={colLetter}
                      onClick={(e) => {
                        if (e.shiftKey) {
                          onSelectRange({ start: { col: normSel.start.col, row: 1 }, end: { col: cIdx, row: rowCount } });
                        } else {
                          onSelectRange({ start: { col: cIdx, row: 1 }, end: { col: cIdx, row: rowCount } }, { col: cIdx, row: 1 });
                        }
                      }}
                      onContextMenu={(e) => {
                        e.preventDefault();
                        e.stopPropagation();
                        const alreadyColSelected =
                          normSel.start.row === 1 &&
                          normSel.end.row === rowCount &&
                          cIdx >= normSel.start.col &&
                          cIdx <= normSel.end.col;
                        if (!alreadyColSelected) {
                          onSelectRange({ start: { col: cIdx, row: 1 }, end: { col: cIdx, row: rowCount } }, { col: cIdx, row: 1 });
                        }
                        setContextMenu({ x: e.clientX, y: e.clientY, kind: 'col', coord: { col: cIdx, row: 1 } });
                      }}
                      style={{
                        width: w,
                        minWidth: w,
                        maxWidth: w,
                        height: COL_HEADER_HEIGHT,
                        left: isFrozenCol ? colLeftOffsets[cIdx] : undefined,
                      }}
                      title={isFrozenCol && cIdx === frozenCols - 1 ? 'Frozen column boundary (View -> Unfreeze Panes)' : undefined}
                      className={`sticky top-0 ${isFrozenCol ? 'z-30' : 'z-20'} relative border border-[var(--border)] font-mono text-[11px] font-semibold text-center cursor-pointer transition-colors ${
                        isColSelected
                          ? 'bg-[var(--primary-light)] text-[var(--primary)] border-b-2 border-b-[var(--primary)]'
                          : 'bg-[var(--surface-elevated)] text-[var(--text-muted)] hover:bg-[var(--accent)]'
                      } ${isFrozenCol && cIdx === frozenCols - 1 ? 'border-r-2 border-r-slate-400/70' : ''}`}
                    >
                      {colLetter}
                      {/* Resize Divider */}
                      <div
                        onMouseDown={(e) => handleColResizeStart(e, colLetter, w)}
                        onDoubleClick={(e) => {
                          e.stopPropagation();
                          onAutoFitCol(colLetter);
                        }}
                        onClick={(e) => e.stopPropagation()}
                        title="Drag to resize column • Double-click to AutoFit"
                        className="absolute right-0 top-0 bottom-0 w-1.5 cursor-col-resize hover:bg-[var(--primary)]/60"
                      />
                    </th>
                  );
                })}
              </tr>
            </thead>
          )}

          <tbody>
            {visibleRowPlan.topSpacerH > 0 && (
              <tr aria-hidden="true" style={{ height: visibleRowPlan.topSpacerH }}>
                <td colSpan={colCount + (showHeadings ? 1 : 0)} style={{ padding: 0, border: 'none' }} />
              </tr>
            )}
            {rowsToRender.map((rowNum) => {
              const rIdx = rowNum - 1;
              const rowH = sheet.rowProps?.[rowNum]?.height || DEFAULT_ROW_HEIGHT;
              const isRowSelected = rowNum >= normSel.start.row && rowNum <= normSel.end.row;
              const isFrozenRow = rowNum <= frozenRows;

              return (
                <tr key={rowNum} style={{ height: rowH }}>
                  {showHeadings && (
                    <td
                      onClick={(e) => {
                        if (e.shiftKey) {
                          onSelectRange({ start: { col: 0, row: normSel.start.row }, end: { col: colCount - 1, row: rowNum } });
                        } else {
                          onSelectRange({ start: { col: 0, row: rowNum }, end: { col: colCount - 1, row: rowNum } }, { col: 0, row: rowNum });
                        }
                      }}
                      onContextMenu={(e) => {
                        e.preventDefault();
                        e.stopPropagation();
                        const alreadyRowSelected =
                          normSel.start.col === 0 &&
                          normSel.end.col === colCount - 1 &&
                          rowNum >= normSel.start.row &&
                          rowNum <= normSel.end.row;
                        if (!alreadyRowSelected) {
                          onSelectRange({ start: { col: 0, row: rowNum }, end: { col: colCount - 1, row: rowNum } }, { col: 0, row: rowNum });
                        }
                        setContextMenu({ x: e.clientX, y: e.clientY, kind: 'row', coord: { col: 0, row: rowNum } });
                      }}
                      style={{
                        width: ROW_HEADER_WIDTH,
                        height: rowH,
                        top: isFrozenRow ? rowTopOffsets[rIdx] : undefined,
                      }}
                      title={isFrozenRow && rowNum === frozenRows ? 'Frozen row boundary (View -> Unfreeze Panes)' : undefined}
                      className={`sticky left-0 ${isFrozenRow ? 'z-30' : 'z-10'} relative border border-[var(--border)] text-center font-mono text-[10px] cursor-pointer transition-colors ${
                        isRowSelected
                          ? 'bg-[var(--primary-light)] text-[var(--primary)] font-bold border-r-2 border-r-[var(--primary)]'
                          : 'bg-[var(--surface-elevated)] text-[var(--text-muted)] hover:bg-[var(--accent)]'
                      } ${isFrozenRow && rowNum === frozenRows ? 'border-b-2 border-b-slate-400/70' : ''}`}
                    >
                      {rowNum}
                      <div
                        onMouseDown={(e) => handleRowResizeStart(e, rowNum, rowH)}
                        onClick={(e) => e.stopPropagation()}
                        title="Drag to resize row"
                        className="absolute left-0 right-0 bottom-0 h-1 cursor-row-resize hover:bg-[var(--primary)]/60"
                      />
                    </td>
                  )}

                  {colLetters.map((colLetter, cIdx) => {
                    if (colWidths[cIdx] === 0) return null;
                    const coord = `${colLetter}${rowNum}`;
                    if (hiddenByMerge.has(coord)) return null;

                    const mergeInfo = mergeAnchors.get(coord);
                    const cell = sheet.cells[coord];
                    const isActive = activeCell.col === cIdx && activeCell.row === rowNum;
                    const inSelection = isCoordInRange({ col: cIdx, row: rowNum }, normSel);
                    const inFillPreview = fillTargetRange ? isCoordInRange({ col: cIdx, row: rowNum }, fillTargetRange) && !inSelection : false;

                    const rawValue = cell?.value ?? '';
                    const evalRaw = evaluatedMap.get(`${sheet.id}::${coord}`) ?? rawValue;
                    const formattedDisplay = showFormulas && rawValue.startsWith('=')
                      ? rawValue
                      : formatCellValue(evalRaw, cell);

                    const condStyle = evaluateConditionalFormattingForCell(coord, evalRaw, sheet, evalCellLookup);

                    const effectiveBg = condStyle?.bg ?? cell?.bg;
                    const effectiveColor = condStyle?.color ?? cell?.color;
                    const effectiveBold = condStyle?.bold ?? cell?.bold;
                    const effectiveItalic = condStyle?.italic ?? cell?.italic;

                    const autoRight = !cell?.align && isNumericValue(formattedDisplay);
                    const textAlign = cell?.align || (autoRight ? 'right' : 'left');
                    const vAlign = cell?.verticalAlign || 'middle';
                    const alignItems = vAlign === 'top' ? 'flex-start' : vAlign === 'bottom' ? 'flex-end' : 'center';
                    const isError = /^#(DIV\/0!|VALUE!|REF!|NAME\?|NUM!|N\/A|CIRC!|ERR)$/i.test(formattedDisplay);

                    const showFillHandle =
                      !isEditing &&
                      cIdx === normSel.end.col &&
                      rowNum === normSel.end.row;

                    const hasFilterButton =
                      filterRange &&
                      rowNum === filterRange.start.row &&
                      cIdx >= filterRange.start.col &&
                      cIdx <= filterRange.end.col;
                    const isColFiltered = Boolean(sheet.activeFilters?.[colLetter]);

                    const refHighlightColor = highlightedRefs.get(coord);

                    const isFrozenCell = isFrozenRow || cIdx < frozenCols;
                    const stickyLeft = cIdx < frozenCols ? colLeftOffsets[cIdx] : undefined;
                    const stickyTop = isFrozenRow ? rowTopOffsets[rIdx] : undefined;

                    const isBottomEdge = rowNum === normSel.end.row;
                    const isTopEdge = rowNum === normSel.start.row;
                    const isLeftEdge = cIdx === normSel.start.col;
                    const isRightEdge = cIdx === normSel.end.col;

                    const parsedPrintArea = sheet.printArea ? parseRange(sheet.printArea) : null;
                    const inPrintArea = parsedPrintArea ? isCoordInRange({ col: cIdx, row: rowNum }, parsedPrintArea) : false;
                    const printTopEdge = Boolean(parsedPrintArea && inPrintArea && rowNum === parsedPrintArea.start.row);
                    const printBottomEdge = Boolean(parsedPrintArea && inPrintArea && rowNum === parsedPrintArea.end.row);
                    const printLeftEdge = Boolean(parsedPrintArea && inPrintArea && cIdx === parsedPrintArea.start.col);
                    const printRightEdge = Boolean(parsedPrintArea && inPrintArea && cIdx === parsedPrintArea.end.col);

                    const expTop = borderToCss(cell?.borderTop);
                    const expBottom = borderToCss(cell?.borderBottom);
                    const expLeft = borderToCss(cell?.borderLeft);
                    const expRight = borderToCss(cell?.borderRight);
                    const isFrozenBottomBoundary = isFrozenRow && rowNum === frozenRows;
                    const isFrozenRightBoundary = cIdx < frozenCols && cIdx === frozenCols - 1;

                    const cellShadows = [
                      refHighlightColor ? `inset 0 0 0 2px ${refHighlightColor}` : '',
                      inSelection && isTopEdge ? 'inset 0 2px 0 0 var(--primary)' : '',
                      inSelection && isBottomEdge ? 'inset 0 -2px 0 0 var(--primary)' : '',
                      inSelection && isLeftEdge ? 'inset 2px 0 0 0 var(--primary)' : '',
                      inSelection && isRightEdge ? 'inset -2px 0 0 0 var(--primary)' : '',
                      printTopEdge ? 'inset 0 1.5px 0 0 rgba(36, 92, 69, 0.55)' : '',
                      printBottomEdge ? 'inset 0 -1.5px 0 0 rgba(36, 92, 69, 0.55)' : '',
                      printLeftEdge ? 'inset 1.5px 0 0 0 rgba(36, 92, 69, 0.55)' : '',
                      printRightEdge ? 'inset -1.5px 0 0 0 rgba(36, 92, 69, 0.55)' : '',
                      isFrozenBottomBoundary && !expBottom ? 'inset 0 -1.5px 0 0 rgba(100, 116, 139, 0.35)' : '',
                      isFrozenRightBoundary && !expRight ? 'inset -1.5px 0 0 0 rgba(100, 116, 139, 0.35)' : '',
                      showGridlines && !expRight && !isFrozenRightBoundary ? 'inset -1px 0 0 0 var(--sheet-gridline)' : '',
                      showGridlines && !expBottom && !isFrozenBottomBoundary ? 'inset 0 -1px 0 0 var(--sheet-gridline)' : '',
                      showGridlines && !showHeadings && cIdx === 0 && !expLeft ? 'inset 1px 0 0 0 var(--sheet-gridline)' : '',
                      showGridlines && !showHeadings && rowNum === 1 && !expTop ? 'inset 0 1px 0 0 var(--sheet-gridline)' : '',
                    ]
                      .filter(Boolean)
                      .join(', ');

                    return (
                      <td
                        key={coord}
                        colSpan={mergeInfo?.colSpan}
                        rowSpan={mergeInfo?.rowSpan}
                        data-sheet-coord={coord}
                        data-col={cIdx}
                        data-row={rowNum}
                        onMouseDown={(e) => {
                          if (e.button !== 0) return;
                          if (isEditing && activeCoordStr !== coord) {
                            onCommitEdit('none');
                          }
                          if (e.shiftKey) {
                            onSelectCell({ col: cIdx, row: rowNum }, true);
                          } else {
                            onSelectCell({ col: cIdx, row: rowNum }, false);
                            setIsSelecting(true);
                          }
                        }}
                        onMouseEnter={() => {
                          if (isSelecting) {
                            onSelectRange({ start: selection.start, end: { col: cIdx, row: rowNum } }, selection.start);
                          }
                        }}
                        onDoubleClick={() => {
                          if (!sheet.protected || cell?.locked === false) {
                            onStartEdit();
                          }
                        }}
                        onContextMenu={(e) => {
                          e.preventDefault();
                          e.stopPropagation();
                          if (!inSelection) {
                            onSelectCell({ col: cIdx, row: rowNum }, false);
                          }
                          setContextMenu({ x: e.clientX, y: e.clientY, kind: 'cell', coord: { col: cIdx, row: rowNum } });
                        }}
                        title={cell?.comment ? `Note: ${cell.comment}` : cell?.hyperlink ? `Link: ${cell.hyperlink}` : undefined}
                        style={{
                          width: colWidths[cIdx],
                          minWidth: colWidths[cIdx],
                          maxWidth: colWidths[cIdx],
                          height: rowH,
                          maxHeight: rowH,
                          backgroundClip: 'padding-box',
                          backgroundColor: effectiveBg || (inSelection && !isActive ? 'rgba(36, 92, 69, 0.08)' : isFrozenCell ? 'var(--surface)' : undefined),
                          color: isError ? '#DC2626' : effectiveColor,
                          fontFamily: resolveFontFamilyValue(cell?.fontFamily),
                          fontSize: cell?.fontSize ? `${cell.fontSize}pt` : '10.5pt',
                          textAlign,
                          verticalAlign: vAlign,
                          paddingLeft: cell?.indent ? `${8 + cell.indent * 10}px` : '6px',
                          borderTop: expTop || 'none',
                          borderBottom: expBottom || 'none',
                          borderLeft: expLeft || 'none',
                          borderRight: expRight || 'none',
                          left: stickyLeft,
                          top: stickyTop,
                          position: isFrozenCell ? 'sticky' : 'relative',
                          zIndex: isFrozenCell ? (isFrozenRow && cIdx < frozenCols ? 25 : 15) : isActive ? 10 : undefined,
                          boxShadow: cellShadows || undefined,
                        }}
                        className={`group/cell px-1.5 cursor-cell transition-none ${
                          cell?.wrapText ? 'whitespace-normal break-words leading-snug' : 'whitespace-nowrap overflow-hidden text-ellipsis'
                        } ${effectiveBold ? 'font-bold' : ''} ${effectiveItalic ? 'italic' : ''} ${
                          cell?.underline ? 'underline' : ''
                        } ${cell?.strikethrough ? 'line-through' : ''} ${
                          inFillPreview ? 'outline-1 outline-dashed outline-[var(--primary)] bg-emerald-500/10' : ''
                        }`}
                      >
                        {/* Conditional Formatting Data Bar */}
                        {condStyle?.dataBarPercent !== undefined && (
                          <div
                            style={{
                              width: `${condStyle.dataBarPercent}%`,
                              backgroundColor: condStyle.dataBarColor || '#10B981',
                            }}
                            className="pointer-events-none absolute left-0.5 top-0.5 bottom-0.5 opacity-25 rounded-xs"
                          />
                        )}

                        {/* Comment Red Corner Triangle */}
                        {cell?.comment && (
                          <span
                            className="pointer-events-none absolute right-0 top-0 h-0 w-0 border-t-[7px] border-l-[7px] border-t-rose-500 border-l-transparent"
                            title={cell.comment}
                          />
                        )}

                        {/* Inline Input Editor OR Display */}
                        {isActive && isEditing ? (
                          <input
                            ref={inlineInputRef}
                            type="text"
                            value={editDraft}
                            onChange={(e) => onChangeEditDraft(e.target.value)}
                            onMouseDown={(e) => e.stopPropagation()}
                            onKeyDown={(e) => {
                              e.stopPropagation();
                              if (e.key === 'Enter') {
                                e.preventDefault();
                                onCommitEdit(e.shiftKey ? 'up' : 'down');
                              } else if (e.key === 'Tab') {
                                e.preventDefault();
                                onCommitEdit(e.shiftKey ? 'left' : 'right');
                              } else if (e.key === 'Escape') {
                                e.preventDefault();
                                onCancelEdit();
                              }
                            }}
                            style={{ textAlign }}
                            className="absolute inset-0 z-30 w-full h-full bg-[var(--surface)] px-1.5 text-[var(--text)] outline-none ring-2 ring-[var(--primary)] font-mono text-xs"
                          />
                        ) : cell?.image?.src ? (
                          <div className="relative z-1 flex items-center justify-center w-full h-full py-0.5 overflow-hidden">
                            {/* eslint-disable-next-line @next/next/no-img-element */}
                            <img
                              src={cell.image.src}
                              alt={cell.image.alt || 'Cell image'}
                              style={{ maxHeight: Math.max(20, rowH - 4), maxWidth: '100%' }}
                              className={`rounded-xs ${cell.image.fit === 'cover' ? 'object-cover w-full h-full' : 'object-contain'}`}
                            />
                          </div>
                        ) : cell?.sparkline ? (
                          <CellSparkline
                            sparkline={cell.sparkline}
                            sheet={sheet}
                            evaluatedMap={evaluatedMap}
                            width={Math.max(40, colWidths[cIdx] - 12)}
                            height={Math.max(16, rowH - 6)}
                          />
                        ) : (
                          <div
                            style={{
                              height: Math.max(18, rowH - 2),
                              maxHeight: Math.max(18, rowH - 2),
                              alignItems,
                            }}
                            className="relative z-1 flex justify-between gap-1 w-full overflow-hidden"
                          >
                            <span
                              style={
                                cell?.textRotation
                                  ? {
                                      display: 'inline-block',
                                      transform: `rotate(${cell.textRotation}deg)`,
                                      transformOrigin: 'center center',
                                    }
                                  : undefined
                              }
                              className={`flex-1 min-w-0 ${cell?.wrapText ? 'leading-tight' : 'truncate'} ${cell?.hyperlink ? 'text-blue-600 underline' : ''}`}
                            >
                              {condStyle?.icon && (
                                <span
                                  className={`mr-1 inline-block text-[10px] ${
                                    condStyle.icon === 'up' ? 'text-emerald-600' : condStyle.icon === 'down' ? 'text-rose-600' : 'text-amber-500'
                                  }`}
                                >
                                  {condStyle.icon === 'up' ? '▲' : condStyle.icon === 'down' ? '▼' : '▬'}
                                </span>
                              )}
                              {cell?.hyperlink ? (
                                <a
                                  href={cell.hyperlink}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  onClick={(e) => e.stopPropagation()}
                                  className="hover:opacity-80"
                                >
                                  {formattedDisplay}
                                </a>
                              ) : (
                                formattedDisplay
                              )}
                            </span>

                            {/* AutoFilter Dropdown Trigger (shown on hover/focus, or always when column is actively filtered) */}
                            {hasFilterButton && (
                              <button
                                type="button"
                                onMouseDown={(e) => e.stopPropagation()}
                                onClick={(e) => {
                                  e.stopPropagation();
                                  const rect = (e.currentTarget as HTMLElement).getBoundingClientRect();
                                  setFilterSearch('');
                                  setOpenFilterCol({ colLetter, colIdx: cIdx, x: rect.left, y: rect.bottom + 4 });
                                }}
                                className={`rounded p-0.5 shrink-0 cursor-pointer transition-opacity ${
                                  isColFiltered
                                    ? 'opacity-100 bg-[var(--primary)] text-white'
                                    : openFilterCol?.colIdx === cIdx
                                    ? 'opacity-100 bg-[var(--surface-elevated)] text-[var(--primary)] border border-[var(--primary)]'
                                    : 'opacity-0 group-hover/cell:opacity-100 focus-visible:opacity-100 bg-[var(--surface-elevated)] text-[var(--text-muted)] hover:text-[var(--primary)] border border-[var(--border)]'
                                }`}
                                title="Filter Column"
                              >
                                <Filter className="h-2.5 w-2.5" />
                              </button>
                            )}

                            {/* In-cell Data Validation List Picker */}
                            {isActive && cell?.dataValidation?.type === 'list' && (cell.dataValidation.values?.length || 0) > 0 && (
                              <button
                                type="button"
                                onMouseDown={(e) => e.stopPropagation()}
                                onClick={(e) => {
                                  e.stopPropagation();
                                  setOpenValidationCoord((prev) => (prev === coord ? null : coord));
                                }}
                                className="rounded bg-[var(--surface-elevated)] border border-[var(--border)] px-1 text-[10px] text-[var(--primary)] hover:bg-[var(--accent)] cursor-pointer shrink-0"
                              >
                                ▾
                              </button>
                            )}
                          </div>
                        )}

                        {/* Data Validation Dropdown Menu */}
                        {openValidationCoord === coord && cell?.dataValidation?.values && (
                          <div
                            onMouseDown={(e) => e.stopPropagation()}
                            onClick={(e) => e.stopPropagation()}
                            className="absolute left-0 top-full z-40 mt-0.5 min-w-[140px] rounded-lg border border-[var(--border)] bg-[var(--surface)] p-1 shadow-xl"
                          >
                            {cell.dataValidation.values.map((opt) => (
                              <button
                                key={opt}
                                type="button"
                                onClick={() => {
                                  onUpdateCellValueDirect(coord, opt);
                                  setOpenValidationCoord(null);
                                }}
                                className="block w-full rounded px-2 py-1 text-left text-xs hover:bg-[var(--accent)] cursor-pointer"
                              >
                                {opt}
                              </button>
                            ))}
                          </div>
                        )}

                        {/* Excel AutoFill Drag Handle */}
                        {showFillHandle && (
                          <div
                            onMouseDown={handleFillHandleMouseDown}
                            title="Drag to AutoFill series or formulas"
                            className="absolute -bottom-1 -right-1 z-30 h-2.5 w-2.5 cursor-crosshair border border-white bg-[var(--primary)] shadow-2xs hover:scale-125 transition-transform"
                          />
                        )}
                      </td>
                    );
                  })}
                </tr>
              );
            })}
            {visibleRowPlan.bottomSpacerH > 0 && (
              <tr aria-hidden="true" style={{ height: visibleRowPlan.bottomSpacerH }}>
                <td colSpan={colCount + (showHeadings ? 1 : 0)} style={{ padding: 0, border: 'none' }} />
              </tr>
            )}
          </tbody>
        </table>

        {/* Expand Grid Controls */}
        <div className="flex items-center gap-2 border-t border-[var(--border)] bg-[var(--surface-elevated)] px-3 py-2 text-xs text-[var(--text-muted)]">
          <button
            type="button"
            onClick={() => onExpandGrid(50, 0)}
            className="inline-flex items-center gap-1 rounded border border-[var(--border)] bg-[var(--surface)] px-2.5 py-1 hover:bg-[var(--accent)] hover:text-[var(--text)] cursor-pointer"
          >
            <Plus className="h-3 w-3 text-[var(--primary)]" />
            Add 50 Rows ({rowCount} total)
          </button>
          <button
            type="button"
            onClick={() => onExpandGrid(0, 10)}
            className="inline-flex items-center gap-1 rounded border border-[var(--border)] bg-[var(--surface)] px-2.5 py-1 hover:bg-[var(--accent)] hover:text-[var(--text)] cursor-pointer"
          >
            <Plus className="h-3 w-3 text-[var(--primary)]" />
            Add 10 Columns ({colCount} total)
          </button>
        </div>

        {/* Floating Interactive Charts */}
        {(sheet.charts || []).map((chart) => (
          <SheetChartCard
            key={chart.id}
            chart={chart}
            sheet={sheet}
            evaluatedMap={evaluatedMap}
            onUpdate={(patch) => onUpdateChart(chart.id, patch)}
            onDelete={() => onDeleteChart(chart.id)}
          />
        ))}

        {/* Floating Visual Cards, Callouts, Shapes & Images */}
        {(sheet.floatingElements || []).map((el) => (
          <SheetFloatingElementCard
            key={el.id}
            element={el}
            onUpdate={(patch) => onUpdateFloatingElement(el.id, patch)}
            onDelete={() => onDeleteFloatingElement(el.id)}
          />
        ))}
      </div>

      {/* AutoFilter Column Popover */}
      {openFilterCol && (
        <div
          style={{
            position: 'fixed',
            left: Math.min(window.innerWidth - 240, Math.max(8, openFilterCol.x)),
            top: Math.min(window.innerHeight - 320, openFilterCol.y),
          }}
          onClick={(e) => e.stopPropagation()}
          className="z-50 w-56 rounded-xl border border-[var(--border)] bg-[var(--surface)] p-2 shadow-2xl text-xs text-[var(--text)]"
        >
          <div className="space-y-1 pb-2 border-b border-[var(--border)]">
            <button
              type="button"
              onClick={() => {
                onQuickSortCol(openFilterCol.colIdx, 'asc');
                setOpenFilterCol(null);
              }}
              className="flex w-full items-center gap-2 rounded px-2 py-1 hover:bg-[var(--accent)] cursor-pointer"
            >
              <ArrowDownAZ className="h-3.5 w-3.5 text-[var(--primary)]" />
              <span>Sort A to Z</span>
            </button>
            <button
              type="button"
              onClick={() => {
                onQuickSortCol(openFilterCol.colIdx, 'desc');
                setOpenFilterCol(null);
              }}
              className="flex w-full items-center gap-2 rounded px-2 py-1 hover:bg-[var(--accent)] cursor-pointer"
            >
              <ArrowUpZA className="h-3.5 w-3.5 text-[var(--primary)]" />
              <span>Sort Z to A</span>
            </button>
          </div>

          <input
            type="text"
            value={filterSearch}
            onChange={(e) => setFilterSearch(e.target.value)}
            placeholder="Search values..."
            className="my-2 w-full rounded border border-[var(--border)] bg-[var(--background)] px-2 py-1 text-xs outline-none focus:border-[var(--primary)]"
          />

          <div className="max-h-40 overflow-y-auto space-y-1">
            <button
              type="button"
              onClick={() => onSetCellFilter(openFilterCol.colLetter, null)}
              className="text-[11px] font-medium text-[var(--primary)] hover:underline px-1 cursor-pointer"
            >
              Select All (Clear Column Filter)
            </button>
            {filterUniqueValues
              .filter((v) => v.toLowerCase().includes(filterSearch.toLowerCase()))
              .map((val) => {
                const currentAllowed = sheet.activeFilters?.[openFilterCol.colLetter] ?? filterUniqueValues;
                const checked = currentAllowed.includes(val);
                return (
                  <label key={val || '(blank)'} className="flex items-center gap-2 px-1 py-0.5 rounded hover:bg-[var(--accent)] cursor-pointer">
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={(e) => {
                        const base = sheet.activeFilters?.[openFilterCol.colLetter] ?? [...filterUniqueValues];
                        const next = e.target.checked ? Array.from(new Set([...base, val])) : base.filter((x) => x !== val);
                        onSetCellFilter(openFilterCol.colLetter, next.length === filterUniqueValues.length ? null : next);
                      }}
                      className="accent-[var(--primary)]"
                    />
                    <span className="truncate">{val || '(Blanks)'}</span>
                  </label>
                );
              })}
          </div>
        </div>
      )}

      {/* Right-Click Context Menu (Column Header, Row Header, or Grid Cell) */}
      {contextMenu && (
        <div
          style={{
            position: 'fixed',
            left: Math.min(window.innerWidth - 230, Math.max(8, contextMenu.x)),
            top: Math.min(window.innerHeight - 400, Math.max(8, contextMenu.y)),
          }}
          onClick={(e) => e.stopPropagation()}
          className="z-50 w-56 rounded-xl border border-[var(--border)] bg-[var(--surface)] p-1.5 shadow-2xl text-xs text-[var(--text)]"
        >
          <button type="button" onClick={() => { onCut(); setContextMenu(null); }} className="flex w-full items-center gap-2 rounded-md px-2.5 py-1.5 hover:bg-[var(--accent)] cursor-pointer">
            <Scissors className="h-3.5 w-3.5" /> <span>Cut</span> <span className="ml-auto text-[10px] text-[var(--text-muted)]">Ctrl+X</span>
          </button>
          <button type="button" onClick={() => { onCopy(); setContextMenu(null); }} className="flex w-full items-center gap-2 rounded-md px-2.5 py-1.5 hover:bg-[var(--accent)] cursor-pointer">
            <Copy className="h-3.5 w-3.5" /> <span>Copy</span> <span className="ml-auto text-[10px] text-[var(--text-muted)]">Ctrl+C</span>
          </button>
          <button type="button" onClick={() => { onPaste('all'); setContextMenu(null); }} className="flex w-full items-center gap-2 rounded-md px-2.5 py-1.5 hover:bg-[var(--accent)] cursor-pointer">
            <ClipboardPaste className="h-3.5 w-3.5 text-[var(--primary)]" /> <span>Paste</span> <span className="ml-auto text-[10px] text-[var(--text-muted)]">Ctrl+V</span>
          </button>
          <button type="button" onClick={() => { onPaste('values'); setContextMenu(null); }} className="flex w-full items-center gap-2 rounded-md px-2.5 py-1.5 hover:bg-[var(--accent)] cursor-pointer">
            <ClipboardPaste className="h-3.5 w-3.5" /> <span>Paste Values Only</span>
          </button>

          <div className="my-1 border-t border-[var(--border)]" />

          {contextMenu.kind === 'col' ? (
            <>
              <button type="button" onClick={() => { onInsertColAt(contextMenu.coord.col); setContextMenu(null); }} className="flex w-full items-center gap-2 rounded-md px-2.5 py-1.5 hover:bg-[var(--accent)] cursor-pointer">
                <Plus className="h-3.5 w-3.5 text-emerald-600" /> <span>Insert Column Left</span>
              </button>
              <button type="button" onClick={() => { onDeleteColAt(contextMenu.coord.col); setContextMenu(null); }} className="flex w-full items-center gap-2 rounded-md px-2.5 py-1.5 text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/30 cursor-pointer">
                <Trash2 className="h-3.5 w-3.5" /> <span>Delete Column</span>
              </button>
              <div className="my-1 border-t border-[var(--border)]" />
              {onPromptColWidth && (
                <button type="button" onClick={() => { onPromptColWidth(); setContextMenu(null); }} className="flex w-full items-center gap-2 rounded-md px-2.5 py-1.5 hover:bg-[var(--accent)] cursor-pointer">
                  <SlidersHorizontal className="h-3.5 w-3.5" /> <span>Column Width...</span>
                </button>
              )}
              <button type="button" onClick={() => { onAutoFitCol(colIndexToLetter(contextMenu.coord.col)); setContextMenu(null); }} className="flex w-full items-center gap-2 rounded-md px-2.5 py-1.5 hover:bg-[var(--accent)] cursor-pointer">
                <SlidersHorizontal className="h-3.5 w-3.5 text-[var(--primary)]" /> <span>AutoFit Column Width</span>
              </button>
              {onHideSelection && (
                <>
                  <button type="button" onClick={() => { onHideSelection('col', true); setContextMenu(null); }} className="flex w-full items-center gap-2 rounded-md px-2.5 py-1.5 hover:bg-[var(--accent)] cursor-pointer">
                    <Eraser className="h-3.5 w-3.5" /> <span>Hide Column</span>
                  </button>
                  <button type="button" onClick={() => { onHideSelection('col', false); setContextMenu(null); }} className="flex w-full items-center gap-2 rounded-md px-2.5 py-1.5 hover:bg-[var(--accent)] cursor-pointer">
                    <Plus className="h-3.5 w-3.5" /> <span>Unhide All Columns</span>
                  </button>
                </>
              )}
              <div className="my-1 border-t border-[var(--border)]" />
              <button type="button" onClick={() => { onQuickSortCol(contextMenu.coord.col, 'asc'); setContextMenu(null); }} className="flex w-full items-center gap-2 rounded-md px-2.5 py-1.5 hover:bg-[var(--accent)] cursor-pointer">
                <ArrowDownAZ className="h-3.5 w-3.5" /> <span>Sort A → Z</span>
              </button>
              <button type="button" onClick={() => { onQuickSortCol(contextMenu.coord.col, 'desc'); setContextMenu(null); }} className="flex w-full items-center gap-2 rounded-md px-2.5 py-1.5 hover:bg-[var(--accent)] cursor-pointer">
                <ArrowUpZA className="h-3.5 w-3.5" /> <span>Sort Z → A</span>
              </button>
              {onToggleAutoFilter && (
                <button type="button" onClick={() => { onToggleAutoFilter(); setContextMenu(null); }} className="flex w-full items-center gap-2 rounded-md px-2.5 py-1.5 hover:bg-[var(--accent)] cursor-pointer">
                  <Filter className="h-3.5 w-3.5 text-[var(--primary)]" /> <span>{sheet.autoFilterRange ? 'Turn Off Filter' : 'Filter Header Row'}</span>
                </button>
              )}
              <button type="button" onClick={() => { onClearContents(); setContextMenu(null); }} className="flex w-full items-center gap-2 rounded-md px-2.5 py-1.5 hover:bg-[var(--accent)] cursor-pointer">
                <Eraser className="h-3.5 w-3.5" /> <span>Clear Column Contents</span>
              </button>
            </>
          ) : contextMenu.kind === 'row' ? (
            <>
              <button type="button" onClick={() => { onInsertRowAt(contextMenu.coord.row); setContextMenu(null); }} className="flex w-full items-center gap-2 rounded-md px-2.5 py-1.5 hover:bg-[var(--accent)] cursor-pointer">
                <Plus className="h-3.5 w-3.5 text-emerald-600" /> <span>Insert Row Above</span>
              </button>
              <button type="button" onClick={() => { onDeleteRowAt(contextMenu.coord.row); setContextMenu(null); }} className="flex w-full items-center gap-2 rounded-md px-2.5 py-1.5 text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/30 cursor-pointer">
                <Trash2 className="h-3.5 w-3.5" /> <span>Delete Row</span>
              </button>
              <div className="my-1 border-t border-[var(--border)]" />
              {onPromptRowHeight && (
                <button type="button" onClick={() => { onPromptRowHeight(); setContextMenu(null); }} className="flex w-full items-center gap-2 rounded-md px-2.5 py-1.5 hover:bg-[var(--accent)] cursor-pointer">
                  <SlidersHorizontal className="h-3.5 w-3.5" /> <span>Row Height...</span>
                </button>
              )}
              {onAutoFitRow && (
                <button type="button" onClick={() => { onAutoFitRow(); setContextMenu(null); }} className="flex w-full items-center gap-2 rounded-md px-2.5 py-1.5 hover:bg-[var(--accent)] cursor-pointer">
                  <SlidersHorizontal className="h-3.5 w-3.5 text-[var(--primary)]" /> <span>AutoFit Row Height</span>
                </button>
              )}
              {onHideSelection && (
                <>
                  <button type="button" onClick={() => { onHideSelection('row', true); setContextMenu(null); }} className="flex w-full items-center gap-2 rounded-md px-2.5 py-1.5 hover:bg-[var(--accent)] cursor-pointer">
                    <Eraser className="h-3.5 w-3.5" /> <span>Hide Row</span>
                  </button>
                  <button type="button" onClick={() => { onHideSelection('row', false); setContextMenu(null); }} className="flex w-full items-center gap-2 rounded-md px-2.5 py-1.5 hover:bg-[var(--accent)] cursor-pointer">
                    <Plus className="h-3.5 w-3.5" /> <span>Unhide All Rows</span>
                  </button>
                </>
              )}
              <div className="my-1 border-t border-[var(--border)]" />
              <button type="button" onClick={() => { onClearContents(); setContextMenu(null); }} className="flex w-full items-center gap-2 rounded-md px-2.5 py-1.5 hover:bg-[var(--accent)] cursor-pointer">
                <Eraser className="h-3.5 w-3.5" /> <span>Clear Row Contents</span>
              </button>
            </>
          ) : (
            <>
              <button type="button" onClick={() => { onInsertRowAt(contextMenu.coord.row); setContextMenu(null); }} className="flex w-full items-center gap-2 rounded-md px-2.5 py-1.5 hover:bg-[var(--accent)] cursor-pointer">
                <Plus className="h-3.5 w-3.5 text-emerald-600" /> <span>Insert Row Above</span>
              </button>
              <button type="button" onClick={() => { onInsertColAt(contextMenu.coord.col); setContextMenu(null); }} className="flex w-full items-center gap-2 rounded-md px-2.5 py-1.5 hover:bg-[var(--accent)] cursor-pointer">
                <Plus className="h-3.5 w-3.5 text-emerald-600" /> <span>Insert Column Left</span>
              </button>
              <button type="button" onClick={() => { onDeleteRowAt(contextMenu.coord.row); setContextMenu(null); }} className="flex w-full items-center gap-2 rounded-md px-2.5 py-1.5 text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/30 cursor-pointer">
                <Trash2 className="h-3.5 w-3.5" /> <span>Delete Row</span>
              </button>
              <button type="button" onClick={() => { onDeleteColAt(contextMenu.coord.col); setContextMenu(null); }} className="flex w-full items-center gap-2 rounded-md px-2.5 py-1.5 text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/30 cursor-pointer">
                <Trash2 className="h-3.5 w-3.5" /> <span>Delete Column</span>
              </button>

              <div className="my-1 border-t border-[var(--border)]" />

              <button type="button" onClick={() => { onMergeToggle(); setContextMenu(null); }} className="flex w-full items-center gap-2 rounded-md px-2.5 py-1.5 hover:bg-[var(--accent)] cursor-pointer">
                <Combine className="h-3.5 w-3.5 text-[var(--primary)]" /> <span>Merge / Unmerge Cells</span>
              </button>
              <button type="button" onClick={() => { onOpenFormatCells(); setContextMenu(null); }} className="flex w-full items-center gap-2 rounded-md px-2.5 py-1.5 hover:bg-[var(--accent)] cursor-pointer">
                <SlidersHorizontal className="h-3.5 w-3.5" /> <span>Format Cells...</span>
              </button>
              {onOpenInsertImage && (
                <button type="button" onClick={() => { onOpenInsertImage(); setContextMenu(null); }} className="flex w-full items-center gap-2 rounded-md px-2.5 py-1.5 hover:bg-[var(--accent)] cursor-pointer">
                  <ImageIcon className="h-3.5 w-3.5 text-[var(--primary)]" /> <span>Insert Image in Cell...</span>
                </button>
              )}
              <button type="button" onClick={() => { onInsertComment(); setContextMenu(null); }} className="flex w-full items-center gap-2 rounded-md px-2.5 py-1.5 hover:bg-[var(--accent)] cursor-pointer">
                <MessageSquarePlus className="h-3.5 w-3.5" /> <span>Add / Edit Note</span>
              </button>
              <button type="button" onClick={() => { onOpenDataValidation(); setContextMenu(null); }} className="flex w-full items-center gap-2 rounded-md px-2.5 py-1.5 hover:bg-[var(--accent)] cursor-pointer">
                <CheckSquare className="h-3.5 w-3.5" /> <span>Data Validation...</span>
              </button>
              {sheet.autoFilterRange && sheet.activeFilters && Object.keys(sheet.activeFilters).length > 0 && onClearFilters && (
                <button type="button" onClick={() => { onClearFilters(); setContextMenu(null); }} className="flex w-full items-center gap-2 rounded-md px-2.5 py-1.5 hover:bg-[var(--accent)] cursor-pointer">
                  <Filter className="h-3.5 w-3.5" /> <span>Clear Filters</span>
                </button>
              )}
              <button type="button" onClick={() => { onClearContents(); setContextMenu(null); }} className="flex w-full items-center gap-2 rounded-md px-2.5 py-1.5 hover:bg-[var(--accent)] cursor-pointer">
                <Eraser className="h-3.5 w-3.5" /> <span>Clear Contents</span>
              </button>
            </>
          )}
        </div>
      )}
    </div>
  );
}

function CellSparkline({
  sparkline,
  sheet,
  evaluatedMap,
  width,
  height,
}: {
  sparkline: NonNullable<CellData['sparkline']>;
  sheet: SheetData;
  evaluatedMap: Map<string, string>;
  width: number;
  height: number;
}) {
  const values = useMemo(() => {
    const r = parseRange(sparkline.range);
    if (!r) return [];
    return expandRangeCoords(r, 200)
      .map((c) => {
        const raw = evaluatedMap.get(`${sheet.id}::${c}`) ?? sheet.cells[c]?.value ?? '';
        return extractNumericValue(raw);
      })
      .filter((v): v is number => v !== null);
  }, [sparkline.range, sheet.id, sheet.cells, evaluatedMap]);

  if (values.length === 0) return <span className="text-[10px] text-[var(--text-muted)]">No data</span>;

  const min = Math.min(...values, 0);
  const max = Math.max(...values, 0);
  const span = max - min || 1;
  const pad = 2;
  const w = Math.max(24, width);
  const h = Math.max(14, height);
  const color = sparkline.color || '#245C45';

  if (sparkline.type === 'bar' || sparkline.type === 'winloss') {
    const bw = Math.max(2, (w - pad * 2) / values.length - 1.5);
    const zeroY = h - pad - ((0 - min) / span) * (h - pad * 2);
    return (
      <svg width={w} height={h} className="block overflow-visible">
        {values.map((v, idx) => {
          const x = pad + idx * (bw + 1.5);
          if (sparkline.type === 'winloss') {
            const isWin = v >= 0;
            const barH = (h - pad * 2) * 0.42;
            const y = isWin ? pad : h / 2 + 1;
            return <rect key={idx} x={x} y={y} width={bw} height={barH} rx={1} fill={isWin ? '#10B981' : '#EF4444'} />;
          }
          const valY = h - pad - ((v - min) / span) * (h - pad * 2);
          const y = Math.min(valY, zeroY);
          const bh = Math.max(2, Math.abs(zeroY - valY));
          return <rect key={idx} x={x} y={y} width={bw} height={bh} rx={1} fill={v < 0 ? '#EF4444' : color} />;
        })}
      </svg>
    );
  }

  const minV = Math.min(...values);
  const maxV = Math.max(...values);
  const vSpan = maxV - minV || 1;
  const pts = values
    .map((v, idx) => {
      const x = pad + (values.length === 1 ? (w - pad * 2) / 2 : (idx / (values.length - 1)) * (w - pad * 2));
      const y = h - pad - ((v - minV) / vSpan) * (h - pad * 2);
      return `${x.toFixed(1)},${y.toFixed(1)}`;
    })
    .join(' ');

  return (
    <svg width={w} height={h} className="block overflow-visible">
      <polyline fill="none" stroke={color} strokeWidth={1.6} strokeLinejoin="round" strokeLinecap="round" points={pts} />
    </svg>
  );
}
