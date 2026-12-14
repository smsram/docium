import { useWorkspaceStore } from '@/lib/store';
import {
  CellBorder,
  CellData,
  ConditionalFormat,
  EditorActionResult,
  SheetChart,
  SheetData,
  SheetFloatingElement,
  SheetFloatingElementKind,
  SheetFloatingShapeKind,
  SpreadsheetItem,
} from '@/lib/types';
import {
  colIndexToLetter,
  colLetterToIndex,
  computeNonOverlappingFloatingPosition,
  expandRangeCoords,
  formatCoord,
  formatRange,
  generateAutoFillValue,
  normalizeRange,
  parseCoord,
  parseRange,
  resolveCellPixelPosition,
} from './cellUtils';
import { evaluateWorkbook } from './formulaEngine';
import { extractNumericValue, formatCellValue } from './numberFormat';

export interface SheetLiveHooks {
  onBeforeMutation?: () => void;
  onAfterMutation?: () => void;
  onExport?: (format: 'xlsx' | 'csv' | 'tsv' | 'html') => void;
}

export interface SheetStoreMutator {
  updateSpreadsheet: (sheetDocId: string, updates: Partial<SpreadsheetItem>) => void;
  updateSheetData: (sheetDocId: string, sheetId: string, updates: Partial<SheetData>) => void;
  updateSheetCells: (sheetDocId: string, sheetId: string, updates: Record<string, Partial<CellData> | null>) => void;
  addSheetTab: (sheetDocId: string, name: string) => string;
  renameSheetTab: (sheetDocId: string, sheetId: string, name: string) => void;
  duplicateSheetTab: (sheetDocId: string, sheetId: string) => void;
  deleteSheetTab: (sheetDocId: string, sheetId: string) => void;
  setSheetTabColor: (sheetDocId: string, sheetId: string, color?: string) => void;
}

function createShadowSheetMutator(
  initialDoc: SpreadsheetItem,
  onCommitDoc: (nextDoc: SpreadsheetItem) => void
): { getDoc: () => SpreadsheetItem; mutator: SheetStoreMutator } {
  let liveDoc: SpreadsheetItem = {
    ...initialDoc,
    sheets: initialDoc.sheets.map((s) => ({ ...s, cells: { ...s.cells } })),
  };
  const commit = (next: SpreadsheetItem) => {
    liveDoc = { ...next, updatedAt: new Date().toISOString() };
    onCommitDoc(liveDoc);
  };
  const mutator: SheetStoreMutator = {
    updateSpreadsheet: (_id, updates) => {
      commit({ ...liveDoc, ...updates });
    },
    updateSheetData: (_id, sheetId, updates) => {
      commit({
        ...liveDoc,
        sheets: liveDoc.sheets.map((s) => (s.id === sheetId ? { ...s, ...updates } : s)),
      });
    },
    updateSheetCells: (_id, sheetId, updates) => {
      commit({
        ...liveDoc,
        sheets: liveDoc.sheets.map((s) => {
          if (s.id !== sheetId) return s;
          const nextCells = { ...s.cells };
          for (const [coord, patch] of Object.entries(updates)) {
            if (patch === null) {
              delete nextCells[coord];
            } else {
              const existing = nextCells[coord] || { value: '' };
              nextCells[coord] = { ...existing, ...patch };
            }
          }
          return { ...s, cells: nextCells };
        }),
      });
    },
    addSheetTab: (_id, name) => {
      const newTabId = `tab-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`;
      commit({
        ...liveDoc,
        sheets: [
          ...liveDoc.sheets,
          { id: newTabId, name, rowCount: 100, colCount: 26, gridlinesVisible: true, headingsVisible: true, cells: {} },
        ],
        activeSheetId: newTabId,
      });
      return newTabId;
    },
    renameSheetTab: (_id, sheetId, name) => {
      commit({
        ...liveDoc,
        sheets: liveDoc.sheets.map((s) => (s.id === sheetId ? { ...s, name } : s)),
      });
    },
    duplicateSheetTab: (_id, sheetId) => {
      const src = liveDoc.sheets.find((s) => s.id === sheetId);
      if (!src) return;
      const newId = `tab-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`;
      const copy: SheetData = JSON.parse(JSON.stringify(src));
      copy.id = newId;
      copy.name = `${src.name} (Copy)`;
      commit({
        ...liveDoc,
        sheets: [...liveDoc.sheets, copy],
        activeSheetId: newId,
      });
    },
    deleteSheetTab: (_id, sheetId) => {
      if (liveDoc.sheets.length <= 1) return;
      const remaining = liveDoc.sheets.filter((s) => s.id !== sheetId);
      const nextActive = liveDoc.activeSheetId === sheetId ? remaining[0]?.id || '' : liveDoc.activeSheetId;
      commit({
        ...liveDoc,
        sheets: remaining,
        activeSheetId: nextActive,
      });
    },
    setSheetTabColor: (_id, sheetId, color) => {
      commit({
        ...liveDoc,
        sheets: liveDoc.sheets.map((s) => (s.id === sheetId ? { ...s, tabColor: color } : s)),
      });
    },
  };
  return { getDoc: () => liveDoc, mutator };
}

function clampNumber(val: unknown, fallback: number, min: number, max: number): number {
  const n = typeof val === 'number' && Number.isFinite(val) ? val : Number(val);
  if (!Number.isFinite(n)) return fallback;
  return Math.max(min, Math.min(max, Math.round(n)));
}

export function summarizeWorkbookDoc(doc: SpreadsheetItem) {
  const evalMap = evaluateWorkbook({ sheets: doc.sheets, activeSheetId: doc.activeSheetId, namedRanges: doc.namedRanges });
  return {
    title: doc.title,
    activeSheetId: doc.activeSheetId,
    namedRanges: doc.namedRanges || {},
    sheets: doc.sheets.map((s) => {
      let populated = 0;
      let formulas = 0;
      const sampleHeaders: Record<string, string> = {};
      for (const [k, c] of Object.entries(s.cells)) {
        if (c.value) populated++;
        if (c.value?.startsWith('=')) formulas++;
        if (/^[A-Z]+1$/.test(k) && c.value) {
          sampleHeaders[k] = formatCellValue(evalMap.get(`${s.id}::${k}`) ?? c.value, c);
        }
      }
      return {
        id: s.id,
        name: s.name,
        rowCount: s.rowCount,
        colCount: s.colCount,
        populatedCells: populated,
        formulaCount: formulas,
        charts: (s.charts || []).length,
        chartItems: (s.charts || []).map((c) => ({
          id: c.id,
          type: c.type,
          title: c.title,
          dataRange: c.dataRange,
          anchorCell: c.anchorCell,
          x: c.x,
          y: c.y,
          width: c.width,
          height: c.height,
        })),
        floatingElements: (s.floatingElements || []).length,
        floatingItems: (s.floatingElements || []).map((el) => ({
          id: el.id,
          kind: el.kind,
          title: el.title,
          anchorCell: el.anchorCell,
          x: el.x,
          y: el.y,
          width: el.width,
          height: el.height,
        })),
        frozenPanes: s.frozenPanes,
        autoFilterRange: s.autoFilterRange,
        protected: Boolean(s.protected),
        row1Headers: sampleHeaders,
      };
    }),
  };
}

