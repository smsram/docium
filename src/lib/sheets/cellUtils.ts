import { CellData, SheetData } from '@/lib/types';

export interface CellCoord {
  col: number; // 0-based
  row: number; // 1-based
}

export interface CellRange {
  start: CellCoord;
  end: CellCoord;
}

export function colIndexToLetter(index: number): string {
  let n = Math.max(0, Math.floor(index)) + 1;
  let out = '';
  while (n > 0) {
    const rem = (n - 1) % 26;
    out = String.fromCharCode(65 + rem) + out;
    n = Math.floor((n - 1) / 26);
  }
  return out || 'A';
}

export function colLetterToIndex(letters: string): number {
  const clean = letters.replace(/[^A-Za-z]/g, '').toUpperCase();
  if (!clean) return 0;
  let col = 0;
  for (let i = 0; i < clean.length; i++) {
    col = col * 26 + (clean.charCodeAt(i) - 64);
  }
  return Math.max(0, col - 1);
}

export function parseCoord(coord: string): CellCoord | null {
  const m = coord.trim().toUpperCase().match(/^\$?([A-Z]{1,3})\$?(\d+)$/);
  if (!m) return null;
  const row = parseInt(m[2], 10);
  if (!Number.isFinite(row) || row < 1) return null;
  return { col: colLetterToIndex(m[1]), row };
}

export function formatCoord(col: number, row: number): string {
  return `${colIndexToLetter(col)}${Math.max(1, row)}`;
}

export function normalizeRange(a: CellCoord, b: CellCoord): CellRange {
  return {
    start: { col: Math.min(a.col, b.col), row: Math.min(a.row, b.row) },
    end: { col: Math.max(a.col, b.col), row: Math.max(a.row, b.row) },
  };
}

export function parseRange(rangeStr: string): CellRange | null {
  const clean = rangeStr.trim().toUpperCase();
  const parts = clean.split(':');
  if (parts.length === 1) {
    const c = parseCoord(parts[0]);
    return c ? { start: c, end: c } : null;
  }
  if (parts.length === 2) {
    const a = parseCoord(parts[0]);
    const b = parseCoord(parts[1]);
    if (a && b) return normalizeRange(a, b);
    // Support column ranges like A:C or row ranges like 1:5
    const colOnlyA = parts[0].match(/^\$?([A-Z]{1,3})$/);
    const colOnlyB = parts[1].match(/^\$?([A-Z]{1,3})$/);
    if (colOnlyA && colOnlyB) {
      return normalizeRange(
        { col: colLetterToIndex(colOnlyA[1]), row: 1 },
        { col: colLetterToIndex(colOnlyB[1]), row: 1048576 }
      );
    }
    const rowOnlyA = parts[0].match(/^\$?(\d+)$/);
    const rowOnlyB = parts[1].match(/^\$?(\d+)$/);
    if (rowOnlyA && rowOnlyB) {
      return normalizeRange(
        { col: 0, row: parseInt(rowOnlyA[1], 10) },
        { col: 255, row: parseInt(rowOnlyB[1], 10) }
      );
    }
  }
  return null;
}

export function formatRange(range: CellRange): string {
  const n = normalizeRange(range.start, range.end);
  const s = formatCoord(n.start.col, n.start.row);
  const e = formatCoord(n.end.col, n.end.row);
  return s === e ? s : `${s}:${e}`;
}

export function isCoordInRange(coord: CellCoord, range: CellRange): boolean {
  const n = normalizeRange(range.start, range.end);
  return (
    coord.col >= n.start.col &&
    coord.col <= n.end.col &&
    coord.row >= n.start.row &&
    coord.row <= n.end.row
  );
}

export function expandRangeCoords(range: CellRange, maxCells = 25000): string[] {
  const n = normalizeRange(range.start, range.end);
  const out: string[] = [];
  for (let r = n.start.row; r <= n.end.row; r++) {
    for (let c = n.start.col; c <= n.end.col; c++) {
      out.push(formatCoord(c, r));
      if (out.length >= maxCells) return out;
    }
  }
  return out;
}

/**
 * Shift relative cell references inside an Excel formula by (deltaCol, deltaRow).
 * Respects $ locks ($A$1, $A1, A$1).
 */
