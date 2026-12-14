import { SheetData } from '@/lib/types';
import {
  colIndexToLetter,
  formatCoord,
  getMergeMap,
  parseCoord,
  parseRange,
} from './cellUtils';
import { formatCellValue, isNumericValue } from './numberFormat';
import { evaluateConditionalFormattingForCell } from './conditionalFormat';
import { resolveFontFamilyValue } from '@/lib/editor/fontCatalog';

export interface PrintSpreadsheetOptions {
  title: string;
  sheet: SheetData;
  allSheets: SheetData[];
  evaluatedMap: Map<string, string>;
  showFormulas?: boolean;
}

const DEFAULT_COL_WIDTH = 104;
const DEFAULT_ROW_HEIGHT = 26;

function escapeHtml(s: string): string {
  return s
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function borderToCss(b?: { style?: string; color?: string }): string | undefined {
  if (!b || !b.style || b.style === 'none') return undefined;
  const w = b.style === 'thick' ? '2.5px' : b.style === 'medium' ? '1.8px' : b.style === 'double' ? '3px' : '1px';
  const s = b.style === 'dashed' ? 'dashed' : b.style === 'dotted' ? 'dotted' : b.style === 'double' ? 'double' : 'solid';
  return `${w} ${s} ${b.color || '#171C19'}`;
}

function resolveMarginMm(preset?: SheetData['pageMargins']): number {
  if (preset === 'narrow') return 8;
  if (preset === 'wide') return 24;
  return 15;
}

function buildSparklineSvgString(
  sheet: SheetData,
  evaluatedMap: Map<string, string>,
  rangeStr: string,
  type: 'line' | 'bar' | 'winloss',
  color = '#245C45'
): string {
  const parsed = parseRange(rangeStr);
  if (!parsed) return '';
  const vals: number[] = [];
  for (let r = parsed.start.row; r <= parsed.end.row && vals.length < 60; r++) {
    for (let c = parsed.start.col; c <= parsed.end.col && vals.length < 60; c++) {
      const coord = formatCoord(c, r);
      const raw = evaluatedMap.get(`${sheet.id}::${coord}`) ?? sheet.cells[coord]?.value ?? '';
      const n = Number(String(raw).replace(/[$,%\s]/g, ''));
      if (Number.isFinite(n)) vals.push(n);
    }
  }
  if (vals.length === 0) return '';

  const w = 88;
  const h = 20;
  const min = Math.min(...vals, 0);
  const max = Math.max(...vals, 0);
  const span = max - min || 1;

  if (type === 'bar' || type === 'winloss') {
    const bw = Math.max(2, Math.floor((w - 4) / vals.length) - 1);
    const bars = vals
      .map((v, i) => {
        const bh = type === 'winloss' ? (v >= 0 ? 7 : 7) : Math.max(2, Math.round((Math.abs(v) / (Math.max(Math.abs(max), Math.abs(min)) || 1)) * (h - 4)));
        const y = type === 'winloss' ? (v >= 0 ? 3 : 10) : v >= 0 ? h - 2 - bh : 2;
        const fill = v < 0 ? '#DC2626' : color;
        return `<rect x="${2 + i * (bw + 1)}" y="${y}" width="${bw}" height="${bh}" rx="0.5" fill="${fill}"/>`;
      })
      .join('');
    return `<svg width="${w}" height="${h}" viewBox="0 0 ${w} ${h}" xmlns="http://www.w3.org/2000/svg">${bars}</svg>`;
  }

  const pts = vals
    .map((v, i) => {
      const x = vals.length === 1 ? w / 2 : 3 + (i / (vals.length - 1)) * (w - 6);
      const y = h - 3 - ((v - min) / span) * (h - 6);
      return `${x.toFixed(1)},${y.toFixed(1)}`;
    })
    .join(' ');
  return `<svg width="${w}" height="${h}" viewBox="0 0 ${w} ${h}" xmlns="http://www.w3.org/2000/svg"><polyline fill="none" stroke="${escapeHtml(color)}" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" points="${pts}"/></svg>`;
}

/**
 * Computes the print range strictly following Excel behavior:
 * 1. If `sheet.printArea` is configured (e.g., "B2:F18"), print ONLY that exact range.
 * 2. Otherwise compute the sheet's used range across populated, styled, bordered, image, sparkline, and merged cells.
 */
export function resolveSheetPrintRange(sheet: SheetData): {
  startCol: number;
  startRow: number;
  endCol: number;
  endRow: number;
  hasContent: boolean;
} {
  if (sheet.printArea) {
    const parsed = parseRange(sheet.printArea);
    if (parsed) {
      return {
        startCol: parsed.start.col,
        startRow: parsed.start.row,
        endCol: parsed.end.col,
        endRow: parsed.end.row,
        hasContent: true,
      };
    }
  }

  let maxCol = 0;
  let maxRow = 1;
  let hasContent = false;

  for (const [coord, cell] of Object.entries(sheet.cells)) {
    const hasVisual =
      Boolean(cell?.value) ||
      Boolean(cell?.bg) ||
      Boolean(cell?.image?.src) ||
      Boolean(cell?.sparkline?.range) ||
      Boolean(cell?.borderTop && cell.borderTop.style !== 'none') ||
      Boolean(cell?.borderBottom && cell.borderBottom.style !== 'none') ||
      Boolean(cell?.borderLeft && cell.borderLeft.style !== 'none') ||
      Boolean(cell?.borderRight && cell.borderRight.style !== 'none');
    if (!hasVisual) continue;
    const p = parseCoord(coord);
    if (!p) continue;
    hasContent = true;
    if (p.col > maxCol) maxCol = p.col;
    if (p.row > maxRow) maxRow = p.row;
  }

  for (const mRange of sheet.mergedRanges || []) {
    const parsed = parseRange(mRange);
    if (parsed) {
      hasContent = true;
      if (parsed.end.col > maxCol) maxCol = parsed.end.col;
      if (parsed.end.row > maxRow) maxRow = parsed.end.row;
    }
  }

  if (!hasContent) {
    return { startCol: 0, startRow: 1, endCol: 6, endRow: 15, hasContent: false };
  }

  return {
    startCol: 0,
    startRow: 1,
    endCol: Math.min(maxCol, (sheet.colCount || 26) - 1),
    endRow: Math.min(maxRow, sheet.rowCount || 100),
    hasContent: true,
  };
}

/**
 * Excel-style Spreadsheet Print:
 * - Prints ONLY the set Print Area (when present) or the active sheet's Used Range (never full empty grid or viewport-clipped rows).
 * - Never prints selection rectangles, active cell highlight boxes, header selection tints, fill handles, or filter dropdown UI icons.
 * - Honors Page Orientation, Paper Size, Margins, Gridlines toggle, cell fonts, borders, images, sparklines, merged cells, and charts.
 */
export function printSpreadsheet({
  title,
  sheet,
  allSheets,
  evaluatedMap,
  showFormulas = false,
}: PrintSpreadsheetOptions): void {
  if (typeof document === 'undefined' || typeof window === 'undefined') return;

  const orientation = sheet.pageOrientation || 'landscape';
  const pageSize = sheet.pageSize || 'A4';
  const marginMm = resolveMarginMm(sheet.pageMargins);

  const pageStyleId = 'docium-sheet-print-page-styles';
  let pageStyleEl = document.getElementById(pageStyleId) as HTMLStyleElement | null;
  if (!pageStyleEl) {
    pageStyleEl = document.createElement('style');
    pageStyleEl.id = pageStyleId;
    document.head.appendChild(pageStyleEl);
  }
  pageStyleEl.textContent = `
    @media print {
      @page {
        size: ${pageSize} ${orientation};
        margin: ${marginMm}mm;
      }
    }
  `;

  const existingRoot = document.getElementById('docium-sheet-print-root');
  if (existingRoot) existingRoot.remove();

  const range = resolveSheetPrintRange(sheet);
  const { anchors: mergeAnchors, hiddenByMerge } = getMergeMap(sheet);
  const showGridlines = sheet.gridlinesVisible !== false;

  const evalCellLookup = (coordStr: string, targetSheetName?: string) => {
    const targetSheet = targetSheetName
      ? allSheets.find((s) => s.name.toLowerCase() === targetSheetName.toLowerCase()) || sheet
      : sheet;
    return evaluatedMap.get(`${targetSheet.id}::${coordStr}`) ?? targetSheet.cells[coordStr]?.value ?? '';
  };

  // Determine hidden rows due to active filters
  const hiddenByFilterRows = new Set<number>();
  if (sheet.autoFilterRange && sheet.activeFilters && Object.keys(sheet.activeFilters).length > 0) {
    const fParsed = parseRange(sheet.autoFilterRange);
    if (fParsed) {
      for (let r = fParsed.start.row + 1; r <= fParsed.end.row; r++) {
        for (const [colL, allowed] of Object.entries(sheet.activeFilters)) {
          const v = String(evaluatedMap.get(`${sheet.id}::${colL}${r}`) ?? sheet.cells[`${colL}${r}`]?.value ?? '');
          if (!allowed.includes(v)) {
            hiddenByFilterRows.add(r);
            break;
          }
        }
      }
    }
  }

  const colIndices: number[] = [];
  let totalWidthPx = 0;
  for (let c = range.startCol; c <= range.endCol; c++) {
    const colLetter = colIndexToLetter(c);
    const props = sheet.colProps?.[colLetter];
    if (props?.hidden) continue;
    colIndices.push(c);
    totalWidthPx += props?.width || DEFAULT_COL_WIDTH;
  }

  const rowsHtml: string[] = [];
  for (let r = range.startRow; r <= range.endRow; r++) {
    const rProp = sheet.rowProps?.[r];
    if (rProp?.hidden || hiddenByFilterRows.has(r)) continue;
    const rowH = rProp?.height || DEFAULT_ROW_HEIGHT;
    const tds: string[] = [];

    for (const c of colIndices) {
      const colLetter = colIndexToLetter(c);
      const coord = `${colLetter}${r}`;
      if (hiddenByMerge.has(coord)) continue;

      const mergeInfo = mergeAnchors.get(coord);
      const colW = sheet.colProps?.[colLetter]?.width || DEFAULT_COL_WIDTH;
      const cell = sheet.cells[coord];
      const rawValue = cell?.value ?? '';
      const evalRaw = evaluatedMap.get(`${sheet.id}::${coord}`) ?? rawValue;
      const formattedDisplay = showFormulas && rawValue.startsWith('=')
        ? rawValue
        : formatCellValue(evalRaw, cell);

      const condStyle = evaluateConditionalFormattingForCell(coord, evalRaw, sheet, evalCellLookup);
      const effectiveBg = condStyle?.bg ?? cell?.bg;
      const effectiveColor = condStyle?.color ?? cell?.color ?? '#171C19';
      const effectiveBold = condStyle?.bold ?? cell?.bold;
      const effectiveItalic = condStyle?.italic ?? cell?.italic;
      const autoRight = !cell?.align && isNumericValue(formattedDisplay);
      const textAlign = cell?.align || (autoRight ? 'right' : 'left');
      const fontFamily = resolveFontFamilyValue(cell?.fontFamily);
      const fontSizePt = cell?.fontSize || 11;

      const bTop = borderToCss(cell?.borderTop) || (showGridlines ? '1px solid #D1D5DB' : 'none');
      const bBottom = borderToCss(cell?.borderBottom) || (showGridlines ? '1px solid #D1D5DB' : 'none');
      const bLeft = borderToCss(cell?.borderLeft) || (showGridlines ? '1px solid #D1D5DB' : 'none');
      const bRight = borderToCss(cell?.borderRight) || (showGridlines ? '1px solid #D1D5DB' : 'none');

      const styleParts = [
        `width:${colW}px`,
        `height:${rowH}px`,
        `padding:2px 6px`,
        `font-family:${fontFamily}`,
        `font-size:${fontSizePt}pt`,
        `color:${effectiveColor}`,
        effectiveBg ? `background-color:${effectiveBg}` : 'background-color:#ffffff',
        `text-align:${textAlign}`,
        `vertical-align:${cell?.verticalAlign || 'middle'}`,
        effectiveBold ? 'font-weight:700' : 'font-weight:400',
        effectiveItalic ? 'font-style:italic' : '',
        cell?.underline ? 'text-decoration:underline' : '',
        cell?.strikethrough ? 'text-decoration:line-through' : '',
        cell?.wrapText ? 'white-space:normal;word-break:break-word' : 'white-space:nowrap;overflow:hidden;text-overflow:ellipsis',
        cell?.indent ? `padding-left:${6 + cell.indent * 10}px` : '',
        `border-top:${bTop}`,
        `border-bottom:${bBottom}`,
        `border-left:${bLeft}`,
        `border-right:${bRight}`,
        'box-sizing:border-box',
      ]
        .filter(Boolean)
        .join(';');

      let contentHtml = '';
      if (cell?.image?.src) {
        contentHtml = `<img src="${escapeHtml(cell.image.src)}" alt="${escapeHtml(cell.image.alt || 'Cell image')}" style="max-width:100%;max-height:${Math.max(20, rowH - 4)}px;object-fit:${cell.image.fit === 'cover' ? 'cover' : 'contain'};display:block;margin:0 auto"/>`;
      } else if (cell?.sparkline) {
        contentHtml = buildSparklineSvgString(sheet, evaluatedMap, cell.sparkline.range, cell.sparkline.type, cell.sparkline.color || '#245C45');
      } else {
        const innerText = formattedDisplay ? escapeHtml(formattedDisplay) : '';
        if (cell?.textRotation) {
          contentHtml = `<span style="display:inline-block;transform:rotate(${cell.textRotation}deg);transform-origin:center">${innerText}</span>`;
        } else {
          contentHtml = innerText;
        }
      }

      const spanAttrs = [
        mergeInfo?.colSpan && mergeInfo.colSpan > 1 ? `colspan="${mergeInfo.colSpan}"` : '',
        mergeInfo?.rowSpan && mergeInfo.rowSpan > 1 ? `rowspan="${mergeInfo.rowSpan}"` : '',
      ]
        .filter(Boolean)
        .join(' ');

      tds.push(`<td ${spanAttrs} style="${styleParts}">${contentHtml}</td>`);
    }

    rowsHtml.push(`<tr style="height:${rowH}px;page-break-inside:avoid">${tds.join('')}</tr>`);
  }

  // Capture rendered chart images if charts exist and no restricted single-range Print Area excludes them
  const chartSnapshots: string[] = [];
  if ((sheet.charts || []).length > 0 && !sheet.printArea) {
    const chartEls = document.querySelectorAll('[data-sheet-chart-card]');
    chartEls.forEach((cardEl) => {
      const canvas = cardEl.querySelector('canvas');
      if (canvas) {
        try {
          const dataUrl = canvas.toDataURL('image/png');
          const chartTitle = cardEl.getAttribute('data-sheet-chart-title') || '';
          chartSnapshots.push(
            `<div style="margin-top:16px;page-break-inside:avoid;border:1px solid #E1E5DF;border-radius:8px;padding:10px;display:inline-block;background:#fff">${
              chartTitle ? `<div style="font-weight:700;font-size:11pt;margin-bottom:6px;color:#171C19">${escapeHtml(chartTitle)}</div>` : ''
            }<img src="${dataUrl}" style="max-width:100%;height:auto;display:block"/></div>`
          );
        } catch {
          // ignore tainted canvas
        }
      }
    });
  }

      const floatingSnapshots: string[] = [];
      for (const el of sheet.floatingElements || []) {
        if (el.kind === 'image' && el.src) {
          floatingSnapshots.push(
            `<div style="margin-top:12px;page-break-inside:avoid;border:1px solid #E1E5DF;border-radius:8px;padding:8px;display:inline-block;background:#fff"><img src="${escapeHtml(el.src)}" alt="${escapeHtml(el.alt || 'Floating image')}" style="max-width:320px;max-height:220px;object-fit:contain;display:block"/></div>`
          );
        } else {
          floatingSnapshots.push(
            `<div style="margin-top:12px;page-break-inside:avoid;border:1px solid ${escapeHtml(el.borderColor || '#E1E5DF')};border-radius:8px;padding:10px 14px;display:inline-block;min-width:180px;background:${escapeHtml(el.bg || '#ffffff')};color:${escapeHtml(el.color || '#171C19')}">${
              el.subtitle ? `<div style="font-size:8pt;opacity:0.75;text-transform:uppercase">${escapeHtml(el.subtitle)}</div>` : ''
            }${el.title ? `<div style="font-size:12pt;font-weight:700;margin-top:2px">${escapeHtml(el.title)}</div>` : ''}${
              el.text ? `<div style="font-size:9pt;margin-top:4px;white-space:pre-wrap">${escapeHtml(el.text)}</div>` : ''
            }</div>`
          );
        }
      }

      const root = document.createElement('div');
      root.id = 'docium-sheet-print-root';
      root.innerHTML = `
        <div style="font-family:Calibri,Arial,sans-serif;color:#171C19;background:#ffffff;width:100%">
          <div style="display:flex;justify-content:space-between;align-items:baseline;border-bottom:1.5px solid #245C45;padding-bottom:6px;margin-bottom:10px">
            <div style="font-size:13pt;font-weight:700;color:#171C19">${escapeHtml(title || 'Workbook')} — ${escapeHtml(sheet.name)}</div>
            <div style="font-size:8.5pt;color:#6A756D">${sheet.printArea ? `Print Area: ${escapeHtml(sheet.printArea)}` : `Range: ${colIndexToLetter(range.startCol)}${range.startRow}:${colIndexToLetter(range.endCol)}${range.endRow}`}</div>
          </div>
          <div style="overflow:visible;max-width:100%">
            <table style="border-collapse:collapse;table-layout:fixed;width:${totalWidthPx}px;max-width:100%;background:#ffffff">
              <tbody>${rowsHtml.join('')}</tbody>
            </table>
          </div>
          ${floatingSnapshots.length > 0 ? `<div style="margin-top:12px;display:flex;flex-wrap:wrap;gap:12px">${floatingSnapshots.join('')}</div>` : ''}
          ${chartSnapshots.length > 0 ? `<div style="margin-top:14px">${chartSnapshots.join('')}</div>` : ''}
        </div>
      `;

  document.body.appendChild(root);
  document.body.classList.add('docium-sheet-printing');

  const cleanup = () => {
    document.body.classList.remove('docium-sheet-printing');
    const el = document.getElementById('docium-sheet-print-root');
    if (el) el.remove();
    window.removeEventListener('afterprint', cleanup);
  };

  window.addEventListener('afterprint', cleanup);

  // Wait briefly for any embedded cell images to finish decoding before opening Print dialog
  const imgs = Array.from(root.querySelectorAll('img'));
  const imgPromises = imgs.map(
    (img) =>
      img.complete
        ? Promise.resolve()
        : new Promise<void>((res) => {
            img.onload = () => res();
            img.onerror = () => res();
            setTimeout(res, 1200);
          })
  );

  Promise.all(imgPromises).then(() => {
    setTimeout(() => {
      window.print();
    }, 60);
  });
}