export function executeSheetActionWithMutator(
  doc: SpreadsheetItem,
  action: string,
  payload: Record<string, unknown>,
  store: SheetStoreMutator,
  hook?: SheetLiveHooks
): EditorActionResult {
  const targetSheetName = typeof payload.sheetName === 'string' ? payload.sheetName.trim() : '';
  const sheet =
    (targetSheetName
      ? doc.sheets.find((s) => s.name.toLowerCase() === targetSheetName.toLowerCase() || s.id === targetSheetName)
      : undefined) ||
    doc.sheets.find((s) => s.id === doc.activeSheetId) ||
    doc.sheets[0];

  if (!sheet && action !== 'manage_sheet_tabs' && action !== 'rename_spreadsheet' && action !== 'rename_workbook') {
    return { success: false, error: 'No active worksheet found.' };
  }

  const notifyMutated = () => {
    hook?.onAfterMutation?.();
  };
  const beforeMutate = () => {
    hook?.onBeforeMutation?.();
  };

  try {
    switch (action) {
      case 'rename_spreadsheet':
      case 'rename_workbook': {
        const nextTitle = String(payload.title || payload.newTitle || '').trim();
        if (!nextTitle) {
          return { success: false, error: 'A non-empty workbook title is required.' };
        }
        beforeMutate();
        store.updateSpreadsheet(doc.id, { title: nextTitle });
        notifyMutated();
        return {
          success: true,
          summary: `Renamed workbook to "${nextTitle}".`,
          data: { title: nextTitle },
        };
      }
        case 'set_sheet_cells': {
          beforeMutate();
          const updates: Record<string, Partial<CellData> | null> = {};
          let maxRowNeed = sheet.rowCount || 100;
          let maxColNeed = sheet.colCount || 26;

          // Case A: Explicit cell map { "A1": { value: "..." }, ... } or { "A1": "Hello" }
          if (payload.cells && typeof payload.cells === 'object' && !Array.isArray(payload.cells)) {
            for (const [rawCoord, val] of Object.entries(payload.cells as Record<string, any>)) {
              const p = parseCoord(rawCoord);
              if (!p) continue;
              maxRowNeed = Math.max(maxRowNeed, p.row + 10);
              maxColNeed = Math.max(maxColNeed, p.col + 4);
              const coord = formatCoord(p.col, p.row);
              if (val === null) updates[coord] = null;
              else if (typeof val === 'object') updates[coord] = val as Partial<CellData>;
              else updates[coord] = { value: String(val) };
            }
          }

          // Case B: Single cell (coord + value/formula)
          if (typeof payload.coord === 'string') {
            const p = parseCoord(payload.coord);
            if (p) {
              maxRowNeed = Math.max(maxRowNeed, p.row + 10);
              maxColNeed = Math.max(maxColNeed, p.col + 4);
              const coord = formatCoord(p.col, p.row);
              updates[coord] = {
                ...(typeof payload.style === 'object' && payload.style ? (payload.style as Partial<CellData>) : {}),
                ...(payload.value !== undefined ? { value: String(payload.value) } : {}),
                ...(payload.formula !== undefined
                  ? { value: String(payload.formula).startsWith('=') ? String(payload.formula) : `=${payload.formula}` }
                  : {}),
                ...(payload.format !== undefined ? { format: payload.format as CellData['format'] } : {}),
                ...(payload.comment !== undefined ? { comment: String(payload.comment) } : {}),
              };
            }
          }

          // Case C: 2D matrix starting at startCell (default A1)
          if (Array.isArray(payload.rows)) {
            const start = parseCoord(String(payload.startCell || 'A1')) || { col: 0, row: 1 };
            const rows = payload.rows as any[][];
            const boldHeaderRow = Boolean(payload.boldFirstRow);
            rows.forEach((rowArr, rOff) => {
              if (!Array.isArray(rowArr)) return;
              rowArr.forEach((cellVal, cOff) => {
                const c = start.col + cOff;
                const r = start.row + rOff;
                maxRowNeed = Math.max(maxRowNeed, r + 10);
                maxColNeed = Math.max(maxColNeed, c + 4);
                const coord = formatCoord(c, r);
                const patch: Partial<CellData> =
                  cellVal && typeof cellVal === 'object'
                    ? { ...cellVal }
                    : { value: cellVal === null || cellVal === undefined ? '' : String(cellVal) };
                if (boldHeaderRow && rOff === 0) {
                  patch.bold = patch.bold ?? true;
                  patch.bg = patch.bg ?? '#EBF3EF';
                }
                updates[coord] = patch;
              });
            });
          }

          if (maxRowNeed > (sheet.rowCount || 100) || maxColNeed > (sheet.colCount || 26)) {
            store.updateSheetData(doc.id, sheet.id, { rowCount: maxRowNeed, colCount: maxColNeed });
          }
          store.updateSheetCells(doc.id, sheet.id, updates);
          notifyMutated();
          const count = Object.keys(updates).length;
          return {
            success: true,
            summary: `Updated ${count} cell(s) in "${sheet.name}".`,
            data: { updatedCount: count, sheetName: sheet.name },
          };
        }

        case 'clear_sheet_range': {
          const rangeStr = String(payload.range || 'A1');
          const mode = String(payload.mode || 'contents') as 'all' | 'contents' | 'formats' | 'comments' | 'hyperlinks';
          const parsed = parseRange(rangeStr);
          if (!parsed) return { success: false, error: `Invalid range "${rangeStr}".` };
          beforeMutate();
          const coords = expandRangeCoords(parsed, 10000);
          if (mode === 'formats') {
            const nextCells = { ...sheet.cells };
            for (const c of coords) {
              if (nextCells[c]) nextCells[c] = { value: nextCells[c].value };
            }
            store.updateSheetData(doc.id, sheet.id, { cells: nextCells });
          } else {
            const updates: Record<string, Partial<CellData> | null> = {};
            for (const c of coords) {
              if (!sheet.cells[c]) continue;
              if (mode === 'all') updates[c] = null;
              else if (mode === 'contents') updates[c] = { value: '', image: undefined, sparkline: undefined };
              else if (mode === 'comments') updates[c] = { comment: undefined };
              else if (mode === 'hyperlinks') updates[c] = { hyperlink: undefined };
            }
            store.updateSheetCells(doc.id, sheet.id, updates);
          }
          notifyMutated();
          return { success: true, summary: `Cleared (${mode}) across ${rangeStr} in "${sheet.name}".` };
        }

        case 'format_sheet_range': {
          const rangeStr = String(payload.range || 'A1');
          const parsed = parseRange(rangeStr);
          if (!parsed) return { success: false, error: `Invalid range "${rangeStr}".` };
          beforeMutate();
          const norm = normalizeRange(parsed.start, parsed.end);
          const stylePatch: Partial<CellData> = {};
          const keys: (keyof CellData)[] = [
            'bold',
            'italic',
            'underline',
            'strikethrough',
            'fontFamily',
            'fontSize',
            'color',
            'bg',
            'align',
            'verticalAlign',
            'wrapText',
            'indent',
            'textRotation',
            'format',
            'decimalPlaces',
            'currencySymbol',
            'customFormat',
            'hyperlink',
            'comment',
            'locked',
          ];
          for (const k of keys) {
            if (payload[k] !== undefined) (stylePatch as any)[k] = payload[k];
          }

          const updates: Record<string, Partial<CellData>> = {};
          const borderPreset = typeof payload.borderPreset === 'string' ? payload.borderPreset : '';
          const borderColor = typeof payload.borderColor === 'string' ? payload.borderColor : '#171C19';
          const thin: CellBorder = { style: 'thin', color: borderColor };
          const thick: CellBorder = { style: 'thick', color: borderColor };
          const dbl: CellBorder = { style: 'double', color: borderColor };
          const none: CellBorder = { style: 'none' };

          for (let r = norm.start.row; r <= norm.end.row; r++) {
            for (let c = norm.start.col; c <= norm.end.col; c++) {
              const coord = formatCoord(c, r);
              const cellPatch: Partial<CellData> = { ...stylePatch };
              if (borderPreset === 'none') {
                cellPatch.borderTop = none;
                cellPatch.borderBottom = none;
                cellPatch.borderLeft = none;
                cellPatch.borderRight = none;
              } else if (borderPreset === 'all') {
                cellPatch.borderTop = thin;
                cellPatch.borderBottom = thin;
                cellPatch.borderLeft = thin;
                cellPatch.borderRight = thin;
              } else if (borderPreset === 'outside' || borderPreset === 'thick_outside') {
                const b = borderPreset === 'thick_outside' ? thick : thin;
                if (r === norm.start.row) cellPatch.borderTop = b;
                if (r === norm.end.row) cellPatch.borderBottom = b;
                if (c === norm.start.col) cellPatch.borderLeft = b;
                if (c === norm.end.col) cellPatch.borderRight = b;
              } else if (borderPreset === 'bottom' && r === norm.end.row) cellPatch.borderBottom = thin;
              else if (borderPreset === 'top' && r === norm.start.row) cellPatch.borderTop = thin;
              else if (borderPreset === 'double_bottom' && r === norm.end.row) cellPatch.borderBottom = dbl;

              updates[coord] = cellPatch;
            }
          }

          store.updateSheetCells(doc.id, sheet.id, updates);
          notifyMutated();
          return { success: true, summary: `Formatted range ${rangeStr} in "${sheet.name}".` };
        }

        case 'format_as_excel_table': {
          const rangeStr = String(payload.range || 'A1:F10');
          const parsed = parseRange(rangeStr);
          if (!parsed) return { success: false, error: `Invalid range "${rangeStr}".` };
          beforeMutate();
          const norm = normalizeRange(parsed.start, parsed.end);
          const theme = String(payload.theme || 'emerald');
          const headerBg = theme === 'navy' ? '#1E3A8A' : theme === 'slate' ? '#334155' : '#245C45';
          const zebraBg = theme === 'navy' ? '#EFF6FF' : theme === 'slate' ? '#F8FAFC' : '#F3F7F5';

          const updates: Record<string, Partial<CellData>> = {};
          for (let r = norm.start.row; r <= norm.end.row; r++) {
            const isHeader = r === norm.start.row;
            const isAlt = (r - norm.start.row) % 2 === 1;
            for (let c = norm.start.col; c <= norm.end.col; c++) {
              const coord = formatCoord(c, r);
              updates[coord] = isHeader
                ? { bold: true, bg: headerBg, color: '#FFFFFF', borderBottom: { style: 'medium', color: '#171C19' } }
                : {
                    bg: isAlt ? zebraBg : '#FFFFFF',
                    borderBottom: { style: 'thin', color: '#E2E8F0' },
                    borderLeft: { style: 'thin', color: '#E2E8F0' },
                    borderRight: { style: 'thin', color: '#E2E8F0' },
                  };
            }
          }
          store.updateSheetCells(doc.id, sheet.id, updates);
          if (payload.enableFilter !== false) {
            store.updateSheetData(doc.id, sheet.id, { autoFilterRange: formatRange(norm) });
          }
          notifyMutated();
          return { success: true, summary: `Formatted ${rangeStr} as an Excel table (${theme}) with AutoFilter.` };
        }

        case 'autofill_sheet_range': {
          const srcParsed = parseRange(String(payload.sourceRange || ''));
          const tgtParsed = parseRange(String(payload.targetRange || ''));
          if (!srcParsed || !tgtParsed) return { success: false, error: 'Invalid sourceRange or targetRange.' };
          beforeMutate();
          const src = normalizeRange(srcParsed.start, srcParsed.end);
          const tgt = normalizeRange(tgtParsed.start, tgtParsed.end);
          const updates: Record<string, Partial<CellData>> = {};

          if (tgt.end.row > src.end.row) {
            for (let c = src.start.col; c <= src.end.col; c++) {
              const seeds = Array.from({ length: src.end.row - src.start.row + 1 }, (_, i) =>
                sheet.cells[formatCoord(c, src.start.row + i)]
              );
              for (let r = src.end.row + 1; r <= tgt.end.row; r++) {
                const step = r - src.end.row;
                const refRow = src.start.row + ((step - 1) % seeds.length);
                updates[formatCoord(c, r)] = generateAutoFillValue(seeds, step, 0, r - refRow);
              }
            }
          } else if (tgt.end.col > src.end.col) {
            for (let r = src.start.row; r <= src.end.row; r++) {
              const seeds = Array.from({ length: src.end.col - src.start.col + 1 }, (_, i) =>
                sheet.cells[formatCoord(src.start.col + i, r)]
              );
              for (let c = src.end.col + 1; c <= tgt.end.col; c++) {
                const step = c - src.end.col;
                const refCol = src.start.col + ((step - 1) % seeds.length);
                updates[formatCoord(c, r)] = generateAutoFillValue(seeds, step, c - refCol, 0);
              }
            }
          }

          store.updateSheetCells(doc.id, sheet.id, updates);
          notifyMutated();
          return { success: true, summary: `AutoFilled ${Object.keys(updates).length} cell(s) to ${payload.targetRange}.` };
        }

        case 'insert_or_delete_rows_cols': {
          const op = String(payload.operation || '');
          const index = Number(payload.index || 1);
          beforeMutate();
          const nextCells: Record<string, CellData> = {};

          if (op === 'insert_row') {
            for (const [coord, cell] of Object.entries(sheet.cells)) {
              const p = parseCoord(coord);
              if (!p) continue;
              nextCells[p.row >= index ? formatCoord(p.col, p.row + 1) : coord] = cell;
            }
            store.updateSheetData(doc.id, sheet.id, { cells: nextCells, rowCount: (sheet.rowCount || 100) + 1 });
          } else if (op === 'delete_row') {
            for (const [coord, cell] of Object.entries(sheet.cells)) {
              const p = parseCoord(coord);
              if (!p || p.row === index) continue;
              nextCells[p.row > index ? formatCoord(p.col, p.row - 1) : coord] = cell;
            }
            store.updateSheetData(doc.id, sheet.id, { cells: nextCells });
          } else if (op === 'insert_col') {
            const colIdx = typeof payload.colLetter === 'string' ? colLetterToIndex(payload.colLetter) : Math.max(0, index - 1);
            for (const [coord, cell] of Object.entries(sheet.cells)) {
              const p = parseCoord(coord);
              if (!p) continue;
              nextCells[p.col >= colIdx ? formatCoord(p.col + 1, p.row) : coord] = cell;
            }
            store.updateSheetData(doc.id, sheet.id, { cells: nextCells, colCount: (sheet.colCount || 26) + 1 });
          } else if (op === 'delete_col') {
            const colIdx = typeof payload.colLetter === 'string' ? colLetterToIndex(payload.colLetter) : Math.max(0, index - 1);
            for (const [coord, cell] of Object.entries(sheet.cells)) {
              const p = parseCoord(coord);
              if (!p || p.col === colIdx) continue;
              nextCells[p.col > colIdx ? formatCoord(p.col - 1, p.row) : coord] = cell;
            }
            store.updateSheetData(doc.id, sheet.id, { cells: nextCells });
          } else {
            return { success: false, error: `Unknown row/col operation "${op}".` };
          }

          notifyMutated();
          return { success: true, summary: `Executed ${op} on "${sheet.name}".` };
        }

        case 'merge_or_unmerge_cells': {
          const parsed = parseRange(String(payload.range || ''));
          if (!parsed) return { success: false, error: 'Invalid merge range.' };
          beforeMutate();
          const norm = normalizeRange(parsed.start, parsed.end);
          const mode = String(payload.mode || 'merge_center');
          const existing = sheet.mergedRanges || [];
          const cleaned = existing.filter((m) => {
            const mr = parseRange(m);
            if (!mr) return true;
            return !(
              mr.start.col <= norm.end.col &&
              mr.end.col >= norm.start.col &&
              mr.start.row <= norm.end.row &&
              mr.end.row >= norm.start.row
            );
          });

          if (mode === 'unmerge') {
            store.updateSheetData(doc.id, sheet.id, { mergedRanges: cleaned });
            notifyMutated();
            return { success: true, summary: `Unmerged cells in ${payload.range}.` };
          }

          const toAdd: string[] = [];
          if (mode === 'merge_across') {
            for (let r = norm.start.row; r <= norm.end.row; r++) {
              toAdd.push(`${formatCoord(norm.start.col, r)}:${formatCoord(norm.end.col, r)}`);
            }
          } else {
            toAdd.push(formatRange(norm));
          }
          store.updateSheetData(doc.id, sheet.id, { mergedRanges: [...cleaned, ...toAdd] });
          if (mode === 'merge_center') {
            store.updateSheetCells(doc.id, sheet.id, {
              [formatCoord(norm.start.col, norm.start.row)]: { align: 'center', verticalAlign: 'middle' },
            });
          }
          notifyMutated();
          return { success: true, summary: `Merged ${payload.range} (${mode}).` };
        }

        case 'sort_sheet_range': {
          const parsed = parseRange(String(payload.range || ''));
          if (!parsed) return { success: false, error: 'Invalid sort range.' };
          beforeMutate();
          const norm = normalizeRange(parsed.start, parsed.end);
          const sortColIdx =
            typeof payload.sortColumn === 'string'
              ? colLetterToIndex(payload.sortColumn)
              : norm.start.col;
          const dir = payload.direction === 'desc' ? 'desc' : 'asc';
          const hasHeader = payload.hasHeader !== false;

          const evalMap = evaluateWorkbook({ sheets: doc.sheets, activeSheetId: sheet.id, namedRanges: doc.namedRanges });
          const startRow = hasHeader && norm.end.row > norm.start.row ? norm.start.row + 1 : norm.start.row;
          const rowsData: { sortKey: string; cells: (CellData | undefined)[] }[] = [];

          for (let r = startRow; r <= norm.end.row; r++) {
            const cellsArr: (CellData | undefined)[] = [];
            for (let c = norm.start.col; c <= norm.end.col; c++) {
              cellsArr.push(sheet.cells[formatCoord(c, r)]);
            }
            const kCoord = formatCoord(sortColIdx, r);
            const sortKey = evalMap.get(`${sheet.id}::${kCoord}`) ?? sheet.cells[kCoord]?.value ?? '';
            rowsData.push({ sortKey, cells: cellsArr });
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
            const tr = startRow + idx;
            for (let c = norm.start.col; c <= norm.end.col; c++) {
              const cv = rowObj.cells[c - norm.start.col];
              updates[formatCoord(c, tr)] = cv ? { ...cv } : null;
            }
          });
          store.updateSheetCells(doc.id, sheet.id, updates);
          notifyMutated();
          return { success: true, summary: `Sorted ${payload.range} (${dir}) by column ${colIndexToLetter(sortColIdx)}.` };
        }

        case 'filter_sheet_column': {
          beforeMutate();
          if (payload.clearAll) {
            store.updateSheetData(doc.id, sheet.id, { activeFilters: undefined });
            if (payload.disableFilter) {
              store.updateSheetData(doc.id, sheet.id, { autoFilterRange: undefined });
            }
            return { success: true, summary: 'Cleared sheet filters.' };
          }
          if (typeof payload.autoFilterRange === 'string') {
            store.updateSheetData(doc.id, sheet.id, { autoFilterRange: payload.autoFilterRange.toUpperCase() });
          }
          if (typeof payload.colLetter === 'string' && Array.isArray(payload.allowedValues)) {
            const next = { ...(sheet.activeFilters || {}), [payload.colLetter.toUpperCase()]: payload.allowedValues.map(String) };
            store.updateSheetData(doc.id, sheet.id, { activeFilters: next });
          }
          notifyMutated();
          return { success: true, summary: 'Updated AutoFilter settings.' };
        }

        case 'add_conditional_formatting': {
          beforeMutate();
          if (payload.clearAll) {
            store.updateSheetData(doc.id, sheet.id, { conditionalFormats: [] });
            return { success: true, summary: 'Cleared conditional formatting rules.' };
          }
          const rule: ConditionalFormat = {
            id: `cf-${Date.now()}`,
            range: String(payload.range || 'A1:F20').toUpperCase(),
            type: (payload.ruleType as ConditionalFormat['type']) || 'cell_value',
            operator: (payload.operator as ConditionalFormat['operator']) || 'gt',
            value: payload.value !== undefined ? String(payload.value) : undefined,
            value2: payload.value2 !== undefined ? String(payload.value2) : undefined,
            style:
              payload.bg || payload.color || payload.bold
                ? { bg: payload.bg as string, color: payload.color as string, bold: Boolean(payload.bold) }
                : { bg: '#DCFCE7', color: '#166534', bold: true },
            dataBarColor: (payload.dataBarColor as string) || '#10B981',
          };
          store.updateSheetData(doc.id, sheet.id, {
            conditionalFormats: [...(sheet.conditionalFormats || []), rule],
          });
          notifyMutated();
          return { success: true, summary: `Added ${rule.type} conditional formatting rule to ${rule.range}.` };
        }

        case 'insert_sheet_chart': {
          beforeMutate();
          if (payload.deleteChartId) {
            const targetId = String(payload.deleteChartId).trim();
            const existingCharts = sheet.charts || [];
            const charts = existingCharts.filter((c) => c.id !== targetId);
            if (charts.length === existingCharts.length) {
              return { success: false, error: `Chart "${targetId}" was not found on "${sheet.name}".` };
            }
            store.updateSheetData(doc.id, sheet.id, { charts });
            notifyMutated();
            return { success: true, summary: `Removed chart "${targetId}" from "${sheet.name}".`, data: { deletedChartId: targetId } };
          }

          if (payload.updateChartId) {
            const targetId = String(payload.updateChartId).trim();
            const existingCharts = sheet.charts || [];
            const idx = existingCharts.findIndex((c) => c.id === targetId);
            if (idx === -1) {
              return { success: false, error: `Chart "${targetId}" was not found on "${sheet.name}".` };
            }
            const prev = existingCharts[idx];
            const anchorCell = typeof payload.anchorCell === 'string' && payload.anchorCell.trim()
              ? payload.anchorCell.trim().toUpperCase()
              : undefined;
            const anchorPos = anchorCell ? resolveCellPixelPosition(sheet, anchorCell) : null;
            if (anchorCell && !anchorPos) {
              return { success: false, error: `Invalid anchorCell coordinate "${anchorCell}".` };
            }
            const nextWidth = payload.width !== undefined ? clampNumber(payload.width, prev.width ?? 460, 200, 1400) : prev.width;
            const nextHeight = payload.height !== undefined ? clampNumber(payload.height, prev.height ?? 310, 140, 900) : prev.height;
            const nextX = typeof payload.x === 'number'
              ? Math.max(0, Math.round(payload.x))
              : anchorPos
                ? anchorPos.x
                : prev.x;
            const nextY = typeof payload.y === 'number'
              ? Math.max(0, Math.round(payload.y))
              : anchorPos
                ? anchorPos.y
                : prev.y;
            const updated: SheetChart = {
              ...prev,
              ...(payload.chartType ? { type: payload.chartType as SheetChart['type'] } : {}),
              ...(payload.title !== undefined ? { title: String(payload.title) } : {}),
              ...(payload.dataRange ? { dataRange: String(payload.dataRange).toUpperCase() } : {}),
              ...(payload.palette ? { palette: String(payload.palette) } : {}),
              ...(typeof payload.showLegend === 'boolean' ? { showLegend: payload.showLegend } : {}),
              ...(typeof payload.showDataLabels === 'boolean' ? { showDataLabels: payload.showDataLabels } : {}),
              ...(anchorCell ? { anchorCell } : {}),
              x: nextX,
              y: nextY,
              width: nextWidth,
              height: nextHeight,
            };
            const charts = existingCharts.map((c, i) => (i === idx ? updated : c));
            store.updateSheetData(doc.id, sheet.id, { charts });
            notifyMutated();
            return {
              success: true,
              summary: `Updated chart "${updated.title}" (${updated.id}) to (${updated.x}, ${updated.y}, ${updated.width}x${updated.height}).`,
              data: { chart: updated },
            };
          }

          const width = clampNumber(payload.width, 460, 200, 1400);
          const height = clampNumber(payload.height, 310, 140, 900);
          const anchorCell = typeof payload.anchorCell === 'string' && payload.anchorCell.trim()
            ? payload.anchorCell.trim().toUpperCase()
            : undefined;
          const anchorPos = anchorCell ? resolveCellPixelPosition(sheet, anchorCell) : null;
          if (anchorCell && !anchorPos) {
            return { success: false, error: `Invalid anchorCell coordinate "${anchorCell}".` };
          }
          const autoPos =
            typeof payload.x === 'number' && typeof payload.y === 'number'
              ? null
              : anchorPos || computeNonOverlappingFloatingPosition(sheet, width, height);
          const x = typeof payload.x === 'number' ? Math.max(0, Math.round(payload.x)) : (autoPos?.x ?? 420);
          const y = typeof payload.y === 'number' ? Math.max(0, Math.round(payload.y)) : (autoPos?.y ?? 60);

          const chart: SheetChart = {
            id: typeof payload.chartId === 'string' && payload.chartId.trim()
              ? payload.chartId.trim()
              : `sc-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
            type: (payload.chartType as SheetChart['type']) || 'column',
            title: String(payload.title || 'Worksheet Chart'),
            dataRange: String(payload.dataRange || 'A1:E6').toUpperCase(),
            palette: String(payload.palette || 'forest'),
            showLegend: payload.showLegend !== false,
            showDataLabels: Boolean(payload.showDataLabels),
            ...(anchorCell ? { anchorCell } : {}),
            x,
            y,
            width,
            height,
          };
          store.updateSheetData(doc.id, sheet.id, { charts: [...(sheet.charts || []), chart] });
          notifyMutated();
          return {
            success: true,
            summary: `Inserted ${chart.type} chart "${chart.title}" at ${anchorCell ? `${anchorCell} ` : ''}(${x}, ${y}, ${width}x${height}).`,
            data: { chart },
          };
        }

        case 'insert_sheet_floating_element': {
          beforeMutate();
          const existing = sheet.floatingElements || [];
          if (payload.deleteElementId) {
            const targetId = String(payload.deleteElementId).trim();
            const remaining = existing.filter((el) => el.id !== targetId);
            if (remaining.length === existing.length) {
              return { success: false, error: `Floating element "${targetId}" was not found on "${sheet.name}".` };
            }
            store.updateSheetData(doc.id, sheet.id, { floatingElements: remaining });
            notifyMutated();
            return {
              success: true,
              summary: `Deleted floating element "${targetId}" from "${sheet.name}".`,
              data: { deletedElementId: targetId },
            };
          }

          if (payload.updateElementId) {
            const targetId = String(payload.updateElementId).trim();
            const idx = existing.findIndex((el) => el.id === targetId);
            if (idx === -1) {
              return { success: false, error: `Floating element "${targetId}" was not found on "${sheet.name}".` };
            }
            const prev = existing[idx];
            const anchorCell = typeof payload.anchorCell === 'string' && payload.anchorCell.trim()
              ? payload.anchorCell.trim().toUpperCase()
              : undefined;
            const anchorPos = anchorCell ? resolveCellPixelPosition(sheet, anchorCell) : null;
            if (anchorCell && !anchorPos) {
              return { success: false, error: `Invalid anchorCell coordinate "${anchorCell}".` };
            }
            const width = payload.width !== undefined ? clampNumber(payload.width, prev.width, 80, 1400) : prev.width;
            const height = payload.height !== undefined ? clampNumber(payload.height, prev.height, 40, 900) : prev.height;
            const x = typeof payload.x === 'number' ? Math.max(0, Math.round(payload.x)) : (anchorPos ? anchorPos.x : prev.x);
            const y = typeof payload.y === 'number' ? Math.max(0, Math.round(payload.y)) : (anchorPos ? anchorPos.y : prev.y);
            const updated: SheetFloatingElement = {
              ...prev,
              ...(payload.kind ? { kind: payload.kind as SheetFloatingElementKind } : {}),
              ...(payload.shape ? { shape: payload.shape as SheetFloatingShapeKind } : {}),
              ...(payload.title !== undefined ? { title: String(payload.title) } : {}),
              ...(payload.text !== undefined ? { text: String(payload.text) } : {}),
              ...(payload.subtitle !== undefined ? { subtitle: String(payload.subtitle) } : {}),
              ...(payload.src !== undefined ? { src: String(payload.src) } : {}),
              ...(payload.alt !== undefined ? { alt: String(payload.alt) } : {}),
              ...(payload.fit === 'cover' || payload.fit === 'contain' ? { fit: payload.fit } : {}),
              ...(payload.bg !== undefined ? { bg: String(payload.bg) } : {}),
              ...(payload.color !== undefined ? { color: String(payload.color) } : {}),
              ...(payload.borderColor !== undefined ? { borderColor: String(payload.borderColor) } : {}),
              ...(payload.borderWidth !== undefined ? { borderWidth: Number(payload.borderWidth) } : {}),
              ...(payload.borderRadius !== undefined ? { borderRadius: Number(payload.borderRadius) } : {}),
              ...(payload.fontSize !== undefined ? { fontSize: Number(payload.fontSize) } : {}),
              ...(typeof payload.bold === 'boolean' ? { bold: payload.bold } : {}),
              ...(payload.align === 'left' || payload.align === 'center' || payload.align === 'right' ? { align: payload.align } : {}),
              ...(typeof payload.opacity === 'number' ? { opacity: Math.max(0.1, Math.min(1, payload.opacity)) } : {}),
              ...(typeof payload.zIndex === 'number' ? { zIndex: Math.round(payload.zIndex) } : {}),
              ...(anchorCell ? { anchorCell } : {}),
              x,
              y,
              width,
              height,
            };
            store.updateSheetData(doc.id, sheet.id, {
              floatingElements: existing.map((el, i) => (i === idx ? updated : el)),
            });
            notifyMutated();
            return {
              success: true,
              summary: `Updated floating ${updated.kind} "${updated.title || updated.id}" at (${x}, ${y}, ${width}x${height}).`,
              data: { floatingElement: updated },
            };
          }

          const kind = (String(payload.kind || 'callout') as SheetFloatingElementKind);
          const defaultW = kind === 'kpi_card' ? 240 : kind === 'image' ? 320 : 280;
          const defaultH = kind === 'kpi_card' ? 116 : kind === 'image' ? 200 : 140;
          const width = clampNumber(payload.width, defaultW, 80, 1400);
          const height = clampNumber(payload.height, defaultH, 40, 900);
          const anchorCell = typeof payload.anchorCell === 'string' && payload.anchorCell.trim()
            ? payload.anchorCell.trim().toUpperCase()
            : undefined;
          const anchorPos = anchorCell ? resolveCellPixelPosition(sheet, anchorCell) : null;
          if (anchorCell && !anchorPos) {
            return { success: false, error: `Invalid anchorCell coordinate "${anchorCell}".` };
          }
          const autoPos =
            typeof payload.x === 'number' && typeof payload.y === 'number'
              ? null
              : anchorPos || computeNonOverlappingFloatingPosition(sheet, width, height);
          const x = typeof payload.x === 'number' ? Math.max(0, Math.round(payload.x)) : (autoPos?.x ?? 420);
          const y = typeof payload.y === 'number' ? Math.max(0, Math.round(payload.y)) : (autoPos?.y ?? 60);

          const element: SheetFloatingElement = {
            id: typeof payload.elementId === 'string' && payload.elementId.trim()
              ? payload.elementId.trim()
              : `sf-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
            kind,
            ...(payload.shape ? { shape: payload.shape as SheetFloatingShapeKind } : {}),
            ...(payload.title !== undefined ? { title: String(payload.title) } : {}),
            ...(payload.text !== undefined ? { text: String(payload.text) } : {}),
            ...(payload.subtitle !== undefined ? { subtitle: String(payload.subtitle) } : {}),
            ...(payload.src !== undefined ? { src: String(payload.src) } : {}),
            ...(payload.alt !== undefined ? { alt: String(payload.alt) } : {}),
            ...(payload.fit === 'cover' || payload.fit === 'contain' ? { fit: payload.fit } : {}),
            ...(anchorCell ? { anchorCell } : {}),
            x,
            y,
            width,
            height,
            ...(payload.bg !== undefined ? { bg: String(payload.bg) } : {}),
            ...(payload.color !== undefined ? { color: String(payload.color) } : {}),
            ...(payload.borderColor !== undefined ? { borderColor: String(payload.borderColor) } : {}),
            ...(payload.borderWidth !== undefined ? { borderWidth: Number(payload.borderWidth) } : {}),
            ...(payload.borderRadius !== undefined ? { borderRadius: Number(payload.borderRadius) } : {}),
            ...(payload.fontSize !== undefined ? { fontSize: Number(payload.fontSize) } : {}),
            ...(typeof payload.bold === 'boolean' ? { bold: payload.bold } : {}),
            ...(payload.align === 'left' || payload.align === 'center' || payload.align === 'right' ? { align: payload.align } : {}),
            ...(typeof payload.opacity === 'number' ? { opacity: Math.max(0.1, Math.min(1, payload.opacity)) } : {}),
            ...(typeof payload.zIndex === 'number' ? { zIndex: Math.round(payload.zIndex) } : {}),
          };
          store.updateSheetData(doc.id, sheet.id, { floatingElements: [...existing, element] });
          notifyMutated();
          return {
            success: true,
            summary: `Inserted floating ${kind} "${element.title || element.text?.slice(0, 30) || element.id}" at ${anchorCell ? `${anchorCell} ` : ''}(${x}, ${y}, ${width}x${height}).`,
            data: { floatingElement: element },
          };
        }

        case 'insert_cell_image': {
          const p = parseCoord(String(payload.coord || 'A1'));
          if (!p) return { success: false, error: 'Invalid target cell coordinate.' };
          const coord = formatCoord(p.col, p.row);
          const src = String(payload.src || '').trim();
          if (!src) return { success: false, error: 'Image src URL or data URI is required.' };
          beforeMutate();
          const rowH = Math.max(sheet.rowProps?.[p.row]?.height || 26, Number(payload.rowHeight || 96));
          const colLetter = colIndexToLetter(p.col);
          const colW = Math.max(sheet.colProps?.[colLetter]?.width || 104, Number(payload.colWidth || 140));
          store.updateSheetCells(doc.id, sheet.id, {
            [coord]: {
              image: {
                src,
                alt: String(payload.alt || 'Cell image'),
                fit: payload.fit === 'cover' ? 'cover' : 'contain',
              },
            },
          });
          store.updateSheetData(doc.id, sheet.id, {
            rowProps: { ...(sheet.rowProps || {}), [p.row]: { ...(sheet.rowProps?.[p.row] || {}), height: rowH } },
            colProps: { ...(sheet.colProps || {}), [colLetter]: { ...(sheet.colProps?.[colLetter] || {}), width: colW } },
          });
          notifyMutated();
          return { success: true, summary: `Inserted image into cell ${coord}.` };
        }

        case 'insert_sparkline': {
          const p = parseCoord(String(payload.coord || ''));
          if (!p) return { success: false, error: 'Invalid target cell coordinate for sparkline.' };
          const coord = formatCoord(p.col, p.row);
          const range = String(payload.dataRange || '').toUpperCase();
          if (!range) return { success: false, error: 'dataRange is required for sparkline.' };
          beforeMutate();
          store.updateSheetCells(doc.id, sheet.id, {
            [coord]: {
              sparkline: {
                range,
                type: (payload.sparklineType as 'line' | 'bar' | 'winloss') || 'line',
                color: (payload.color as string) || '#245C45',
              },
            },
          });
          notifyMutated();
          return { success: true, summary: `Inserted ${payload.sparklineType || 'line'} sparkline in ${coord} for ${range}.` };
        }

        case 'manage_sheet_tabs': {
          const op = String(payload.operation || '');
          beforeMutate();
          if (op === 'add') {
            const id = store.addSheetTab(doc.id, String(payload.name || `Sheet ${doc.sheets.length + 1}`));
            return { success: true, summary: `Added new sheet tab "${payload.name || 'New Sheet'}" (${id}).` };
          }
          if (!sheet) return { success: false, error: 'Target sheet not found.' };
          if (op === 'rename') {
            store.renameSheetTab(doc.id, sheet.id, String(payload.newName || payload.name || sheet.name));
            return { success: true, summary: `Renamed sheet to "${payload.newName || payload.name}".` };
          }
          if (op === 'duplicate') {
            store.duplicateSheetTab(doc.id, sheet.id);
            return { success: true, summary: `Duplicated sheet "${sheet.name}".` };
          }
          if (op === 'delete') {
            if (doc.sheets.length <= 1) return { success: false, error: 'Cannot delete the only worksheet.' };
            store.deleteSheetTab(doc.id, sheet.id);
            return { success: true, summary: `Deleted sheet "${sheet.name}".` };
          }
          if (op === 'switch') {
            store.updateSpreadsheet(doc.id, { activeSheetId: sheet.id });
            return { success: true, summary: `Switched active sheet to "${sheet.name}".` };
          }
          if (op === 'tab_color') {
            store.setSheetTabColor(doc.id, sheet.id, payload.color ? String(payload.color) : undefined);
            return { success: true, summary: `Updated tab color for "${sheet.name}".` };
          }
          if (op === 'protect' || op === 'unprotect') {
            store.updateSheetData(doc.id, sheet.id, { protected: op === 'protect' });
            return { success: true, summary: `${op === 'protect' ? 'Protected' : 'Unprotected'} sheet "${sheet.name}".` };
          }
          return { success: false, error: `Unknown sheet tab operation "${op}".` };
        }

        case 'manage_named_ranges': {
          const name = String(payload.name || '').trim().replace(/[^A-Za-z0-9_]/g, '_');
          if (!name) return { success: false, error: 'Range name is required.' };
          const next = { ...(doc.namedRanges || {}) };
          if (payload.delete) {
            delete next[name];
            store.updateSpreadsheet(doc.id, { namedRanges: next });
            return { success: true, summary: `Deleted named range "${name}".` };
          }
          const ref = String(payload.range || '').trim().toUpperCase();
          if (!ref) return { success: false, error: 'Target range is required.' };
          next[name] = ref;
          store.updateSpreadsheet(doc.id, { namedRanges: next });
          return { success: true, summary: `Defined named range "${name}" = ${ref}.` };
        }

        case 'set_sheet_view_settings': {
          beforeMutate();
          const patch: Partial<SheetData> = {};
          if (payload.freezeRows !== undefined || payload.freezeCols !== undefined) {
            const fr = Number(payload.freezeRows || 0);
            const fc = Number(payload.freezeCols || 0);
            patch.frozenPanes = fr === 0 && fc === 0 ? undefined : { row: fr, col: fc };
          }
          if (typeof payload.gridlinesVisible === 'boolean') patch.gridlinesVisible = payload.gridlinesVisible;
          if (typeof payload.headingsVisible === 'boolean') patch.headingsVisible = payload.headingsVisible;
          if (typeof payload.pageOrientation === 'string') patch.pageOrientation = payload.pageOrientation as any;
          if (typeof payload.pageSize === 'string') patch.pageSize = payload.pageSize as any;
          if (typeof payload.pageMargins === 'string') patch.pageMargins = payload.pageMargins as any;
          if (payload.printArea !== undefined) patch.printArea = payload.printArea ? String(payload.printArea) : undefined;
          if (typeof payload.colLetter === 'string' && typeof payload.colWidth === 'number') {
            const colL = payload.colLetter.toUpperCase();
            patch.colProps = { ...(sheet.colProps || {}), [colL]: { ...(sheet.colProps?.[colL] || {}), width: payload.colWidth } };
          }
          if (typeof payload.rowNum === 'number' && typeof payload.rowHeight === 'number') {
            patch.rowProps = { ...(sheet.rowProps || {}), [payload.rowNum]: { ...(sheet.rowProps?.[payload.rowNum] || {}), height: payload.rowHeight } };
          }
          store.updateSheetData(doc.id, sheet.id, patch);
          notifyMutated();
          return { success: true, summary: `Updated sheet view/layout settings for "${sheet.name}".` };
        }

        case 'set_data_validation': {
          const parsed = parseRange(String(payload.range || ''));
          if (!parsed) return { success: false, error: 'Invalid range for data validation.' };
          beforeMutate();
          const coords = expandRangeCoords(parsed, 5000);
          const updates: Record<string, Partial<CellData>> = {};
          const dv: CellData['dataValidation'] = payload.clear
            ? undefined
            : {
                type: (payload.validationType as any) || 'list',
                values: Array.isArray(payload.values) ? payload.values.map(String) : undefined,
                min: typeof payload.min === 'number' ? payload.min : undefined,
                max: typeof payload.max === 'number' ? payload.max : undefined,
              };
          for (const c of coords) updates[c] = { dataValidation: dv };
          store.updateSheetCells(doc.id, sheet.id, updates);
          notifyMutated();
          return { success: true, summary: `${payload.clear ? 'Cleared' : 'Applied'} data validation on ${payload.range}.` };
        }

        case 'find_and_replace_in_sheet': {
          const find = String(payload.find || '');
          const replace = String(payload.replace ?? '');
          if (!find) return { success: false, error: 'find text is required.' };
          const re = new RegExp(find.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), payload.matchCase ? 'g' : 'gi');
          const updates: Record<string, Partial<CellData>> = {};
          let count = 0;
          for (const [coord, cell] of Object.entries(sheet.cells)) {
            if (cell.value && re.test(cell.value)) {
              re.lastIndex = 0;
              updates[coord] = { value: cell.value.replace(re, replace) };
              count++;
            }
          }
          if (count > 0) {
            beforeMutate();
            store.updateSheetCells(doc.id, sheet.id, updates);
            notifyMutated();
          }
          return { success: true, summary: `Replaced ${count} cell occurrence(s) of "${find}" with "${replace}".` };
        }

        case 'remove_duplicates': {
          const parsed = parseRange(String(payload.range || ''));
          if (!parsed) return { success: false, error: 'Invalid range for remove duplicates.' };
          beforeMutate();
          const norm = normalizeRange(parsed.start, parsed.end);
          const hasHeader = payload.hasHeader !== false;
          const startR = hasHeader && norm.end.row > norm.start.row ? norm.start.row + 1 : norm.start.row;
          const cols = Array.isArray(payload.columns)
            ? (payload.columns as string[]).map((c) => colLetterToIndex(c))
            : Array.from({ length: norm.end.col - norm.start.col + 1 }, (_, i) => norm.start.col + i);
          const seen = new Set<string>();
          const updates: Record<string, Partial<CellData> | null> = {};
          let removed = 0;
          for (let r = startR; r <= norm.end.row; r++) {
            const key = cols.map((c) => sheet.cells[formatCoord(c, r)]?.value || '').join('||');
            if (seen.has(key)) {
              removed++;
              for (let c = norm.start.col; c <= norm.end.col; c++) updates[formatCoord(c, r)] = null;
            } else {
              seen.add(key);
            }
          }
          store.updateSheetCells(doc.id, sheet.id, updates);
          notifyMutated();
          return { success: true, summary: `Removed ${removed} duplicate row(s) in ${payload.range}.` };
        }

        case 'export_workbook': {
          const fmt = (String(payload.format || 'xlsx').toLowerCase()) as 'xlsx' | 'csv' | 'tsv' | 'html';
          hook?.onExport?.(fmt);
          return { success: true, summary: `Triggered ${fmt.toUpperCase()} export for "${doc.title}".` };
        }

        default:
          return { success: false, error: `Unknown spreadsheet action "${action}".` };
      }
    } catch (err: any) {
      return { success: false, error: err?.message || 'Failed to apply spreadsheet edit.' };
    }
}