export function shiftFormulaReferences(formula: string, deltaCol: number, deltaRow: number): string {
  if (!formula.startsWith('=')) return formula;
  // Match cell refs outside double-quoted string literals
  let out = '';
  let inQuotes = false;
  let i = 0;
  while (i < formula.length) {
    const ch = formula[i];
    if (ch === '"') {
      inQuotes = !inQuotes;
      out += ch;
      i++;
      continue;
    }
    if (inQuotes) {
      out += ch;
      i++;
      continue;
    }
    // Check if preceded by identifier character or '!' handled safely
    const slice = formula.slice(i);
    const refMatch = slice.match(/^(\$?)([A-Z]{1,3})(\$?)(\d+)(?![A-Z0-9_(])/i);
    const prevChar = i > 0 ? formula[i - 1] : '';
    const isValidStart = !/[A-Za-z0-9_.]/.test(prevChar);
    if (refMatch && isValidStart) {
      const colLock = refMatch[1] === '$';
      const colStr = refMatch[2].toUpperCase();
      const rowLock = refMatch[3] === '$';
      const rowNum = parseInt(refMatch[4], 10);

      const newColIdx = colLock ? colLetterToIndex(colStr) : Math.max(0, colLetterToIndex(colStr) + deltaCol);
      const newRowNum = rowLock ? rowNum : Math.max(1, rowNum + deltaRow);

      out += `${colLock ? '$' : ''}${colIndexToLetter(newColIdx)}${rowLock ? '$' : ''}${newRowNum}`;
      i += refMatch[0].length;
      continue;
    }
    out += ch;
    i++;
  }
  return out;
}

const MONTHS_SHORT = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const MONTHS_FULL = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const DAYS_SHORT = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const DAYS_FULL = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

/**
 * Generates Excel-like AutoFill values given seed values along an axis.
 */
export function generateAutoFillValue(
  seedCells: (CellData | undefined)[],
  stepOffset: number, // positive = forward from last seed; negative = backward from first seed
  deltaCol: number,
  deltaRow: number
): Partial<CellData> {
  const len = seedCells.length;
  if (len === 0) return { value: '' };

  const refIdx = stepOffset > 0 ? (stepOffset - 1) % len : ((stepOffset % len) + len) % len;
  const templateCell = seedCells[refIdx];
  const baseStyle: Partial<CellData> = templateCell
    ? {
        bold: templateCell.bold,
        italic: templateCell.italic,
        underline: templateCell.underline,
        strikethrough: templateCell.strikethrough,
        fontFamily: templateCell.fontFamily,
        fontSize: templateCell.fontSize,
        color: templateCell.color,
        align: templateCell.align,
        verticalAlign: templateCell.verticalAlign,
        wrapText: templateCell.wrapText,
        bg: templateCell.bg,
        format: templateCell.format,
        decimalPlaces: templateCell.decimalPlaces,
        currencySymbol: templateCell.currencySymbol,
        customFormat: templateCell.customFormat,
      }
    : {};

  const rawValues = seedCells.map((c) => c?.value ?? '');
  const first = rawValues[0];

  // 1. Formula: copy with shifted references relative to the template cell
  if (templateCell?.value?.startsWith('=')) {
    return {
      ...baseStyle,
      value: shiftFormulaReferences(templateCell.value, deltaCol, deltaRow),
    };
  }

  // 2. Numeric sequence detection across seeds
  const nums = rawValues.map((v) => (/^-?\d+(\.\d+)?$/.test(v.trim()) ? parseFloat(v.trim()) : NaN));
  if (nums.every((n) => !Number.isNaN(n))) {
    if (len === 1) {
      // Excel default: dragging single plain number copies it (or if user holds Ctrl increments; keep series for dates/Q patterns, copy single number unless step is obvious? Wait: in Sheets/Excel people often expect single number copy, or linear if >=2 numbers. Let's check: if 1 seed number, copy value just like Excel!)
      return { ...baseStyle, value: String(nums[0]) };
    }
    const step = nums[1] - nums[0];
    const isLinear = nums.every((n, idx) => idx === 0 || Math.abs((n - nums[idx - 1]) - step) < 1e-9);
    if (isLinear) {
      const val =
        stepOffset > 0
          ? nums[len - 1] + step * stepOffset
          : nums[0] + step * stepOffset;
      const clean = Math.round(val * 1e10) / 1e10;
      return { ...baseStyle, value: String(clean) };
    }
  }

  // 3. Built-in cyclic lists (Months, Weekdays)
  const checkCyclic = (list: string[]): string | null => {
    const idx = list.findIndex((item) => item.toLowerCase() === first.trim().toLowerCase());
    if (idx === -1) return null;
    let step = 1;
    if (len >= 2) {
      const idx2 = list.findIndex((item) => item.toLowerCase() === rawValues[1].trim().toLowerCase());
      if (idx2 !== -1) step = idx2 - idx;
    }
    const baseIdx = stepOffset > 0 ? list.findIndex((i) => i.toLowerCase() === rawValues[len - 1].trim().toLowerCase()) : idx;
    const targetIdx = (((baseIdx + step * stepOffset) % list.length) + list.length) % list.length;
    const matched = list[targetIdx];
    if (first === first.toUpperCase()) return matched.toUpperCase();
    if (first === first.toLowerCase()) return matched.toLowerCase();
    return matched;
  };

  const monthFull = checkCyclic(MONTHS_FULL);
  if (monthFull) return { ...baseStyle, value: monthFull };
  const monthShort = checkCyclic(MONTHS_SHORT);
  if (monthShort) return { ...baseStyle, value: monthShort };
  const dayFull = checkCyclic(DAYS_FULL);
  if (dayFull) return { ...baseStyle, value: dayFull };
  const dayShort = checkCyclic(DAYS_SHORT);
  if (dayShort) return { ...baseStyle, value: dayShort };

  // 4. Text with trailing number (e.g. "Q1" -> "Q2", "Item 1" -> "Item 2", "Week 1" -> "Week 2")
  const textNumMatch = (rawValues[len - 1] || '').trim().match(/^(.*?)(\d+)$/);
  if (textNumMatch && stepOffset > 0) {
    const prefix = textNumMatch[1];
    const startNum = parseInt(textNumMatch[2], 10);
    let step = 1;
    if (len >= 2) {
      const prevMatch = rawValues[len - 2].trim().match(/^(.*?)(\d+)$/);
      if (prevMatch && prevMatch[1] === prefix) {
        step = startNum - parseInt(prevMatch[2], 10);
      }
    }
    return { ...baseStyle, value: `${prefix}${startNum + step * stepOffset}` };
  }

  // 5. Fallback: repeat seed pattern
  return { ...baseStyle, value: templateCell?.value || '' };
}

/**
 * Determine effective merged anchor or skip state for a cell coordinate in a SheetData.
 */
export function getMergeMap(sheet: SheetData): {
  anchors: Map<string, { colSpan: number; rowSpan: number; rangeStr: string }>;
  hiddenByMerge: Set<string>;
} {
  const anchors = new Map<string, { colSpan: number; rowSpan: number; rangeStr: string }>();
  const hiddenByMerge = new Set<string>();

  for (const rStr of sheet.mergedRanges || []) {
    const range = parseRange(rStr);
    if (!range) continue;
    const colSpan = range.end.col - range.start.col + 1;
    const rowSpan = range.end.row - range.start.row + 1;
    if (colSpan <= 1 && rowSpan <= 1) continue;
    const anchorCoord = formatCoord(range.start.col, range.start.row);
    anchors.set(anchorCoord, { colSpan, rowSpan, rangeStr: rStr });
    for (let r = range.start.row; r <= range.end.row; r++) {
      for (let c = range.start.col; c <= range.end.col; c++) {
        const coord = formatCoord(c, r);
        if (coord !== anchorCoord) hiddenByMerge.add(coord);
      }
    }
  }

  return { anchors, hiddenByMerge };
}

export function rangeToTsv(
  sheet: SheetData,
  range: CellRange,
  getDisplayValue: (coord: string) => string,
  includeFormulas = false
): string {
  const n = normalizeRange(range.start, range.end);
  const rows: string[] = [];
  for (let r = n.start.row; r <= n.end.row; r++) {
    const cols: string[] = [];
    for (let c = n.start.col; c <= n.end.col; c++) {
      const coord = formatCoord(c, r);
      const cell = sheet.cells[coord];
      cols.push(includeFormulas ? cell?.value || '' : getDisplayValue(coord));
    }
    rows.push(cols.join('\t'));
  }
  return rows.join('\n');
}

export const DEFAULT_COL_WIDTH = 104;
export const DEFAULT_ROW_HEIGHT = 26;
export const ROW_HEADER_WIDTH = 46;
export const COL_HEADER_HEIGHT = 26;

/**
 * Convert a cell coordinate (e.g. "H6") to its top-left pixel coordinates
 * inside the scrollable SpreadsheetGrid container, accounting for hidden
 * rows/cols, custom widths/heights, and row/column headings.
 */
export function resolveCellPixelPosition(
  sheet: SheetData,
  coordStr: string
): { x: number; y: number } | null {
  const parsed = parseCoord(coordStr);
  if (!parsed) return null;
  const showHeadings = sheet.headingsVisible !== false;
  let x = showHeadings ? ROW_HEADER_WIDTH : 0;
  for (let c = 0; c < parsed.col; c++) {
    const colLetter = colIndexToLetter(c);
    const cp = sheet.colProps?.[colLetter];
    if (cp?.hidden) continue;
    x += cp?.width || DEFAULT_COL_WIDTH;
  }
  let y = showHeadings ? COL_HEADER_HEIGHT : 0;
  for (let r = 1; r < parsed.row; r++) {
    const rp = sheet.rowProps?.[r];
    if (rp?.hidden) continue;
    y += rp?.height || DEFAULT_ROW_HEIGHT;
  }
  return { x: Math.round(x), y: Math.round(y) };
}

/**
 * Find a non-overlapping canvas position for a new floating chart or element,
 * placing it cleanly beside populated data columns or tiling neatly alongside
 * existing charts/floating elements without stacking on top of them.
 */
export function computeNonOverlappingFloatingPosition(
  sheet: SheetData,
  width: number,
  height: number
): { x: number; y: number } {
  const existingBoxes: Array<{ x: number; y: number; w: number; h: number }> = [
    ...(sheet.charts || []).map((c) => ({
      x: c.x ?? 420,
      y: c.y ?? 60,
      w: c.width ?? 460,
      h: c.height ?? 310,
    })),
    ...(sheet.floatingElements || []).map((el) => ({
      x: el.x,
      y: el.y,
      w: el.width,
      h: el.height,
    })),
  ];

  // Start to the right of populated columns (at least col G or past max populated col + 1)
  let maxPopCol = 5;
  for (const [k, cell] of Object.entries(sheet.cells || {})) {
    if (!cell?.value && !cell?.image && !cell?.sparkline) continue;
    const c = parseCoord(k);
    if (c && c.col > maxPopCol) maxPopCol = Math.min(c.col, 14);
  }
  const anchorPos = resolveCellPixelPosition(sheet, formatCoord(maxPopCol + 1, 2));
  const baseX = anchorPos ? anchorPos.x + 12 : 420;
  const headerTop = (sheet.headingsVisible !== false ? COL_HEADER_HEIGHT : 0) + 16;

  if (existingBoxes.length === 0) {
    return { x: baseX, y: headerTop };
  }

  const overlaps = (cx: number, cy: number) =>
    existingBoxes.some(
      (b) =>
        cx < b.x + b.w + 16 &&
        cx + width + 16 > b.x &&
        cy < b.y + b.h + 16 &&
        cy + height + 16 > b.y
    );

  // Try a 2-column grid of candidate slots starting at (baseX, headerTop)
  for (let rowSlot = 0; rowSlot < 12; rowSlot++) {
    for (let colSlot = 0; colSlot < 2; colSlot++) {
      const cx = baseX + colSlot * (Math.max(width, 320) + 24);
      const cy = headerTop + rowSlot * 190;
      if (!overlaps(cx, cy)) {
        return { x: cx, y: cy };
      }
    }
  }

  const lowestBottom = existingBoxes.reduce((m, b) => Math.max(m, b.y + b.h), headerTop);
  return { x: baseX, y: lowestBottom + 24 };
}

