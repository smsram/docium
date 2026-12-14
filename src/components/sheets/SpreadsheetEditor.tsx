'use client';

import React, { useState, useMemo, useCallback, useEffect, useRef } from 'react';
import { Minimize2 } from 'lucide-react';
import { useShallow } from 'zustand/react/shallow';
import { useWorkspaceStore } from '@/lib/store';
import { WorkspaceAI } from '@/components/workspace/WorkspaceAI';
import { CellData, ConditionalFormat, EditorActionResult, SheetChart, SheetData, SheetVersionSnapshot } from '@/lib/types';
import { sheetRegistry } from '@/lib/sheets/sheetRegistry';
import { WorkspaceImagePickerModal } from '@/components/editor/modals/WorkspaceImagePickerModal';
import { InputDialog } from '@/components/ui/InputDialog';
import { showAppAlert } from '@/components/ui/AppDialog';
import {
  CellCoord,
  CellRange,
  colIndexToLetter,
  colLetterToIndex,
  expandRangeCoords,
  formatCoord,
  formatRange,
  generateAutoFillValue,
  normalizeRange,
  parseCoord,
  parseRange,
  rangeToTsv,
  shiftFormulaReferences,
} from '@/lib/sheets/cellUtils';
import { evaluateWorkbook } from '@/lib/sheets/formulaEngine';
import { extractNumericValue, formatCellValue } from '@/lib/sheets/numberFormat';
import { countWrappedLines, measureTextWidth, type MeasureTextOptions } from '@/lib/sheets/textMeasure';
import {
  exportSheetToCsv,
  exportWorkbookToHtml,
  exportWorkbookToXlsx,
  importSpreadsheetFile,
} from '@/lib/sheets/xlsxCodec';
import { printSpreadsheet } from '@/lib/sheets/printSheet';
import { preloadPopularGoogleFonts, resolveFontFamilyValue } from '@/lib/editor/fontCatalog';
import { SpreadsheetTopBar } from './SpreadsheetTopBar';
import { BorderPreset, CellStylePreset, SpreadsheetRibbon } from './SpreadsheetRibbon';
import { FormulaBar } from './FormulaBar';
import { SpreadsheetGrid } from './SpreadsheetGrid';
import { SheetTabsBar } from './SheetTabsBar';
import { SelectionAggregates, SpreadsheetStatusBar } from './SpreadsheetStatusBar';
import {
  ConditionalFormatModal,
  CustomSortModal,
  DataValidationModal,
  FindReplaceModal,
  FormatCellsModal,
  InsertFunctionModal,
  NameManagerModal,
  SheetVersionHistoryModal,
  WorkbookStatsModal,
} from './modals/SpreadsheetModals';
import {
  CellCommentModal,
  CellHyperlinkModal,
  GoalSeekModal,
  GoToModal,
  RemoveDuplicatesModal,
  SheetChartBuilderModal,
  SparklineModal,
  TextToColumnsModal,
} from './modals/DataToolsModals';

interface SpreadsheetEditorProps {
  sheetDocId: string;
  showBackToHome?: boolean;
}

interface InternalClipboard {
  mode: 'copy' | 'cut';
  origin: CellCoord;
  rows: (CellData | undefined)[][];
}