export function executeSheetActionOnDoc(
  doc: SpreadsheetItem,
  action: string,
  payload: Record<string, unknown>,
  onCommitDoc: (nextDoc: SpreadsheetItem) => void,
  hook?: SheetLiveHooks
): EditorActionResult {
  const { mutator } = createShadowSheetMutator(doc, onCommitDoc);
  return executeSheetActionWithMutator(doc, action, payload, mutator, hook);
}

class SpreadsheetEditorRegistry {
  private hooks = new Map<string, SheetLiveHooks>();
  private batchDepth = new Map<string, number>();
  private batchSnapshotTaken = new Map<string, boolean>();

  public register(sheetDocId: string, hooks: SheetLiveHooks) {
    this.hooks.set(sheetDocId, hooks);
  }

  public unregister(sheetDocId: string) {
    this.hooks.delete(sheetDocId);
  }

  public getHooks(sheetDocId: string): SheetLiveHooks | undefined {
    return this.hooks.get(sheetDocId);
  }

  /**
   * Begins an AI or multi-step batch so all subsequent mutations collapse into ONE undo unit.
   */
  public beginAiBatch(sheetDocId: string) {
    const cur = this.batchDepth.get(sheetDocId) || 0;
    if (cur === 0) {
      this.batchSnapshotTaken.set(sheetDocId, false);
    }
    this.batchDepth.set(sheetDocId, cur + 1);
  }