export function SpreadsheetEditor({ sheetDocId, showBackToHome = false }: SpreadsheetEditorProps) {
  const {
    doc,
    updateSpreadsheet,
    updateSheetCells,
    updateSheetData,
    addSheetTab,
    renameSheetTab,
    deleteSheetTab,
    duplicateSheetTab,
    reorderSheetTab,
    setSheetTabColor,
    replaceWorkbookSheets,
    toggleStar,
    getAiPanelState,
    updateAiPanelState,
  } = useWorkspaceStore(
    useShallow((s) => ({
      doc: s.sheets.find((sh) => sh.id === sheetDocId) || s.sheets[0],
      updateSpreadsheet: s.updateSpreadsheet,
      updateSheetCells: s.updateSheetCells,
      updateSheetData: s.updateSheetData,
      addSheetTab: s.addSheetTab,
      renameSheetTab: s.renameSheetTab,
      deleteSheetTab: s.deleteSheetTab,
      duplicateSheetTab: s.duplicateSheetTab,
      reorderSheetTab: s.reorderSheetTab,
      setSheetTabColor: s.setSheetTabColor,
      replaceWorkbookSheets: s.replaceWorkbookSheets,
      toggleStar: s.toggleStar,
      getAiPanelState: s.getAiPanelState,
      updateAiPanelState: s.updateAiPanelState,
      panelStateForDoc: s.aiPanelState?.[sheetDocId],
    }))
  );

  const activeTabId = doc?.activeSheetId || doc?.sheets[0]?.id || 's1';
  const currentSheet = useMemo(
    () => doc?.sheets.find((s) => s.id === activeTabId) || doc?.sheets[0],
    [doc, activeTabId]
  );

  // Selection & Editing State
  const [activeCell, setActiveCell] = useState<CellCoord>({ col: 0, row: 1 });
  const [selection, setSelection] = useState<CellRange>({ start: { col: 0, row: 1 }, end: { col: 0, row: 1 } });
  const [isEditing, setIsEditing] = useState(false);
  const [editDraft, setEditDraft] = useState('');

  // UI & View State
  const [saveStatus, setSaveStatus] = useState<'saved' | 'saving' | 'error'>('saved');
  const [zoomLevel, setZoomLevel] = useState(100);
  const [showFormulaBar, setShowFormulaBar] = useState(true);
  const [showFormulas, setShowFormulas] = useState(false);
  const [isFocusMode, setIsFocusMode] = useState(false);
  const [traceMode, setTraceMode] = useState<'none' | 'precedents' | 'dependents'>('none');
  const [formatPainterStyle, setFormatPainterStyle] = useState<Partial<CellData> | null>(null);
  const [recalcTick, setRecalcTick] = useState(0);

  // Undo / Redo Stacks (stores snapshots of all sheets)
  const undoStackRef = useRef<SheetData[][]>([]);
  const redoStackRef = useRef<SheetData[][]>([]);
  const [historyCounters, setHistoryCounters] = useState({ undo: 0, redo: 0 });
  const clipboardRef = useRef<InternalClipboard | null>(null);

  // Modal States
  const [insertFnOpen, setInsertFnOpen] = useState(false);
  const [formatCellsOpen, setFormatCellsOpen] = useState(false);
  const [findReplaceOpen, setFindReplaceOpen] = useState(false);
  const [findStatus, setFindStatus] = useState('');
  const [condModalOpen, setCondModalOpen] = useState(false);
  const [validationModalOpen, setValidationModalOpen] = useState(false);
  const [customSortOpen, setCustomSortOpen] = useState(false);
  const [removeDupOpen, setRemoveDupOpen] = useState(false);
  const [textToColsOpen, setTextToColsOpen] = useState(false);
  const [nameManagerOpen, setNameManagerOpen] = useState(false);
  const [versionHistoryOpen, setVersionHistoryOpen] = useState(false);
  const [statsModalOpen, setStatsModalOpen] = useState(false);
  const [commentModalOpen, setCommentModalOpen] = useState(false);
  const [hyperlinkModalOpen, setHyperlinkModalOpen] = useState(false);
  const [workspaceImagePickerOpen, setWorkspaceImagePickerOpen] = useState(false);
  const [imageUrlModalOpen, setImageUrlModalOpen] = useState(false);
  const [sparklineModalState, setSparklineModalState] = useState<{ open: boolean; type: 'line' | 'bar' | 'winloss' }>({
    open: false,
    type: 'line',
  });
  const [goalSeekOpen, setGoalSeekOpen] = useState(false);
  const [goToOpen, setGoToOpen] = useState(false);
  const [chartBuilderState, setChartBuilderState] = useState<{ open: boolean; type: SheetChart['type'] }>({
    open: false,
    type: 'column',
  });

  const pulseTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const lastHistoryAtRef = useRef<number>(0);

  // Zustand stores immutable sheet snapshots on every mutation, so O(1) structural snapshot sharing
  // is 100% safe and eliminates synchronous multi-MB structuredClone freezes during Undo/Redo.
  const cloneSheetsSafe = (list: SheetData[]): SheetData[] => [...list];

  const pushUndoSnapshot = useCallback(() => {
    const liveDoc = useWorkspaceStore.getState().sheets.find((s) => s.id === sheetDocId) || doc;
    if (!liveDoc) return;
    undoStackRef.current.push(cloneSheetsSafe(liveDoc.sheets));
    if (undoStackRef.current.length > 50) undoStackRef.current.shift();
    redoStackRef.current = [];
    setHistoryCounters({ undo: undoStackRef.current.length, redo: 0 });
  }, [sheetDocId, doc]);

  const pulseSaved = useCallback(() => {
    if (pulseTimerRef.current) clearTimeout(pulseTimerRef.current);
    setSaveStatus('saving');
    pulseTimerRef.current = setTimeout(() => {
      pulseTimerRef.current = null;
      setSaveStatus('saved');
    }, 180);
  }, []);

  useEffect(() => {
    return () => {
      if (pulseTimerRef.current) clearTimeout(pulseTimerRef.current);
    };
  }, []);

  const handleUndo = useCallback(() => {
    const now = performance.now();
    if (now - lastHistoryAtRef.current < 40) return;
    lastHistoryAtRef.current = now;

    if (undoStackRef.current.length === 0) return;
    const liveDoc = useWorkspaceStore.getState().sheets.find((s) => s.id === sheetDocId) || doc;
    if (!liveDoc) return;

    const prev = undoStackRef.current.pop()!;
    redoStackRef.current.push(cloneSheetsSafe(liveDoc.sheets));
    if (redoStackRef.current.length > 50) redoStackRef.current.shift();
    const safeActiveId = prev.some((s) => s.id === liveDoc.activeSheetId) ? liveDoc.activeSheetId : prev[0]?.id;
    replaceWorkbookSheets(liveDoc.id, prev, safeActiveId);
    setHistoryCounters({ undo: undoStackRef.current.length, redo: redoStackRef.current.length });
    pulseSaved();
  }, [sheetDocId, doc, replaceWorkbookSheets, pulseSaved]);

  const handleRedo = useCallback(() => {
    const now = performance.now();
    if (now - lastHistoryAtRef.current < 40) return;
    lastHistoryAtRef.current = now;

    if (redoStackRef.current.length === 0) return;
    const liveDoc = useWorkspaceStore.getState().sheets.find((s) => s.id === sheetDocId) || doc;
    if (!liveDoc) return;

    const next = redoStackRef.current.pop()!;
    undoStackRef.current.push(cloneSheetsSafe(liveDoc.sheets));
    if (undoStackRef.current.length > 50) undoStackRef.current.shift();
    const safeActiveId = next.some((s) => s.id === liveDoc.activeSheetId) ? liveDoc.activeSheetId : next[0]?.id;
    replaceWorkbookSheets(liveDoc.id, next, safeActiveId);
    setHistoryCounters({ undo: undoStackRef.current.length, redo: redoStackRef.current.length });
    pulseSaved();
  }, [sheetDocId, doc, replaceWorkbookSheets, pulseSaved]);

  // Evaluate entire workbook formulas
  const evaluatedMap = useMemo(() => {
    if (!doc) return new Map<string, string>();
    const mergedNamed = { ...(doc.namedRanges || {}), ...(currentSheet?.namedRanges || {}) };
    return evaluateWorkbook({
      sheets: doc.sheets,
      activeSheetId: activeTabId,
      namedRanges: mergedNamed,
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [doc?.sheets, activeTabId, doc?.namedRanges, recalcTick]);

  const activeCoordStr = formatCoord(activeCell.col, activeCell.row);
  const activeCellData = currentSheet?.cells[activeCoordStr];
  const normSelection = useMemo(() => normalizeRange(selection.start, selection.end), [selection]);
  const selectionRefStr = useMemo(() => formatRange(normSelection), [normSelection]);
  const selectedCoords = useMemo(() => expandRangeCoords(normSelection, 10000), [normSelection]);

  // Status Bar Live Selection Aggregates
  const aggregates: SelectionAggregates = useMemo(() => {
    if (!currentSheet) return { count: 0, numCount: 0, sum: 0, average: 0, min: 0, max: 0 };
    let count = 0;
    let numCount = 0;
    let sum = 0;
    let min = Infinity;
    let max = -Infinity;
    for (const c of selectedCoords.slice(0, 2500)) {
      const raw = currentSheet.cells[c]?.value;
      if (raw === undefined || raw === '') continue;
      count++;
      const evalVal = evaluatedMap.get(`${currentSheet.id}::${c}`) ?? raw;
      const num = extractNumericValue(evalVal);
      if (num !== null) {
        numCount++;
        sum += num;
        if (num < min) min = num;
        if (num > max) max = num;
      }
    }
    return {
      count,
      numCount,
      sum,
      average: numCount > 0 ? sum / numCount : 0,
      min: numCount > 0 ? min : 0,
      max: numCount > 0 ? max : 0,
    };
  }, [currentSheet, selectedCoords, evaluatedMap]);

  const isSheetWritable = useCallback(
    (coordStr?: string) => {
      if (!currentSheet?.protected) return true;
      if (coordStr && currentSheet.cells[coordStr]?.locked === false) return true;
      return false;
    },
    [currentSheet]
  );

  // Selection Handlers
  const handleSelectCell = useCallback(
    (coord: CellCoord, extend = false) => {
      if (formatPainterStyle && currentSheet && !extend) {
        pushUndoSnapshot();
        const patch: Record<string, Partial<CellData>> = {};
        patch[formatCoord(coord.col, coord.row)] = formatPainterStyle;
        updateSheetCells(doc.id, currentSheet.id, patch);
        setFormatPainterStyle(null);
        pulseSaved();
      }
      if (extend) {
        setSelection((prev) => ({ start: prev.start, end: coord }));
      } else {
        setActiveCell(coord);
        setSelection({ start: coord, end: coord });
      }
      setIsEditing(false);
    },
    [formatPainterStyle, currentSheet, doc?.id, pushUndoSnapshot, updateSheetCells, pulseSaved]
  );

  const handleSelectRange = useCallback(
    (range: CellRange, anchor?: CellCoord) => {
      if (anchor) setActiveCell(anchor);
      setSelection(range);
      setIsEditing(false);
    },
    []
  );

  const handleStartEdit = useCallback(
    (initialChar?: string) => {
      if (!currentSheet || !isSheetWritable(activeCoordStr)) return;
      const curRaw = currentSheet.cells[activeCoordStr]?.value || '';
      setEditDraft(initialChar !== undefined ? initialChar : curRaw);
      setIsEditing(true);
    },
    [currentSheet, activeCoordStr, isSheetWritable]
  );

  const handleCommitEdit = useCallback(
    (moveDir: 'down' | 'up' | 'right' | 'left' | 'none' = 'down') => {
      if (!doc || !currentSheet || !isEditing) return;
      const existingRaw = currentSheet.cells[activeCoordStr]?.value || '';
      if (editDraft !== existingRaw) {
        // Check Data Validation if non-empty
        const dv = currentSheet.cells[activeCoordStr]?.dataValidation;
        if (dv && editDraft !== '') {
          if (dv.type === 'number') {
            const n = Number(editDraft);
            if (!Number.isFinite(n) || (dv.min !== undefined && n < dv.min) || (dv.max !== undefined && n > dv.max)) {
              void showAppAlert(
                `Value must be a number between ${dv.min ?? '-∞'} and ${dv.max ?? '∞'}.`,
                { title: 'Data Validation Error', tone: 'warning' }
              );
              return;
            }
          } else if (dv.type === 'text') {
            if ((dv.min !== undefined && editDraft.length < dv.min) || (dv.max !== undefined && editDraft.length > dv.max)) {
              void showAppAlert(
                `Text length must be between ${dv.min ?? 0} and ${dv.max ?? '∞'}.`,
                { title: 'Data Validation Error', tone: 'warning' }
              );
              return;
            }
          }
        }
        pushUndoSnapshot();
        updateSheetCells(doc.id, currentSheet.id, { [activeCoordStr]: { value: editDraft } });
        pulseSaved();
      }
      setIsEditing(false);

      if (moveDir !== 'none') {
        const next: CellCoord = {
          col: Math.max(0, Math.min((currentSheet.colCount || 26) - 1, activeCell.col + (moveDir === 'right' ? 1 : moveDir === 'left' ? -1 : 0))),
          row: Math.max(1, Math.min(currentSheet.rowCount || 100, activeCell.row + (moveDir === 'down' ? 1 : moveDir === 'up' ? -1 : 0))),
        };
        setActiveCell(next);
        setSelection({ start: next, end: next });
      }
    },
    [doc, currentSheet, isEditing, activeCoordStr, editDraft, activeCell, pushUndoSnapshot, updateSheetCells, pulseSaved]
  );

  const handleCancelEdit = useCallback(() => {
    setIsEditing(false);
    setEditDraft(activeCellData?.value || '');
  }, [activeCellData]);

  // Apply style patch to whole selection
  const handleUpdateSelectionStyle = useCallback(
    (patch: Partial<CellData>) => {
      if (!doc || !currentSheet || currentSheet.protected) return;
      pushUndoSnapshot();
      const updates: Record<string, Partial<CellData>> = {};
      for (const coord of selectedCoords) {
        updates[coord] = patch;
      }
      updateSheetCells(doc.id, currentSheet.id, updates);
      pulseSaved();
    },
    [doc, currentSheet, selectedCoords, pushUndoSnapshot, updateSheetCells, pulseSaved]
  );

  const handleAdjustFontSize = (delta: number) => {
    const cur = activeCellData?.fontSize || 11;
    handleUpdateSelectionStyle({ fontSize: Math.max(8, Math.min(72, cur + delta)) });
  };

  const handleAdjustDecimals = (delta: number) => {
    const cur = activeCellData?.decimalPlaces ?? (activeCellData?.format === 'number2' || activeCellData?.format === 'currency2' ? 2 : 0);
    const next = Math.max(0, Math.min(10, cur + delta));
    handleUpdateSelectionStyle({
      decimalPlaces: next,
      format: activeCellData?.format && activeCellData.format !== 'general' ? activeCellData.format : 'number',
    });
  };

  // Borders
  const handleApplyBorder = (preset: BorderPreset, color = '#171C19') => {
    if (!doc || !currentSheet || currentSheet.protected) return;
    pushUndoSnapshot();
    const updates: Record<string, Partial<CellData>> = {};
    const thin = { style: 'thin' as const, color };
    const thick = { style: 'thick' as const, color };
    const dbl = { style: 'double' as const, color };
    const none = { style: 'none' as const };

    for (let r = normSelection.start.row; r <= normSelection.end.row; r++) {
      for (let c = normSelection.start.col; c <= normSelection.end.col; c++) {
        const coord = formatCoord(c, r);
        const patch: Partial<CellData> = {};
        if (preset === 'none') {
          patch.borderTop = none; patch.borderBottom = none; patch.borderLeft = none; patch.borderRight = none;
        } else if (preset === 'all') {
          patch.borderTop = thin; patch.borderBottom = thin; patch.borderLeft = thin; patch.borderRight = thin;
        } else if (preset === 'outside' || preset === 'thick_outside') {
          const b = preset === 'thick_outside' ? thick : thin;
          if (r === normSelection.start.row) patch.borderTop = b;
          if (r === normSelection.end.row) patch.borderBottom = b;
          if (c === normSelection.start.col) patch.borderLeft = b;
          if (c === normSelection.end.col) patch.borderRight = b;
        } else if (preset === 'bottom' && r === normSelection.end.row) patch.borderBottom = thin;
        else if (preset === 'top' && r === normSelection.start.row) patch.borderTop = thin;
        else if (preset === 'left' && c === normSelection.start.col) patch.borderLeft = thin;
        else if (preset === 'right' && c === normSelection.end.col) patch.borderRight = thin;
        else if (preset === 'double_bottom' && r === normSelection.end.row) patch.borderBottom = dbl;

        if (Object.keys(patch).length > 0) updates[coord] = patch;
      }
    }
    updateSheetCells(doc.id, currentSheet.id, updates);
    pulseSaved();
  };

  // Cell Style Presets & Format as Table
  const handleApplyCellStylePreset = (preset: CellStylePreset) => {
    const map: Record<CellStylePreset, Partial<CellData>> = {
      normal: { bold: false, italic: false, underline: false, strikethrough: false, fontFamily: undefined, fontSize: 11, color: undefined, bg: undefined, borderTop: undefined, borderBottom: undefined, borderLeft: undefined, borderRight: undefined },
      good: { bg: '#DCFCE7', color: '#166534' },
      bad: { bg: '#FEE2E2', color: '#991B1B' },
      neutral: { bg: '#FEF3C7', color: '#92400E' },
      heading1: { bold: true, fontSize: 15, color: '#245C45', borderBottom: { style: 'thick', color: '#245C45' } },
      heading2: { bold: true, fontSize: 13, color: '#398568', borderBottom: { style: 'medium', color: '#398568' } },
      total: { bold: true, borderTop: { style: 'thin', color: '#171C19' }, borderBottom: { style: 'double', color: '#171C19' } },
      accent: { bold: true, bg: '#245C45', color: '#FFFFFF' },
    };
    handleUpdateSelectionStyle(map[preset]);
  };

  const handleFormatAsTable = () => {
    if (!doc || !currentSheet || currentSheet.protected) return;
    pushUndoSnapshot();
    const updates: Record<string, Partial<CellData>> = {};
    for (let r = normSelection.start.row; r <= normSelection.end.row; r++) {
      const isHeader = r === normSelection.start.row;
      const isAlt = (r - normSelection.start.row) % 2 === 1;
      for (let c = normSelection.start.col; c <= normSelection.end.col; c++) {
        const coord = formatCoord(c, r);
        updates[coord] = isHeader
          ? { bold: true, bg: '#245C45', color: '#FFFFFF', borderBottom: { style: 'medium', color: '#171C19' } }
          : {
              bg: isAlt ? '#F3F7F5' : '#FFFFFF',
              borderBottom: { style: 'thin', color: '#E2E8F0' },
              borderLeft: { style: 'thin', color: '#E2E8F0' },
              borderRight: { style: 'thin', color: '#E2E8F0' },
            };
      }
    }
    updateSheetCells(doc.id, currentSheet.id, updates);
    updateSheetData(doc.id, currentSheet.id, { autoFilterRange: formatRange(normSelection) });
    pulseSaved();
  };

  // Merge / Unmerge
  const handleMergeCells = (mode: 'merge_center' | 'merge_across' | 'merge_all' | 'unmerge') => {
    if (!doc || !currentSheet || currentSheet.protected) return;
    pushUndoSnapshot();
    const existing = currentSheet.mergedRanges || [];
    const targetStr = formatRange(normSelection);

    if (mode === 'unmerge') {
      const filtered = existing.filter((m) => {
        const mr = parseRange(m);
        if (!mr) return true;
        return !(
          mr.start.col <= normSelection.end.col &&
          mr.end.col >= normSelection.start.col &&
          mr.start.row <= normSelection.end.row &&
          mr.end.row >= normSelection.start.row
        );
      });
      updateSheetData(doc.id, currentSheet.id, { mergedRanges: filtered });
      return;
    }

    if (normSelection.start.col === normSelection.end.col && normSelection.start.row === normSelection.end.row) return;

    const toAdd: string[] = [];
    if (mode === 'merge_across') {
      for (let r = normSelection.start.row; r <= normSelection.end.row; r++) {
        toAdd.push(`${formatCoord(normSelection.start.col, r)}:${formatCoord(normSelection.end.col, r)}`);
      }
    } else {
      toAdd.push(targetStr);
    }

    // Filter overlapping merges first
    const cleaned = existing.filter((m) => {
      const mr = parseRange(m);
      if (!mr) return true;
      return !(
        mr.start.col <= normSelection.end.col &&
        mr.end.col >= normSelection.start.col &&
        mr.start.row <= normSelection.end.row &&
        mr.end.row >= normSelection.start.row
      );
    });

    updateSheetData(doc.id, currentSheet.id, { mergedRanges: [...cleaned, ...toAdd] });
    if (mode === 'merge_center') {
      updateSheetCells(doc.id, currentSheet.id, {
        [formatCoord(normSelection.start.col, normSelection.start.row)]: { align: 'center', verticalAlign: 'middle' },
      });
    }
    pulseSaved();
  };

  // Clipboard Cut / Copy / Paste
  const handleCopy = useCallback(async () => {
    if (!currentSheet) return;
    const rows: (CellData | undefined)[][] = [];
    for (let r = normSelection.start.row; r <= normSelection.end.row; r++) {
      const rowArr: (CellData | undefined)[] = [];
      for (let c = normSelection.start.col; c <= normSelection.end.col; c++) {
        rowArr.push(currentSheet.cells[formatCoord(c, r)]);
      }
      rows.push(rowArr);
    }
    clipboardRef.current = { mode: 'copy', origin: normSelection.start, rows };
    const tsv = rangeToTsv(currentSheet, normSelection, (c) => evaluatedMap.get(`${currentSheet.id}::${c}`) ?? currentSheet.cells[c]?.value ?? '');
    try { await navigator.clipboard.writeText(tsv); } catch {}
  }, [currentSheet, normSelection, evaluatedMap]);

  const handleCut = useCallback(async () => {
    if (!currentSheet || currentSheet.protected) return;
    await handleCopy();
    if (clipboardRef.current) clipboardRef.current.mode = 'cut';
  }, [currentSheet, handleCopy]);

  // Paste
  const handlePaste = useCallback(
    async (mode: 'all' | 'values' | 'formats' | 'formulas' | 'transpose' = 'all') => {
      if (!doc || !currentSheet || currentSheet.protected) return;
      pushUndoSnapshot();
      const cb = clipboardRef.current;

      // Try system clipboard if user copied external TSV
      let externalText = '';
      try { externalText = await navigator.clipboard.readText(); } catch {}

      if (cb && cb.rows.length > 0) {
        const dRow = activeCell.row - cb.origin.row;
        const dCol = activeCell.col - cb.origin.col;
        const updates: Record<string, Partial<CellData> | null> = {};

        // Clear source cells if Cut
        if (cb.mode === 'cut') {
          for (let r = 0; r < cb.rows.length; r++) {
            for (let c = 0; c < cb.rows[r].length; c++) {
              updates[formatCoord(cb.origin.col + c, cb.origin.row + r)] = null;
            }
          }
          cb.mode = 'copy';
        }

        cb.rows.forEach((rowArr, rOff) => {
          rowArr.forEach((srcCell, cOff) => {
            if (!srcCell) return;
            const destCoord =
              mode === 'transpose'
                ? formatCoord(activeCell.col + rOff, activeCell.row + cOff)
                : formatCoord(activeCell.col + cOff, activeCell.row + rOff);
            if (mode === 'values') {
              const srcCoord = formatCoord(cb.origin.col + cOff, cb.origin.row + rOff);
              const val = evaluatedMap.get(`${currentSheet.id}::${srcCoord}`) ?? srcCell.value ?? '';
              updates[destCoord] = { value: val };
            } else if (mode === 'formats') {
              const { value: _omit, ...fmtOnly } = srcCell;
              updates[destCoord] = fmtOnly;
            } else if (mode === 'formulas') {
              const shiftedVal = srcCell.value?.startsWith('=')
                ? shiftFormulaReferences(srcCell.value, dCol, dRow)
                : srcCell.value;
              updates[destCoord] = { value: shiftedVal };
            } else {
              const shiftedVal = srcCell.value?.startsWith('=')
                ? shiftFormulaReferences(srcCell.value, mode === 'transpose' ? rOff : dCol, mode === 'transpose' ? cOff : dRow)
                : srcCell.value;
              updates[destCoord] = { ...srcCell, value: shiftedVal };
            }
          });
        });

        updateSheetCells(doc.id, currentSheet.id, updates);
        pulseSaved();
        return;
      }

      if (externalText) {
        const lines = externalText.replace(/\r/g, '').split('\n');
        const updates: Record<string, Partial<CellData>> = {};
        lines.forEach((line, rOff) => {
          line.split('\t').forEach((val, cOff) => {
            const dest =
              mode === 'transpose'
                ? formatCoord(activeCell.col + rOff, activeCell.row + cOff)
                : formatCoord(activeCell.col + cOff, activeCell.row + rOff);
            updates[dest] = { value: val };
          });
        });
        updateSheetCells(doc.id, currentSheet.id, updates);
        pulseSaved();
      }
    },
    [doc, currentSheet, activeCell, evaluatedMap, pushUndoSnapshot, updateSheetCells, pulseSaved]
  );

  // AutoFill Drag Handler
  const handleAutoFillRange = (targetRange: CellRange) => {
    if (!doc || !currentSheet || currentSheet.protected) return;
    pushUndoSnapshot();
    const target = normalizeRange(targetRange.start, targetRange.end);
    const updates: Record<string, Partial<CellData>> = {};

    // Vertical fill (below or above normSelection)
    if (target.end.row > normSelection.end.row || target.start.row < normSelection.start.row) {
      for (let c = normSelection.start.col; c <= normSelection.end.col; c++) {
        const seeds: (CellData | undefined)[] = [];
        for (let r = normSelection.start.row; r <= normSelection.end.row; r++) {
          seeds.push(currentSheet.cells[formatCoord(c, r)]);
        }
        const seedLen = seeds.length;
        for (let r = normSelection.end.row + 1; r <= target.end.row; r++) {
          const step = r - normSelection.end.row;
          const refRow = normSelection.start.row + ((step - 1) % seedLen);
          updates[formatCoord(c, r)] = generateAutoFillValue(seeds, step, 0, r - refRow);
        }
        for (let r = normSelection.start.row - 1; r >= target.start.row; r--) {
          const step = r - normSelection.start.row;
          updates[formatCoord(c, r)] = generateAutoFillValue(seeds, step, 0, r - normSelection.start.row);
        }
      }
    } else {
      // Horizontal fill
      for (let r = normSelection.start.row; r <= normSelection.end.row; r++) {
        const seeds: (CellData | undefined)[] = [];
        for (let c = normSelection.start.col; c <= normSelection.end.col; c++) {
          seeds.push(currentSheet.cells[formatCoord(c, r)]);
        }
        const seedLen = seeds.length;
        for (let c = normSelection.end.col + 1; c <= target.end.col; c++) {
          const step = c - normSelection.end.col;
          const refCol = normSelection.start.col + ((step - 1) % seedLen);
          updates[formatCoord(c, r)] = generateAutoFillValue(seeds, step, c - refCol, 0);
        }
        for (let c = normSelection.start.col - 1; c >= target.start.col; c--) {
          const step = c - normSelection.start.col;
          updates[formatCoord(c, r)] = generateAutoFillValue(seeds, step, c - normSelection.start.col, 0);
        }
      }
    }

    updateSheetCells(doc.id, currentSheet.id, updates);
    setSelection(target);
    pulseSaved();
  };

  // Fill Down/Right/Up/Left Ribbon/Shortcut action
  const handleFillDirection = (dir: 'down' | 'right' | 'up' | 'left') => {
    if (!doc || !currentSheet || currentSheet.protected) return;
    pushUndoSnapshot();
    const updates: Record<string, Partial<CellData>> = {};
    if (dir === 'down') {
      for (let c = normSelection.start.col; c <= normSelection.end.col; c++) {
        const src = currentSheet.cells[formatCoord(c, normSelection.start.row)];
        for (let r = normSelection.start.row + 1; r <= normSelection.end.row; r++) {
          updates[formatCoord(c, r)] = src
            ? { ...src, value: src.value?.startsWith('=') ? shiftFormulaReferences(src.value, 0, r - normSelection.start.row) : src.value }
            : { value: '' };
        }
      }
    } else if (dir === 'right') {
      for (let r = normSelection.start.row; r <= normSelection.end.row; r++) {
        const src = currentSheet.cells[formatCoord(normSelection.start.col, r)];
        for (let c = normSelection.start.col + 1; c <= normSelection.end.col; c++) {
          updates[formatCoord(c, r)] = src
            ? { ...src, value: src.value?.startsWith('=') ? shiftFormulaReferences(src.value, c - normSelection.start.col, 0) : src.value }
            : { value: '' };
        }
      }
    } else if (dir === 'up') {
      for (let c = normSelection.start.col; c <= normSelection.end.col; c++) {
        const src = currentSheet.cells[formatCoord(c, normSelection.end.row)];
        for (let r = normSelection.start.row; r < normSelection.end.row; r++) {
          updates[formatCoord(c, r)] = src
            ? { ...src, value: src.value?.startsWith('=') ? shiftFormulaReferences(src.value, 0, r - normSelection.end.row) : src.value }
            : { value: '' };
        }
      }
    } else if (dir === 'left') {
      for (let r = normSelection.start.row; r <= normSelection.end.row; r++) {
        const src = currentSheet.cells[formatCoord(normSelection.end.col, r)];
        for (let c = normSelection.start.col; c < normSelection.end.col; c++) {
          updates[formatCoord(c, r)] = src
            ? { ...src, value: src.value?.startsWith('=') ? shiftFormulaReferences(src.value, c - normSelection.end.col, 0) : src.value }
            : { value: '' };
        }
      }
    }
    updateSheetCells(doc.id, currentSheet.id, updates);
    pulseSaved();
  };

  // Clear Selection
  const handleClearSelection = useCallback(
    (mode: 'all' | 'formats' | 'contents' | 'comments' | 'hyperlinks') => {
      if (!doc || !currentSheet || currentSheet.protected) return;
      pushUndoSnapshot();
      const updates: Record<string, Partial<CellData> | null> = {};
      for (const coord of selectedCoords) {
        const existing = currentSheet.cells[coord];
        if (!existing) continue;
        if (mode === 'all') updates[coord] = null;
        else if (mode === 'contents') updates[coord] = { value: '', image: undefined, sparkline: undefined };
        else if (mode === 'comments') updates[coord] = { comment: undefined };
        else if (mode === 'hyperlinks') updates[coord] = { hyperlink: undefined };
        else if (mode === 'formats') {
          const nextCells = { ...currentSheet.cells };
          selectedCoords.forEach((sc) => {
            if (nextCells[sc]) nextCells[sc] = { value: nextCells[sc].value };
          });
          updateSheetData(doc.id, currentSheet.id, { cells: nextCells });
          pulseSaved();
          return;
        }
      }
      updateSheetCells(doc.id, currentSheet.id, updates);
      pulseSaved();
    },
    [doc, currentSheet, selectedCoords, pushUndoSnapshot, updateSheetCells, updateSheetData, pulseSaved]
  );

  // Insert / Delete Row & Column (cleanly shifts cell coordinates!)
  const handleInsertRowAt = (rowNum: number) => {
    if (!doc || !currentSheet || currentSheet.protected) return;
    pushUndoSnapshot();
    const nextCells: Record<string, CellData> = {};
    for (const [coord, cell] of Object.entries(currentSheet.cells)) {
      const p = parseCoord(coord);
      if (!p) continue;
      if (p.row >= rowNum) nextCells[formatCoord(p.col, p.row + 1)] = cell;
      else nextCells[coord] = cell;
    }
    updateSheetData(doc.id, currentSheet.id, { cells: nextCells, rowCount: (currentSheet.rowCount || 100) + 1 });
    pulseSaved();
  };

  const handleDeleteRowAt = (rowNum: number) => {
    if (!doc || !currentSheet || currentSheet.protected) return;
    pushUndoSnapshot();
    const nextCells: Record<string, CellData> = {};
    for (const [coord, cell] of Object.entries(currentSheet.cells)) {
      const p = parseCoord(coord);
      if (!p || p.row === rowNum) continue;
      if (p.row > rowNum) nextCells[formatCoord(p.col, p.row - 1)] = cell;
      else nextCells[coord] = cell;
    }
    updateSheetData(doc.id, currentSheet.id, { cells: nextCells });
    pulseSaved();
  };

  const handleInsertColAt = (colIdx: number) => {
    if (!doc || !currentSheet || currentSheet.protected) return;
    pushUndoSnapshot();
    const nextCells: Record<string, CellData> = {};
    for (const [coord, cell] of Object.entries(currentSheet.cells)) {
      const p = parseCoord(coord);
      if (!p) continue;
      if (p.col >= colIdx) nextCells[formatCoord(p.col + 1, p.row)] = cell;
      else nextCells[coord] = cell;
    }
    updateSheetData(doc.id, currentSheet.id, { cells: nextCells, colCount: (currentSheet.colCount || 26) + 1 });
    pulseSaved();
  };

  const handleDeleteColAt = (colIdx: number) => {
    if (!doc || !currentSheet || currentSheet.protected) return;
    pushUndoSnapshot();
    const nextCells: Record<string, CellData> = {};
    for (const [coord, cell] of Object.entries(currentSheet.cells)) {
      const p = parseCoord(coord);
      if (!p || p.col === colIdx) continue;
      if (p.col > colIdx) nextCells[formatCoord(p.col - 1, p.row)] = cell;
      else nextCells[coord] = cell;
    }
    updateSheetData(doc.id, currentSheet.id, { cells: nextCells });
    pulseSaved();
  };

  // AutoSum smart formula insertion
  const handleAutoSum = (fnName: 'SUM' | 'AVERAGE' | 'COUNT' | 'MAX' | 'MIN') => {
    if (!doc || !currentSheet || currentSheet.protected) return;
    pushUndoSnapshot();

    // If multi-cell range selected, place formula right below last row!
    if (normSelection.end.row > normSelection.start.row) {
      const updates: Record<string, Partial<CellData>> = {};
      for (let c = normSelection.start.col; c <= normSelection.end.col; c++) {
        const rangeStr = `${formatCoord(c, normSelection.start.row)}:${formatCoord(c, normSelection.end.row)}`;
        updates[formatCoord(c, normSelection.end.row + 1)] = {
          value: `=${fnName}(${rangeStr})`,
          bold: true,
        };
      }
      updateSheetCells(doc.id, currentSheet.id, updates);
      pulseSaved();
      return;
    }

    // Single cell: scan contiguous numeric cells directly above, else to the left
    let topRow = activeCell.row - 1;
    while (topRow >= 1 && (currentSheet.cells[formatCoord(activeCell.col, topRow)]?.value || '') !== '') {
      topRow--;
    }
    topRow++;
    if (topRow < activeCell.row) {
      const rangeStr = `${formatCoord(activeCell.col, topRow)}:${formatCoord(activeCell.col, activeCell.row - 1)}`;
      updateSheetCells(doc.id, currentSheet.id, { [activeCoordStr]: { value: `=${fnName}(${rangeStr})`, bold: true } });
      pulseSaved();
      return;
    }

    let leftCol = activeCell.col - 1;
    while (leftCol >= 0 && (currentSheet.cells[formatCoord(leftCol, activeCell.row)]?.value || '') !== '') {
      leftCol--;
    }
    leftCol++;
    if (leftCol < activeCell.col) {
      const rangeStr = `${formatCoord(leftCol, activeCell.row)}:${formatCoord(activeCell.col - 1, activeCell.row)}`;
      updateSheetCells(doc.id, currentSheet.id, { [activeCoordStr]: { value: `=${fnName}(${rangeStr})`, bold: true } });
      pulseSaved();
      return;
    }

    setEditDraft(`=${fnName}()`);
    setIsEditing(true);
  };

  // Sort logic
  const handleSortRange = (sortColIdx: number, dir: 'asc' | 'desc', hasHeader: boolean) => {
    if (!doc || !currentSheet || currentSheet.protected) return;
    pushUndoSnapshot();

    // Determine region: if single cell selected, auto-expand to contiguous data rows/cols
    let rRange = normSelection;
    if (normSelection.start.col === normSelection.end.col && normSelection.start.row === normSelection.end.row) {
      let maxR = 1;
      let maxC = 0;
      for (const coord of Object.keys(currentSheet.cells)) {
        const p = parseCoord(coord);
        if (p && (currentSheet.cells[coord]?.value ?? '') !== '') {
          maxR = Math.max(maxR, p.row);
          maxC = Math.max(maxC, p.col);
        }
      }
      rRange = { start: { col: 0, row: 1 }, end: { col: maxC, row: maxR } };
    }

    const startDataRow = hasHeader && rRange.end.row > rRange.start.row ? rRange.start.row + 1 : rRange.start.row;
    const rowsData: { sortKey: string; cells: (CellData | undefined)[] }[] = [];

    for (let r = startDataRow; r <= rRange.end.row; r++) {
      const rowCells: (CellData | undefined)[] = [];
      for (let c = rRange.start.col; c <= rRange.end.col; c++) {
        rowCells.push(currentSheet.cells[formatCoord(c, r)]);
      }
      const keyCoord = formatCoord(sortColIdx, r);
      const sortKey = evaluatedMap.get(`${currentSheet.id}::${keyCoord}`) ?? currentSheet.cells[keyCoord]?.value ?? '';
      rowsData.push({ sortKey, cells: rowCells });
    }

    rowsData.sort((a, b) => {
      const na = extractNumericValue(a.sortKey);
      const nb = extractNumericValue(b.sortKey);
      if (na !== null && nb !== null) return dir === 'asc' ? na - nb : nb - na;
      return dir === 'asc'
        ? a.sortKey.localeCompare(b.sortKey, undefined, { numeric: true })
        : b.sortKey.localeCompare(a.sortKey, undefined, { numeric: true });
    });

    const updates: Record<string, Partial<CellData> | null> = {};
    rowsData.forEach((rowObj, idx) => {
      const targetRow = startDataRow + idx;
      for (let c = rRange.start.col; c <= rRange.end.col; c++) {
        const cellVal = rowObj.cells[c - rRange.start.col];
        updates[formatCoord(c, targetRow)] = cellVal ? { ...cellVal } : null;
      }
    });

    updateSheetCells(doc.id, currentSheet.id, updates);
    pulseSaved();
  };

  // AutoFit column width & row height + shared layout helpers (all undo-tracked)

  // Height (px) a row needs so no wrapped/multi-line cell content is clipped,
  // or null when the row fits a single line at the default height.
  const computeRowFitHeight = (
    rowNum: number,
    colWidth: (colLetter: string) => number,
    extraCellUpdates: Record<string, Partial<CellData>> = {}
  ): number | null => {
    if (!currentSheet) return null;
    const maxC = currentSheet.colCount || 26;
    let neededPx = 0;
    let anyCell = false;
    for (let c = 0; c < maxC; c++) {
      const colL = colIndexToLetter(c);
      const coord = `${colL}${rowNum}`;
      const cell = currentSheet.cells[coord];
      if (!cell?.value) continue;
      anyCell = true;
      const evalV = evaluatedMap.get(`${currentSheet.id}::${coord}`) ?? cell.value;
      const disp = formatCellValue(evalV, cell);
      const opts: MeasureTextOptions = {
        fontFamily: resolveFontFamilyValue(cell?.fontFamily),
        fontSize: cell?.fontSize,
        bold: cell?.bold,
        italic: cell?.italic,
      };
      const wraps = cell.wrapText || Boolean(extraCellUpdates[coord]?.wrapText);
      // Non-wrapped cells render on a single line (whitespace-nowrap).
      const lineCount = wraps ? countWrappedLines(disp, Math.max(20, colWidth(colL) - 18), opts) : 1;
      const linePx = Math.max(1, cell?.fontSize || 10.5) * (96 / 72) * 1.25; // leading-tight
      neededPx = Math.max(neededPx, lineCount * linePx + 10);
    }
    if (!anyCell) return null;
    return Math.min(360, Math.max(26, Math.ceil(neededPx)));
  };

  // Shared across a multi-column AutoFit run so later columns see the
  // widths/wrap flags decided by earlier ones in the same pass.
  const handleAutoFitCol = (
    colLetter: string,
    pushHistory = true,
    shared?: { widthOverrides: Record<string, number>; wrapUpdates: Record<string, Partial<CellData>> }
  ) => {
    if (!doc || !currentSheet || currentSheet.protected) return;
    if (pushHistory) pushUndoSnapshot();

    const MAX_COL_PX = 600;
    const CELL_PAD_PX = 18;
    const maxR = currentSheet.rowCount || 100;

    // First pass: measure each cell's widest rendered line.
    const fitted: { row: number; cell: CellData; disp: string; opts: MeasureTextOptions; maxLineW: number }[] = [];
    let maxW = 0;
    for (let r = 1; r <= maxR; r++) {
      const coord = `${colLetter}${r}`;
      const cell = currentSheet.cells[coord];
      if (!cell?.value) continue;
      const evalV = evaluatedMap.get(`${currentSheet.id}::${coord}`) ?? cell.value;
      const disp = formatCellValue(evalV, cell);
      const opts: MeasureTextOptions = {
        fontFamily: resolveFontFamilyValue(cell?.fontFamily),
        fontSize: cell?.fontSize,
        bold: cell?.bold,
        italic: cell?.italic,
      };
      const maxLineW = measureTextWidth(disp, opts);
      fitted.push({ row: r, cell, disp, opts, maxLineW });
      maxW = Math.max(maxW, maxLineW);
    }

    // 6px padding on each side + 1px borders + a small sub-pixel buffer.
    const widthOverrides = shared?.widthOverrides ?? {};
    const wrapUpdates = shared?.wrapUpdates ?? {};

    const widthPx = Math.max(64, Math.min(MAX_COL_PX, Math.ceil(maxW) + CELL_PAD_PX));
    widthOverrides[colLetter] = widthPx;
    const contentW = widthPx - CELL_PAD_PX;

    // Content wider than the max column width wraps onto new lines in the
    // same cell instead of being clipped by the ellipsis.
    const cellUpdates: Record<string, Partial<CellData>> = {};
    const wrapRows = new Set<number>();
    for (const f of fitted) {
      const alreadyWrapped = f.cell?.wrapText || Boolean(wrapUpdates[`${colLetter}${f.row}`]?.wrapText);
      if (f.maxLineW > contentW) {
        wrapRows.add(f.row);
        if (!alreadyWrapped) {
          cellUpdates[`${colLetter}${f.row}`] = { wrapText: true };
          wrapUpdates[`${colLetter}${f.row}`] = { wrapText: true };
        }
      } else if (alreadyWrapped) {
        // Already wrapped: re-fit its height against the new column width.
        wrapRows.add(f.row);
      }
    }

    updateSheetData(doc.id, currentSheet.id, {
      colProps: { ...(currentSheet.colProps || {}), [colLetter]: { ...(currentSheet.colProps?.[colLetter] || {}), width: widthPx } },
    });
    if (Object.keys(cellUpdates).length > 0) {
      updateSheetCells(doc.id, currentSheet.id, cellUpdates);
    }

    // Grow the rows that now render multiple wrapped lines so no line is
    // hidden behind the fixed row height (measured across all columns).
    if (wrapRows.size > 0) {
      const nextRowProps = { ...(currentSheet.rowProps || {}) };
      const colWidth = (l: string) => (widthOverrides[l] ?? currentSheet.colProps?.[l]?.width) || 104;
      for (const rowNum of wrapRows) {
        const height = computeRowFitHeight(rowNum, colWidth, wrapUpdates);
        if (height != null) {
          nextRowProps[rowNum] = { ...(nextRowProps[rowNum] || {}), height };
        } else {
          delete nextRowProps[rowNum];
        }
      }
      updateSheetData(doc.id, currentSheet.id, { rowProps: nextRowProps });
    }
    pulseSaved();
  };

  const handleAutoFitRow = () => {
    if (!doc || !currentSheet || currentSheet.protected) return;
    pushUndoSnapshot();
    const nextRowProps = { ...(currentSheet.rowProps || {}) };
    for (let r = normSelection.start.row; r <= normSelection.end.row; r++) {
      const height = computeRowFitHeight(r, (l) => currentSheet.colProps?.[l]?.width || 104);
      if (height == null) {
        delete nextRowProps[r];
      } else {
        nextRowProps[r] = { ...(nextRowProps[r] || {}), height };
      }
    }
    updateSheetData(doc.id, currentSheet.id, { rowProps: nextRowProps });
    pulseSaved();
  };

  const handlePromptColWidth = () => {
    if (!doc || !currentSheet || currentSheet.protected) return;
    const curW = currentSheet.colProps?.[colIndexToLetter(activeCell.col)]?.width || 104;
    const raw = window.prompt('Enter Column Width (pixels, 36-600):', String(curW));
    if (!raw) return;
    const num = Math.max(36, Math.min(600, Number(raw)));
    if (!Number.isFinite(num)) return;
    pushUndoSnapshot();
    const cp = { ...(currentSheet.colProps || {}) };
    for (let c = normSelection.start.col; c <= normSelection.end.col; c++) {
      const l = colIndexToLetter(c);
      cp[l] = { ...(cp[l] || {}), width: num };
    }
    updateSheetData(doc.id, currentSheet.id, { colProps: cp });
    pulseSaved();
  };

  const handlePromptRowHeight = () => {
    if (!doc || !currentSheet || currentSheet.protected) return;
    const curH = currentSheet.rowProps?.[activeCell.row]?.height || 26;
    const raw = window.prompt('Enter Row Height (pixels, 18-360):', String(curH));
    if (!raw) return;
    const num = Math.max(18, Math.min(360, Number(raw)));
    if (!Number.isFinite(num)) return;
    pushUndoSnapshot();
    const rp = { ...(currentSheet.rowProps || {}) };
    for (let r = normSelection.start.row; r <= normSelection.end.row; r++) {
      rp[r] = { ...(rp[r] || {}), height: num };
    }
    updateSheetData(doc.id, currentSheet.id, { rowProps: rp });
    pulseSaved();
  };

  const handleHideSelection = (axis: 'row' | 'col', hide: boolean) => {
    if (!doc || !currentSheet || currentSheet.protected) return;
    pushUndoSnapshot();
    if (axis === 'row') {
      const rp = { ...(currentSheet.rowProps || {}) };
      if (!hide) {
        Object.keys(rp).forEach((k) => { rp[Number(k)] = { ...rp[Number(k)], hidden: false }; });
      } else {
        for (let r = normSelection.start.row; r <= normSelection.end.row; r++) rp[r] = { ...rp[r], hidden: true };
      }
      updateSheetData(doc.id, currentSheet.id, { rowProps: rp });
    } else {
      const cp = { ...(currentSheet.colProps || {}) };
      if (!hide) {
        Object.keys(cp).forEach((k) => { cp[k] = { ...cp[k], hidden: false }; });
      } else {
        for (let c = normSelection.start.col; c <= normSelection.end.col; c++) {
          const l = colIndexToLetter(c);
          cp[l] = { ...cp[l], hidden: true };
        }
      }
      updateSheetData(doc.id, currentSheet.id, { colProps: cp });
    }
    pulseSaved();
  };

  const handleToggleAutoFilter = () => {
    if (!doc || !currentSheet || currentSheet.protected) return;
    pushUndoSnapshot();
    if (currentSheet.autoFilterRange) {
      updateSheetData(doc.id, currentSheet.id, { autoFilterRange: undefined, activeFilters: undefined });
    } else {
      const filterRef =
        normSelection.start.col === normSelection.end.col && normSelection.start.row === normSelection.end.row
          ? `${formatCoord(0, 1)}:${formatCoord((currentSheet.colCount || 26) - 1, currentSheet.rowCount || 100)}`
          : selectionRefStr;
      updateSheetData(doc.id, currentSheet.id, { autoFilterRange: filterRef });
    }
    pulseSaved();
  };

  const handleClearFilters = () => {
    if (!doc || !currentSheet || currentSheet.protected) return;
    pushUndoSnapshot();
    updateSheetData(doc.id, currentSheet.id, { activeFilters: undefined });
    pulseSaved();
  };

  const handlePrint = useCallback(() => {
    if (!doc || !currentSheet) return;
    printSpreadsheet({
      title: doc.title,
      sheet: currentSheet,
      allSheets: doc.sheets,
      evaluatedMap,
      showFormulas,
    });
  }, [doc, currentSheet, evaluatedMap, showFormulas]);

  const handleExportXlsx = async () => {
    if (!doc) return;
    const blob = await exportWorkbookToXlsx(doc, evaluatedMap);
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${doc.title.toLowerCase().replace(/[^a-z0-9]+/g, '-') || 'workbook'}.xlsx`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleExportCsv = (delimiter = ',') => {
    if (!doc || !currentSheet) return;
    const csv = exportSheetToCsv(currentSheet, evaluatedMap, delimiter);
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${doc.title.toLowerCase().replace(/[^a-z0-9]+/g, '-')}-${currentSheet.name.toLowerCase().replace(/\s+/g, '-')}.${
      delimiter === '\t' ? 'tsv' : 'csv'
    }`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleExportHtml = () => {
    if (!doc) return;
    const html = exportWorkbookToHtml(doc, evaluatedMap);
    const blob = new Blob([html], { type: 'text/html;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${doc.title.toLowerCase().replace(/[^a-z0-9]+/g, '-')}.html`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleImportFile = async (file: File) => {
    if (!doc) return;
    try {
      const { sheets: importedSheets } = await importSpreadsheetFile(file);
      pushUndoSnapshot();
      replaceWorkbookSheets(doc.id, importedSheets, importedSheets[0].id);
      pulseSaved();
    } catch (err: any) {
      void showAppAlert(err?.message || 'Failed to import spreadsheet file.', {
        title: 'Import Failed',
        tone: 'danger',
      });
    }
  };

  useEffect(() => {
    preloadPopularGoogleFonts();
  }, []);

  // Register live spreadsheet hooks for AI agent actions & browser downloads
  useEffect(() => {
    if (!doc?.id) return;
    sheetRegistry.register(doc.id, {
      onBeforeMutation: () => pushUndoSnapshot(),
      onAfterMutation: () => {
        pulseSaved();
        setRecalcTick((t) => t + 1);
      },
      onExport: (fmt) => {
        if (fmt === 'xlsx') void handleExportXlsx();
        else if (fmt === 'csv') handleExportCsv(',');
        else if (fmt === 'tsv') handleExportCsv('\t');
        else if (fmt === 'html') handleExportHtml();
      },
    });
    return () => sheetRegistry.unregister(doc.id);
  });

  // Keyboard shortcuts across Sheet grid
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (isEditing) return;
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.tagName === 'SELECT' || target.isContentEditable)
      ) {
        return;
      }

      const mod = e.ctrlKey || e.metaKey;
      if (mod && e.key.toLowerCase() === 'z') {
        e.preventDefault();
        if (e.shiftKey) handleRedo(); else handleUndo();
        return;
      }
      if (mod && e.key.toLowerCase() === 'y') {
        e.preventDefault();
        handleRedo();
        return;
      }
      if (mod && e.key.toLowerCase() === 'c') { e.preventDefault(); handleCopy(); return; }
      if (mod && e.key.toLowerCase() === 'x') { e.preventDefault(); handleCut(); return; }
      if (mod && e.key.toLowerCase() === 'v') { e.preventDefault(); handlePaste('all'); return; }
      if (mod && e.key.toLowerCase() === 'b') { e.preventDefault(); handleUpdateSelectionStyle({ bold: !activeCellData?.bold }); return; }
      if (mod && e.key.toLowerCase() === 'i') { e.preventDefault(); handleUpdateSelectionStyle({ italic: !activeCellData?.italic }); return; }
      if (mod && e.key.toLowerCase() === 'u') { e.preventDefault(); handleUpdateSelectionStyle({ underline: !activeCellData?.underline }); return; }
      if (mod && (e.key.toLowerCase() === 'f' || e.key.toLowerCase() === 'h')) { e.preventDefault(); setFindReplaceOpen(true); return; }
      if (mod && e.key.toLowerCase() === 'g') { e.preventDefault(); setGoToOpen(true); return; }
      if (mod && e.key.toLowerCase() === 'p') { e.preventDefault(); handlePrint(); return; }
      if (mod && e.key.toLowerCase() === 'd') { e.preventDefault(); handleFillDirection('down'); return; }
      if (mod && e.key.toLowerCase() === 'r') { e.preventDefault(); handleFillDirection('right'); return; }
      if (mod && e.key === '`') { e.preventDefault(); setShowFormulas((v) => !v); return; }
      if (mod && e.key.toLowerCase() === 'a') {
        e.preventDefault();
        setSelection({ start: { col: 0, row: 1 }, end: { col: (currentSheet?.colCount || 26) - 1, row: currentSheet?.rowCount || 100 } });
        return;
      }
      if (e.key === 'F9') { e.preventDefault(); setRecalcTick((t) => t + 1); return; }
      if (e.key === 'F2') { e.preventDefault(); handleStartEdit(); return; }
      if (e.key === 'Delete' || e.key === 'Backspace') {
        e.preventDefault();
        handleClearSelection('contents');
        return;
      }

      // Navigation arrows & Tab & Enter
      const maxC = (currentSheet?.colCount || 26) - 1;
      const maxR = currentSheet?.rowCount || 100;
      let dCol = 0;
      let dRow = 0;
      if (e.key === 'ArrowDown' || e.key === 'Enter') dRow = e.shiftKey && e.key === 'Enter' ? -1 : 1;
      else if (e.key === 'ArrowUp') dRow = -1;
      else if (e.key === 'ArrowRight' || e.key === 'Tab') dCol = e.shiftKey && e.key === 'Tab' ? -1 : 1;
      else if (e.key === 'ArrowLeft') dCol = -1;

      if (dCol !== 0 || dRow !== 0) {
        e.preventDefault();
        if (e.shiftKey && (e.key.startsWith('Arrow'))) {
          const nextEnd = {
            col: Math.max(0, Math.min(maxC, selection.end.col + dCol)),
            row: Math.max(1, Math.min(maxR, selection.end.row + dRow)),
          };
          setSelection((prev) => ({ start: prev.start, end: nextEnd }));
        } else {
          const next = {
            col: Math.max(0, Math.min(maxC, activeCell.col + dCol)),
            row: Math.max(1, Math.min(maxR, activeCell.row + dRow)),
          };
          setActiveCell(next);
          setSelection({ start: next, end: next });
        }
        return;
      }

      // Printable key starts inline edit cleanly
      if (e.key.length === 1 && !mod && !e.altKey) {
        e.preventDefault();
        handleStartEdit(e.key);
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  });

  if (!doc || !currentSheet) return null;

  const mergedNamedRanges = { ...(doc.namedRanges || {}), ...(currentSheet.namedRanges || {}) };

  const handleJumpToAddress = (addrOrName: string) => {
    const resolved = mergedNamedRanges[addrOrName] || addrOrName;
    const range = parseRange(resolved);
    if (!range) return;
    setActiveCell(range.start);
    setSelection(range);
  };

  const handleInsertCellImageSrc = (src: string, alt?: string) => {
    if (!doc || !currentSheet || currentSheet.protected || !src) return;
    pushUndoSnapshot();
    const colL = colIndexToLetter(activeCell.col);
    const curRowH = currentSheet.rowProps?.[activeCell.row]?.height || 26;
    const curColW = currentSheet.colProps?.[colL]?.width || 104;
    updateSheetCells(doc.id, currentSheet.id, {
      [activeCoordStr]: {
        image: { src, alt: alt || 'Cell image', fit: 'contain' },
      },
    });
    updateSheetData(doc.id, currentSheet.id, {
      rowProps: { ...(currentSheet.rowProps || {}), [activeCell.row]: { ...(currentSheet.rowProps?.[activeCell.row] || {}), height: Math.max(curRowH, 92) } },
      colProps: { ...(currentSheet.colProps || {}), [colL]: { ...(currentSheet.colProps?.[colL] || {}), width: Math.max(curColW, 136) } },
    });
    pulseSaved();
  };

  const handleFlashFill = () => {
    if (!doc || !currentSheet || currentSheet.protected) return;
    const col = activeCell.col;
    if (col === 0) return;
    const srcCol = col - 1;
    // Find example in current column (either active cell or first non-empty row in this col)
    let exampleRow = activeCell.row;
    let exampleOut = currentSheet.cells[formatCoord(col, exampleRow)]?.value || '';
    if (!exampleOut) {
      for (let r = 1; r <= (currentSheet.rowCount || 100); r++) {
        const v = currentSheet.cells[formatCoord(col, r)]?.value || '';
        if (v) {
          exampleRow = r;
          exampleOut = v;
          break;
        }
      }
    }
    const exampleSrc = currentSheet.cells[formatCoord(srcCol, exampleRow)]?.value || '';
    if (!exampleSrc || !exampleOut) return;

    pushUndoSnapshot();
    const updates: Record<string, Partial<CellData>> = {};
    const applyTransform = (raw: string): string => {
      if (!raw) return '';
      if (exampleOut === exampleSrc.toUpperCase()) return raw.toUpperCase();
      if (exampleOut === exampleSrc.toLowerCase()) return raw.toLowerCase();
      const firstWord = exampleSrc.trim().split(/\s+/)[0] || '';
      const lastWord = exampleSrc.trim().split(/\s+/).slice(-1)[0] || '';
      if (exampleOut === firstWord) return raw.trim().split(/\s+/)[0] || '';
      if (exampleOut === lastWord) return raw.trim().split(/\s+/).slice(-1)[0] || '';
      if (exampleSrc.includes('@') && exampleOut === exampleSrc.split('@')[0]) return raw.split('@')[0] || '';
      if (exampleSrc.includes('@') && exampleOut === exampleSrc.split('@')[1]) return raw.split('@')[1] || '';
      if (exampleSrc.includes(' ') && exampleOut === exampleSrc.split(' ').map((w) => w[0]).join('')) {
        return raw.trim().split(/\s+/).map((w) => w[0] || '').join('').toUpperCase();
      }
      return raw;
    };

    for (let r = 1; r <= (currentSheet.rowCount || 100); r++) {
      if (r === exampleRow) continue;
      const srcV = currentSheet.cells[formatCoord(srcCol, r)]?.value || '';
      if (!srcV) break;
      const targetC = formatCoord(col, r);
      if (!currentSheet.cells[targetC]?.value) {
        updates[targetC] = { value: applyTransform(srcV) };
      }
    }
    if (Object.keys(updates).length > 0) {
      updateSheetCells(doc.id, currentSheet.id, updates);
      pulseSaved();
    }
  };

  const handleGoalSeek = (setCell: string, targetVal: number, changingCell: string): string | null => {
    if (!doc || !currentSheet || currentSheet.protected) return 'Sheet is protected.';
    if (!parseCoord(setCell) || !parseCoord(changingCell)) return 'Enter valid cell coordinates (e.g. F5 and B2).';
    if (!currentSheet.cells[setCell]?.value?.startsWith('=')) return `${setCell} must contain a formula starting with =.`;

    const evalAt = (x: number): number => {
      const testSheet: SheetData = {
        ...currentSheet,
        cells: { ...currentSheet.cells, [changingCell]: { ...(currentSheet.cells[changingCell] || {}), value: String(x) } },
      };
      const testSheets = doc.sheets.map((s) => (s.id === currentSheet.id ? testSheet : s));
      const resMap = evaluateWorkbook({ sheets: testSheets, activeSheetId: currentSheet.id, namedRanges: doc.namedRanges });
      const raw = resMap.get(`${currentSheet.id}::${setCell}`) ?? '';
      return Number(raw);
    };

    let x0 = Number(currentSheet.cells[changingCell]?.value || 0);
    if (!Number.isFinite(x0)) x0 = 0;
    let x1 = x0 === 0 ? 1 : x0 * 1.05;
    let f0 = evalAt(x0) - targetVal;
    let f1 = evalAt(x1) - targetVal;
    if (!Number.isFinite(f0) || !Number.isFinite(f1)) return 'Target formula did not evaluate to a number.';

    // Secant iterations
    for (let i = 0; i < 60; i++) {
      if (Math.abs(f1) < 1e-6) break;
      const denom = f1 - f0;
      if (Math.abs(denom) < 1e-12) break;
      const xNext = x1 - (f1 * (x1 - x0)) / denom;
      if (!Number.isFinite(xNext)) break;
      x0 = x1;
      f0 = f1;
      x1 = xNext;
      f1 = evalAt(x1) - targetVal;
    }

    const solved = Math.round(x1 * 1e6) / 1e6;
    pushUndoSnapshot();
    updateSheetCells(doc.id, currentSheet.id, { [changingCell]: { value: String(solved) } });
    pulseSaved();
    return null;
  };

  return (
    <div className="flex flex-col h-full bg-[var(--background)]">
      {isFocusMode && (
        <button
          type="button"
          onClick={() => setIsFocusMode(false)}
          className="fixed right-4 top-4 z-50 flex items-center gap-1.5 rounded-lg border border-[var(--border)] bg-[var(--surface)] px-3 py-1.5 text-xs font-medium text-[var(--text)] shadow-lg hover:bg-[var(--accent)] cursor-pointer"
        >
          <Minimize2 className="h-3.5 w-3.5 text-[var(--primary)]" />
          <span>Exit Focus</span>
        </button>
      )}

      {!isFocusMode && (
        <SpreadsheetTopBar
          title={doc.title}
          onTitleChange={(newTitle) => {
            updateSpreadsheet(doc.id, { title: newTitle });
            pulseSaved();
          }}
          saveStatus={saveStatus}
          starred={doc.starred}
          onToggleStar={() => toggleStar(doc.id)}
          showBackToHome={showBackToHome}
          aiDocked={getAiPanelState(sheetDocId).mode === 'docked'}
          onToggleAiPanel={() => {
            const m = getAiPanelState(sheetDocId).mode;
            updateAiPanelState(sheetDocId, { mode: m === 'docked' ? 'minimized' : 'docked' });
          }}
          onUndo={handleUndo}
          onRedo={handleRedo}
          canUndo={historyCounters.undo > 0}
          canRedo={historyCounters.redo > 0}
          onExportXlsx={handleExportXlsx}
          onExportCsv={() => handleExportCsv(',')}
          onExportTsv={() => handleExportCsv('\t')}
          onExportHtml={handleExportHtml}
          onPrint={handlePrint}
          onImportFile={handleImportFile}
          onOpenVersionHistory={() => setVersionHistoryOpen(true)}
          onOpenStatsModal={() => setStatsModalOpen(true)}
          onOpenFindReplace={() => setFindReplaceOpen(true)}
        />
      )}

      <SpreadsheetRibbon
        activeCellData={activeCellData}
        sheet={currentSheet}
        isFocusMode={isFocusMode}
        formatPainterActive={Boolean(formatPainterStyle)}
        showFormulaBar={showFormulaBar}
        showFormulas={showFormulas}
        traceMode={traceMode}
        zoomLevel={zoomLevel}
        onCut={handleCut}
        onCopy={handleCopy}
        onPaste={handlePaste}
        onToggleFormatPainter={() => {
          if (formatPainterStyle) {
            setFormatPainterStyle(null);
          } else if (activeCellData) {
            const { value: _v, comment: _c, ...fmt } = activeCellData;
            setFormatPainterStyle(fmt);
          }
        }}
        onUpdateSelectionStyle={handleUpdateSelectionStyle}
        onAdjustFontSize={handleAdjustFontSize}
        onApplyBorder={handleApplyBorder}
        onApplyCellStylePreset={handleApplyCellStylePreset}
        onFormatAsTable={handleFormatAsTable}
        onMergeCells={handleMergeCells}
        onAdjustDecimals={handleAdjustDecimals}
        onOpenFormatCellsModal={() => setFormatCellsOpen(true)}
        onInsertRows={() => handleInsertRowAt(normSelection.start.row)}
        onInsertCols={() => handleInsertColAt(normSelection.start.col)}
        onAddNewSheet={() => { pushUndoSnapshot(); addSheetTab(doc.id, `Sheet ${doc.sheets.length + 1}`); pulseSaved(); }}
        onDeleteRows={() => handleDeleteRowAt(normSelection.start.row)}
        onDeleteCols={() => handleDeleteColAt(normSelection.start.col)}
        onAutoFitCol={() => {
          pushUndoSnapshot();
          const shared = { widthOverrides: {} as Record<string, number>, wrapUpdates: {} as Record<string, Partial<CellData>> };
          for (let c = normSelection.start.col; c <= normSelection.end.col; c++) {
            handleAutoFitCol(colIndexToLetter(c), false, shared);
          }
        }}
        onAutoFitRow={handleAutoFitRow}
        onPromptColWidth={handlePromptColWidth}
        onPromptRowHeight={handlePromptRowHeight}
        onHideSelection={handleHideSelection}
        onAutoSum={handleAutoSum}
        onFillDirection={handleFillDirection}
        onClearSelection={handleClearSelection}
        onQuickSort={(dir) => handleSortRange(activeCell.col, dir, true)}
        onOpenCustomSort={() => setCustomSortOpen(true)}
        onToggleAutoFilter={handleToggleAutoFilter}
        onClearFilters={handleClearFilters}
        onOpenRemoveDuplicates={() => setRemoveDupOpen(true)}
        onOpenTextToColumns={() => setTextToColsOpen(true)}
        onFlashFill={handleFlashFill}
        onOpenDataValidation={() => setValidationModalOpen(true)}
        onOpenGoalSeek={() => setGoalSeekOpen(true)}
        onOpenFindReplace={() => setFindReplaceOpen(true)}
        onOpenGoTo={() => setGoToOpen(true)}
        onQuickConditionalFormat={(kind) => {
          pushUndoSnapshot();
          if (kind === 'clear') {
            updateSheetData(doc.id, currentSheet.id, { conditionalFormats: [] });
            return;
          }
          if (kind === 'gt' || kind === 'lt') {
            const raw = window.prompt(kind === 'gt' ? 'Highlight cells greater than:' : 'Highlight cells less than:', '0');
            if (raw === null) return;
            const rule: ConditionalFormat = {
              id: `cf-${Date.now()}`,
              range: selectionRefStr,
              type: 'cell_value',
              operator: kind,
              value: raw,
              style: kind === 'gt' ? { bg: '#DCFCE7', color: '#166534', bold: true } : { bg: '#FEE2E2', color: '#991B1B', bold: true },
            };
            updateSheetData(doc.id, currentSheet.id, { conditionalFormats: [...(currentSheet.conditionalFormats || []), rule] });
            return;
          }
          const rule: ConditionalFormat = {
            id: `cf-${Date.now()}`,
            range: selectionRefStr,
            type: kind,
            dataBarColor: '#10B981',
          };
          updateSheetData(doc.id, currentSheet.id, { conditionalFormats: [...(currentSheet.conditionalFormats || []), rule] });
        }}
        onOpenConditionalModal={() => setCondModalOpen(true)}
        onInsertChart={(type) => setChartBuilderState({ open: true, type })}
        onInsertImageFile={(file) => {
          const reader = new FileReader();
          reader.onload = (ev) => {
            const src = ev.target?.result as string;
            if (src) handleInsertCellImageSrc(src, file.name);
          };
          reader.readAsDataURL(file);
        }}
        onOpenWorkspaceImagePicker={() => setWorkspaceImagePickerOpen(true)}
        onOpenImageUrlDialog={() => setImageUrlModalOpen(true)}
        onOpenSparklineModal={(type) => setSparklineModalState({ open: true, type })}
        onInsertSymbol={(sym) => {
          const cur = activeCellData?.value || '';
          handleUpdateSelectionStyle({ value: `${cur}${sym}` });
        }}
        onOpenInsertFunction={() => setInsertFnOpen(true)}
        onInsertFormulaSnippet={(fnName) => {
          setEditDraft(`=${fnName}()`);
          setIsEditing(true);
        }}
        onOpenNameManager={() => setNameManagerOpen(true)}
        onDefineNameFromSelection={() => {
          const raw = window.prompt(`Define Name for ${selectionRefStr}:`, '');
          const clean = raw?.trim().replace(/[^A-Za-z0-9_]/g, '_');
          if (clean) {
            pushUndoSnapshot();
            updateSpreadsheet(doc.id, { namedRanges: { ...(doc.namedRanges || {}), [clean]: selectionRefStr } });
            pulseSaved();
          }
        }}
        onInsertComment={() => setCommentModalOpen(true)}
        onInsertHyperlink={() => setHyperlinkModalOpen(true)}
        onToggleCheckboxCell={() => {
          const cur = activeCellData?.value === 'TRUE' ? 'FALSE' : 'TRUE';
          handleUpdateSelectionStyle({ value: cur, align: 'center', bold: true });
        }}
        onToggleShowFormulas={() => setShowFormulas((v) => !v)}
        onSetTraceMode={setTraceMode}
        onRecalculate={() => setRecalcTick((t) => t + 1)}
        onUpdateSheetSettings={(patch) => {
          pushUndoSnapshot();
          updateSheetData(doc.id, currentSheet.id, patch);
          pulseSaved();
        }}
        onSetPrintArea={(clear) => {
          pushUndoSnapshot();
          updateSheetData(doc.id, currentSheet.id, { printArea: clear ? undefined : selectionRefStr });
          pulseSaved();
        }}
        onFreezePanes={(mode) => {
          pushUndoSnapshot();
          if (mode === 'unfreeze') updateSheetData(doc.id, currentSheet.id, { frozenPanes: undefined });
          else if (mode === 'top_row') updateSheetData(doc.id, currentSheet.id, { frozenPanes: { row: 1, col: 0 } });
          else if (mode === 'first_col') updateSheetData(doc.id, currentSheet.id, { frozenPanes: { row: 0, col: 1 } });
          else updateSheetData(doc.id, currentSheet.id, { frozenPanes: { row: Math.max(0, activeCell.row - 1), col: activeCell.col } });
          pulseSaved();
        }}
        onToggleFormulaBar={() => setShowFormulaBar((v) => !v)}
        onChangeZoom={setZoomLevel}
        onToggleFocusMode={() => setIsFocusMode((v) => !v)}
        onOpenStatsModal={() => setStatsModalOpen(true)}
      />

      <FormulaBar
        visible={showFormulaBar && !isFocusMode}
        selectionAddress={selectionRefStr}
        formulaValue={isEditing ? editDraft : activeCellData?.value || ''}
        isEditing={isEditing}
        namedRanges={mergedNamedRanges}
        onJumpToAddress={handleJumpToAddress}
        onChangeFormula={(val) => setEditDraft(val)}
        onStartEditing={() => handleStartEdit()}
        onCommitEdit={() => handleCommitEdit('down')}
        onCancelEdit={handleCancelEdit}
        onOpenInsertFunction={() => setInsertFnOpen(true)}
      />

      {/* Main Split: Grid + Dockable WorkspaceAI */}
      <div className="flex-1 flex overflow-hidden relative">
        <div className="flex-1 flex flex-col overflow-hidden min-w-0">
          <SpreadsheetGrid
            sheet={currentSheet}
            evaluatedMap={evaluatedMap}
            activeCell={activeCell}
            selection={selection}
            isEditing={isEditing}
            editDraft={editDraft}
            showFormulas={showFormulas}
            traceMode={traceMode}
            zoomLevel={zoomLevel}
            allSheets={doc.sheets}
            onSelectCell={handleSelectCell}
            onSelectRange={handleSelectRange}
            onStartEdit={handleStartEdit}
            onChangeEditDraft={setEditDraft}
            onCommitEdit={handleCommitEdit}
            onCancelEdit={handleCancelEdit}
            onAutoFillRange={handleAutoFillRange}
            onResizeCol={(colLetter, width) => {
              const now = performance.now();
              if (now - lastHistoryAtRef.current > 450) {
                pushUndoSnapshot();
                lastHistoryAtRef.current = now;
              }
              updateSheetData(doc.id, currentSheet.id, {
                colProps: { ...(currentSheet.colProps || {}), [colLetter]: { ...(currentSheet.colProps?.[colLetter] || {}), width } },
              });
            }}
            onResizeRow={(rowNum, height) => {
              const now = performance.now();
              if (now - lastHistoryAtRef.current > 450) {
                pushUndoSnapshot();
                lastHistoryAtRef.current = now;
              }
              updateSheetData(doc.id, currentSheet.id, {
                rowProps: { ...(currentSheet.rowProps || {}), [rowNum]: { ...(currentSheet.rowProps?.[rowNum] || {}), height } },
              });
            }}
            onAutoFitCol={(colL) => handleAutoFitCol(colL, true)}
            onUpdateChart={(chartId, patch) => {
              pushUndoSnapshot();
              const charts = (currentSheet.charts || []).map((ch) => (ch.id === chartId ? { ...ch, ...patch } : ch));
              updateSheetData(doc.id, currentSheet.id, { charts });
              pulseSaved();
            }}
            onDeleteChart={(chartId) => {
              pushUndoSnapshot();
              const charts = (currentSheet.charts || []).filter((ch) => ch.id !== chartId);
              updateSheetData(doc.id, currentSheet.id, { charts });
              pulseSaved();
            }}
            onUpdateFloatingElement={(elementId, patch) => {
              pushUndoSnapshot();
              const floatingElements = (currentSheet.floatingElements || []).map((el) =>
                el.id === elementId ? { ...el, ...patch } : el
              );
              updateSheetData(doc.id, currentSheet.id, { floatingElements });
              pulseSaved();
            }}
            onDeleteFloatingElement={(elementId) => {
              pushUndoSnapshot();
              const floatingElements = (currentSheet.floatingElements || []).filter((el) => el.id !== elementId);
              updateSheetData(doc.id, currentSheet.id, { floatingElements });
              pulseSaved();
            }}
            onExpandGrid={(addRows, addCols) => {
              pushUndoSnapshot();
              updateSheetData(doc.id, currentSheet.id, {
                rowCount: (currentSheet.rowCount || 100) + addRows,
                colCount: (currentSheet.colCount || 26) + addCols,
              });
              pulseSaved();
            }}
            onSetCellFilter={(colLetter, allowed) => {
              pushUndoSnapshot();
              const next = { ...(currentSheet.activeFilters || {}) };
              if (allowed === null) delete next[colLetter];
              else next[colLetter] = allowed;
              updateSheetData(doc.id, currentSheet.id, { activeFilters: next });
              pulseSaved();
            }}
            onQuickSortCol={(colIdx, dir) => handleSortRange(colIdx, dir, true)}
            onCut={handleCut}
            onCopy={handleCopy}
            onPaste={handlePaste}
            onClearContents={() => handleClearSelection('contents')}
            onInsertRowAt={handleInsertRowAt}
            onDeleteRowAt={handleDeleteRowAt}
            onInsertColAt={handleInsertColAt}
            onDeleteColAt={handleDeleteColAt}
            onMergeToggle={() => {
              const alreadyMerged = (currentSheet.mergedRanges || []).includes(selectionRefStr);
              handleMergeCells(alreadyMerged ? 'unmerge' : 'merge_center');
            }}
            onOpenFormatCells={() => setFormatCellsOpen(true)}
            onInsertComment={() => setCommentModalOpen(true)}
            onOpenDataValidation={() => setValidationModalOpen(true)}
            onOpenInsertImage={() => setWorkspaceImagePickerOpen(true)}
            onPromptColWidth={handlePromptColWidth}
            onPromptRowHeight={handlePromptRowHeight}
            onAutoFitRow={handleAutoFitRow}
            onHideSelection={handleHideSelection}
            onToggleAutoFilter={handleToggleAutoFilter}
            onClearFilters={handleClearFilters}
            onBeforeResize={pushUndoSnapshot}
            onUpdateCellValueDirect={(coord, value) => {
              pushUndoSnapshot();
              updateSheetCells(doc.id, currentSheet.id, { [coord]: { value } });
              pulseSaved();
            }}
          />

          <SheetTabsBar
            sheets={doc.sheets}
            activeSheetId={currentSheet.id}
            onSelectSheet={(id) => updateSpreadsheet(doc.id, { activeSheetId: id })}
            onAddSheet={() => { pushUndoSnapshot(); addSheetTab(doc.id, `Sheet ${doc.sheets.length + 1}`); pulseSaved(); }}
            onRenameSheet={(id, name) => { pushUndoSnapshot(); renameSheetTab(doc.id, id, name); pulseSaved(); }}
            onDeleteSheet={(id) => { pushUndoSnapshot(); deleteSheetTab(doc.id, id); pulseSaved(); }}
            onDuplicateSheet={(id) => { pushUndoSnapshot(); duplicateSheetTab(doc.id, id); pulseSaved(); }}
            onMoveSheet={(fromIdx, toIdx) => { pushUndoSnapshot(); reorderSheetTab(doc.id, fromIdx, toIdx); pulseSaved(); }}
            onSetTabColor={(id, color) => { pushUndoSnapshot(); setSheetTabColor(doc.id, id, color); pulseSaved(); }}
            onToggleProtectSheet={(id) => {
              const target = doc.sheets.find((x) => x.id === id);
              if (target) {
                pushUndoSnapshot();
                updateSheetData(doc.id, id, { protected: !target.protected });
                pulseSaved();
              }
            }}
          />

          <SpreadsheetStatusBar
            mode={isEditing ? 'Edit' : 'Ready'}
            aggregates={aggregates}
            zoomLevel={zoomLevel}
            onChangeZoom={setZoomLevel}
            showFormulas={showFormulas}
            onToggleShowFormulas={() => setShowFormulas((v) => !v)}
            isFocusMode={isFocusMode}
            onToggleFocusMode={() => setIsFocusMode((v) => !v)}
            isProtected={currentSheet.protected}
          />
        </div>

        <WorkspaceAI
          workspaceId={sheetDocId}
          documentFormat="sheet"
          getActiveDocumentContext={() => {
            const overview = sheetRegistry.summarizeActiveWorkbook(doc.id);
            const liveSheetsPayload = doc.sheets.map((s) => {
              const cellsSummary: Record<string, { v: string; d: string; f?: string; style?: Record<string, unknown> }> = {};
              const entries = Object.entries(s.cells).slice(0, 4000);
              for (const [k, c] of entries) {
                if (!c.value && !c.image && !c.sparkline && !c.bg && !c.bold) continue;
                const evalV = evaluatedMap.get(`${s.id}::${k}`) ?? c.value ?? '';
                const { value: _val, format: _fmt, ...restStyle } = c;
                const hasStyle = Object.keys(restStyle).length > 0;
                cellsSummary[k] = {
                  v: c.image ? '[image]' : c.sparkline ? `[sparkline:${c.sparkline.range}]` : c.value || '',
                  d: c.image ? '[image]' : formatCellValue(evalV, c),
                  ...(c.format && c.format !== 'general' ? { f: c.format } : {}),
                  ...(hasStyle ? { style: restStyle } : {}),
                };
              }
              return {
                id: s.id,
                name: s.name,
                rowCount: s.rowCount,
                colCount: s.colCount,
                colProps: s.colProps,
                rowProps: s.rowProps,
                frozenPanes: s.frozenPanes,
                conditionalFormats: s.conditionalFormats,
                mergedRanges: s.mergedRanges,
                charts: s.charts,
                floatingElements: s.floatingElements,
                namedRanges: s.namedRanges,
                autoFilterRange: s.autoFilterRange,
                activeFilters: s.activeFilters,
                gridlinesVisible: s.gridlinesVisible,
                headingsVisible: s.headingsVisible,
                protected: s.protected,
                tabColor: s.tabColor,
                hidden: s.hidden,
                cells: cellsSummary,
              };
            });
            return {
              id: doc.id,
              title: doc.title,
              format: 'sheet',
              content: JSON.stringify({ ...(overview || {}), liveSheets: liveSheetsPayload }),
              editorMounted: true,
              isEditable: !currentSheet.protected,
              selectedText: selectionRefStr,
            };
          }}
          onApplyEditorAction={async (action, payload): Promise<EditorActionResult> => {
            return sheetRegistry.executeSheetAction(action, payload, doc.id);
          }}
          onApplyAction={(actionType, payload) => {
            if (!currentSheet) return;
            if (actionType === 'update_cells' && payload && typeof payload === 'object') {
              pushUndoSnapshot();
              updateSheetCells(doc.id, currentSheet.id, payload);
              pulseSaved();
            } else if (actionType === 'create_table' || actionType === 'insert_cells') {
              pushUndoSnapshot();
              updateSheetCells(doc.id, currentSheet.id, { [activeCoordStr]: { value: String(payload || '42000') } });
              pulseSaved();
            }
          }}
        />
      </div>

      {/* Modals */}
      <InsertFunctionModal
        isOpen={insertFnOpen}
        onClose={() => setInsertFnOpen(false)}
        onInsert={(fnName) => {
          setEditDraft(`=${fnName}()`);
          setIsEditing(true);
        }}
      />

      <FormatCellsModal
        isOpen={formatCellsOpen}
        onClose={() => setFormatCellsOpen(false)}
        currentCell={activeCellData}
        onApply={handleUpdateSelectionStyle}
      />

      <FindReplaceModal
        isOpen={findReplaceOpen}
        onClose={() => { setFindReplaceOpen(false); setFindStatus(''); }}
        statusMsg={findStatus}
        onFindNext={(q, matchCase) => {
          if (!q) return;
          const entries = Object.entries(currentSheet.cells).filter(([, c]) => {
            const hay = c.value || '';
            return matchCase ? hay.includes(q) : hay.toLowerCase().includes(q.toLowerCase());
          });
          if (entries.length === 0) { setFindStatus('No matches found.'); return; }
          const curIdx = entries.findIndex(([coord]) => coord === activeCoordStr);
          const nextEntry = entries[(curIdx + 1) % entries.length];
          const p = parseCoord(nextEntry[0]);
          if (p) {
            setActiveCell(p);
            setSelection({ start: p, end: p });
            setFindStatus(`Found at ${nextEntry[0]} (${entries.length} total)`);
          }
        }}
        onReplaceCurrent={(q, rep, matchCase) => {
          if (!q || !activeCellData?.value) return;
          const re = new RegExp(q.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), matchCase ? 'g' : 'gi');
          if (re.test(activeCellData.value)) {
            pushUndoSnapshot();
            updateSheetCells(doc.id, currentSheet.id, { [activeCoordStr]: { value: activeCellData.value.replace(re, rep) } });
            setFindStatus(`Replaced in ${activeCoordStr}`);
            pulseSaved();
          }
        }}
        onReplaceAll={(q, rep, matchCase) => {
          if (!q) return;
          const re = new RegExp(q.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), matchCase ? 'g' : 'gi');
          const updates: Record<string, Partial<CellData>> = {};
          let count = 0;
          for (const [coord, cell] of Object.entries(currentSheet.cells)) {
            if (cell.value && re.test(cell.value)) {
              re.lastIndex = 0;
              updates[coord] = { value: cell.value.replace(re, rep) };
              count++;
            }
          }
          if (count > 0) {
            pushUndoSnapshot();
            updateSheetCells(doc.id, currentSheet.id, updates);
            pulseSaved();
          }
          setFindStatus(`Replaced ${count} occurrence(s).`);
        }}
      />

      <ConditionalFormatModal
        isOpen={condModalOpen}
        onClose={() => setCondModalOpen(false)}
        selectionRef={selectionRefStr}
        rules={currentSheet.conditionalFormats || []}
        onAddRule={(rule) => {
          pushUndoSnapshot();
          updateSheetData(doc.id, currentSheet.id, { conditionalFormats: [...(currentSheet.conditionalFormats || []), rule] });
        }}
        onDeleteRule={(id) => {
          pushUndoSnapshot();
          updateSheetData(doc.id, currentSheet.id, {
            conditionalFormats: (currentSheet.conditionalFormats || []).filter((r) => r.id !== id),
          });
        }}
      />

      <DataValidationModal
        isOpen={validationModalOpen}
        onClose={() => setValidationModalOpen(false)}
        currentCell={activeCellData}
        onApply={(dv) => handleUpdateSelectionStyle({ dataValidation: dv })}
        onClear={() => handleUpdateSelectionStyle({ dataValidation: undefined })}
      />

      <CustomSortModal
        isOpen={customSortOpen}
        onClose={() => setCustomSortOpen(false)}
        colCount={currentSheet.colCount || 26}
        onSort={handleSortRange}
      />

      <RemoveDuplicatesModal
        isOpen={removeDupOpen}
        startCol={normSelection.start.col}
        endCol={normSelection.end.col}
        onClose={() => setRemoveDupOpen(false)}
        onRun={(cols, hasHeader) => {
          pushUndoSnapshot();
          const startR = hasHeader && normSelection.end.row > normSelection.start.row ? normSelection.start.row + 1 : normSelection.start.row;
          const seen = new Set<string>();
          const updates: Record<string, Partial<CellData> | null> = {};
          for (let r = startR; r <= normSelection.end.row; r++) {
            const key = cols.map((c) => currentSheet.cells[formatCoord(c, r)]?.value || '').join('||');
            if (seen.has(key)) {
              for (let c = normSelection.start.col; c <= normSelection.end.col; c++) {
                updates[formatCoord(c, r)] = null;
              }
            } else {
              seen.add(key);
            }
          }
          updateSheetCells(doc.id, currentSheet.id, updates);
          pulseSaved();
        }}
      />

      <TextToColumnsModal
        isOpen={textToColsOpen}
        onClose={() => setTextToColsOpen(false)}
        onRun={(delim) => {
          pushUndoSnapshot();
          const updates: Record<string, Partial<CellData>> = {};
          for (let r = normSelection.start.row; r <= normSelection.end.row; r++) {
            const src = currentSheet.cells[formatCoord(normSelection.start.col, r)]?.value || '';
            src.split(delim).forEach((part, idx) => {
              updates[formatCoord(normSelection.start.col + idx, r)] = { value: part.trim() };
            });
          }
          updateSheetCells(doc.id, currentSheet.id, updates);
          pulseSaved();
        }}
      />

      <NameManagerModal
        isOpen={nameManagerOpen}
        onClose={() => setNameManagerOpen(false)}
        selectionRef={selectionRefStr}
        namedRanges={mergedNamedRanges}
        onSaveName={(name, ref) =>
          updateSpreadsheet(doc.id, { namedRanges: { ...(doc.namedRanges || {}), [name]: ref } })
        }
        onDeleteName={(name) => {
          const next = { ...(doc.namedRanges || {}) };
          delete next[name];
          updateSpreadsheet(doc.id, { namedRanges: next });
        }}
      />

      <SheetVersionHistoryModal
        isOpen={versionHistoryOpen}
        onClose={() => setVersionHistoryOpen(false)}
        snapshots={doc.versionHistory || []}
        onCreateSnapshot={(label) => {
          const snap: SheetVersionSnapshot = {
            id: `sv-${Date.now()}`,
            timestamp: new Date().toISOString(),
            label,
            sheets: JSON.parse(JSON.stringify(doc.sheets)),
            activeSheetId: doc.activeSheetId,
          };
          updateSpreadsheet(doc.id, { versionHistory: [snap, ...(doc.versionHistory || [])] });
        }}
        onRestoreSnapshot={(snap) => {
          pushUndoSnapshot();
          replaceWorkbookSheets(doc.id, JSON.parse(JSON.stringify(snap.sheets)), snap.activeSheetId);
          pulseSaved();
        }}
      />

      <WorkbookStatsModal isOpen={statsModalOpen} onClose={() => setStatsModalOpen(false)} sheets={doc.sheets} />

      <SheetChartBuilderModal
        isOpen={chartBuilderState.open}
        initialType={chartBuilderState.type}
        initialRange={selectionRefStr === activeCoordStr ? 'A1:F5' : selectionRefStr}
        onClose={() => setChartBuilderState((s) => ({ ...s, open: false }))}
        onInsert={(chart) => {
          pushUndoSnapshot();
          const nextChart: SheetChart = { ...chart, id: `sc-${Date.now()}` };
          updateSheetData(doc.id, currentSheet.id, { charts: [...(currentSheet.charts || []), nextChart] });
          pulseSaved();
        }}
      />

      <CellCommentModal
        isOpen={commentModalOpen}
        coord={activeCoordStr}
        initialComment={activeCellData?.comment || ''}
        onClose={() => setCommentModalOpen(false)}
        onSave={(comment) => handleUpdateSelectionStyle({ comment: comment || undefined })}
      />

      <CellHyperlinkModal
        isOpen={hyperlinkModalOpen}
        coord={activeCoordStr}
        initialLink={activeCellData?.hyperlink || ''}
        initialLabel={activeCellData?.value || ''}
        onClose={() => setHyperlinkModalOpen(false)}
        onSave={(url, label) => handleUpdateSelectionStyle({ hyperlink: url || undefined, value: label })}
      />

      <WorkspaceImagePickerModal
        isOpen={workspaceImagePickerOpen}
        onClose={() => setWorkspaceImagePickerOpen(false)}
        workspaceId={sheetDocId}
        onSelectImage={(url, alt) => handleInsertCellImageSrc(url, alt)}
      />

      <InputDialog
        isOpen={imageUrlModalOpen}
        title="Insert Image in Cell from URL"
        fields={[
          { id: 'url', label: 'Image URL', placeholder: 'https://example.com/logo.png', type: 'url' },
          { id: 'alt', label: 'Alt Description (optional)', placeholder: 'Product thumbnail', type: 'text' },
        ]}
        confirmLabel="Insert Picture"
        onCancel={() => setImageUrlModalOpen(false)}
        onConfirm={(vals) => {
          if (vals.url?.trim()) handleInsertCellImageSrc(vals.url.trim(), vals.alt);
          setImageUrlModalOpen(false);
        }}
      />

      <SparklineModal
        isOpen={sparklineModalState.open}
        initialType={sparklineModalState.type}
        targetCoord={activeCoordStr}
        onClose={() => setSparklineModalState((s) => ({ ...s, open: false }))}
        onInsert={(range, type, color) => {
          handleUpdateSelectionStyle({ sparkline: { range, type, color } });
        }}
      />

      <GoalSeekModal
        isOpen={goalSeekOpen}
        defaultSetCell={activeCoordStr}
        onClose={() => setGoalSeekOpen(false)}
        onRun={handleGoalSeek}
      />

      <GoToModal
        isOpen={goToOpen}
        onClose={() => setGoToOpen(false)}
        onGoTo={handleJumpToAddress}
      />
    </div>
  );
}