  public endAiBatch(sheetDocId: string) {
    const cur = this.batchDepth.get(sheetDocId) || 0;
    if (cur <= 1) {
      this.batchDepth.delete(sheetDocId);
      this.batchSnapshotTaken.delete(sheetDocId);
    } else {
      this.batchDepth.set(sheetDocId, cur - 1);
    }
  }

  private captureBeforeMutation(sheetDocId: string, hook?: SheetLiveHooks) {
    const depth = this.batchDepth.get(sheetDocId) || 0;
    if (depth > 0) {
      if (!this.batchSnapshotTaken.get(sheetDocId)) {
        this.batchSnapshotTaken.set(sheetDocId, true);
        hook?.onBeforeMutation?.();
      }
      return;
    }
    hook?.onBeforeMutation?.();
  }

  public executeSheetAction(
    action: string,
    payload: Record<string, unknown>,
    sheetDocId: string
  ): EditorActionResult {
    const store = useWorkspaceStore.getState();
    const doc = store.sheets.find((s) => s.id === sheetDocId);
    if (!doc) {
      return { success: false, error: `Active spreadsheet "${sheetDocId}" not found.` };
    }

    const hook = this.hooks.get(sheetDocId);
    const wrappedHook: SheetLiveHooks | undefined = hook
      ? {
          ...hook,
          onBeforeMutation: () => this.captureBeforeMutation(sheetDocId, hook),
        }
      : undefined;

    return executeSheetActionWithMutator(doc, action, payload, store, wrappedHook);
  }

  public summarizeActiveWorkbook(sheetDocId: string) {
    const store = useWorkspaceStore.getState();
    const doc = store.sheets.find((s) => s.id === sheetDocId);
    if (!doc) return null;
    return summarizeWorkbookDoc(doc);
  }
}

export const sheetRegistry = new SpreadsheetEditorRegistry();
export type { SpreadsheetItem };

