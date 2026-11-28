/**
 * Office, Spreadsheet, Presentation & Open Document Parser + Canvas Slide Renderer
 * Supports:
 * - Spreadsheets: XLSX, XLSM, XLS (OLE2/XML/HTML), ODS, CSV, TSV (full sheet/range/search querying)
 * - Presentations: PPTX, PPTM, PPSX, ODP, PPT (slide text, speaker notes, tables, charts, media, and slide-to-image rendering)
 * - Documents & Notebooks: ODT, RTF, IPYNB, EPUB, EML
 */

import crypto from 'node:crypto';
import { optimizeImageBufferForVision } from '../pdf/pdfService';

export interface ParsedSheetGrid {
  name: string;
  index: number;
  rows: string[][];
  totalRows: number;
  totalCols: number;
}

export interface ParsedWorkbookData {
  filename: string;
  sheets: ParsedSheetGrid[];
  sheetNames: string[];
  extractedText: string;
}

export interface ParsedSlideMediaRef {
  filename: string;
  zipPath: string;
  buffer: Buffer;
  mimeType: string;
  x?: number; // EMU
  y?: number;
  cx?: number;
  cy?: number;
}

export interface ParsedSlideData {
  slideNumber: number;
  title: string;
  textLines: string[];
  tables: string[][][];
  notes: string;
  chartSummaries: string[];
  media: ParsedSlideMediaRef[];
  hasShapesOrVisuals: boolean;
  needsVisualInspection: boolean;
}

export interface ParsedPresentationData {
  filename: string;
  slideWidthPx: number;
  slideHeightPx: number;
  slides: ParsedSlideData[];
  extractedText: string;
  visualSlides: number[];
}

export function decodeXmlEntities(input: string): string {
  return input
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&apos;|&#39;/g, "'")
    .replace(/&nbsp;/g, ' ')
    .replace(/&#(\d+);/g, (_m, dec) => String.fromCodePoint(parseInt(dec, 10) || 32))
    .replace(/&#x([0-9a-fA-F]+);/g, (_m, hex) => String.fromCodePoint(parseInt(hex, 16) || 32));
}

export function isZipBuffer(buffer: Buffer): boolean {
  return buffer.length >= 4 && buffer[0] === 0x50 && buffer[1] === 0x4b;
}

export function isOle2Buffer(buffer: Buffer): boolean {
  return (
    buffer.length >= 8 &&
    buffer[0] === 0xd0 &&
    buffer[1] === 0xcf &&
    buffer[2] === 0x11 &&
    buffer[3] === 0xe0 &&
    buffer[4] === 0xa1 &&
    buffer[5] === 0xb1 &&
    buffer[6] === 0x1a &&
    buffer[7] === 0xe1
  );
}

export function colLettersToIndex(letters: string): number {
  const clean = letters.replace(/[^A-Z]/gi, '').toUpperCase();
  let col = 0;
  for (let i = 0; i < clean.length; i++) {
    col = col * 26 + (clean.charCodeAt(i) - 64);
  }
  return Math.max(0, col - 1);
}

export function indexToColLetters(colIndex: number): string {
  let n = colIndex + 1;
  let out = '';
  while (n > 0) {
    const rem = (n - 1) % 26;
    out = String.fromCharCode(65 + rem) + out;
    n = Math.floor((n - 1) / 26);
  }
  return out || 'A';
}

export function parseA1Range(rangeStr: string): {
  startRow: number;
  endRow: number;
  startCol: number;
  endCol: number;
} | null {
  const clean = (rangeStr || '').trim().toUpperCase();
  const match = clean.match(/^([A-Z]+)(\d+)(?::([A-Z]+)(\d+))?$/);
  if (!match) return null;
  const startCol = colLettersToIndex(match[1]);
  const startRow = Math.max(1, parseInt(match[2], 10));
  const endCol = match[3] ? colLettersToIndex(match[3]) : startCol;
  const endRow = match[4] ? Math.max(startRow, parseInt(match[4], 10)) : startRow;
  return {
    startRow,
    endRow,
    startCol: Math.min(startCol, endCol),
    endCol: Math.max(startCol, endCol),
  };
}

function parseDelimitedText(text: string, forcedDelimiter?: string): string[][] {
  const cleaned = text.replace(/^\uFEFF/, '');
  const firstLine = cleaned.split(/\r?\n/)[0] || '';
  const delimiter =
    forcedDelimiter ||
    (firstLine.includes('\t')
      ? '\t'
      : !firstLine.includes(',') && firstLine.includes(';')
      ? ';'
      : ',');

  const rows: string[][] = [];
  let row: string[] = [];
  let cell = '';
  let inQuotes = false;

  for (let i = 0; i < cleaned.length; i++) {
    const ch = cleaned[i];
    const next = cleaned[i + 1];
    if (ch === '"') {
      if (inQuotes && next === '"') {
        cell += '"';
        i++;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (ch === delimiter && !inQuotes) {
      row.push(cell.trim());
      cell = '';
    } else if ((ch === '\r' || ch === '\n') && !inQuotes) {
      if (ch === '\r' && next === '\n') i++;
      row.push(cell.trim());
      if (row.some((c) => c.length > 0)) {
        rows.push(row);
      }
      row = [];
      cell = '';
    } else {
      cell += ch;
    }
  }
  row.push(cell.trim());
  if (row.some((c) => c.length > 0)) {
    rows.push(row);
  }
  return rows;
}

function formatGridAsMarkdown(rows: string[][], maxRows = 60, maxCols = 24, startRowNumber = 1): string {
  if (rows.length === 0) return '*(Empty worksheet)*\n';
  const totalCols = Math.min(maxCols, Math.max(1, ...rows.map((r) => r.length)));
  const slice = rows.slice(0, maxRows);
  const sanitize = (v: string) => (v || '').replace(/\|/g, '\\|').replace(/\s+/g, ' ').trim();

  if (startRowNumber === 1 && slice.length > 0) {
    const header = Array.from({ length: totalCols }, (_, i) => sanitize(slice[0][i]) || `Col ${indexToColLetters(i)}`);
    let md = '| ' + header.join(' | ') + ' |\n';
    md += '| ' + header.map(() => '---').join(' | ') + ' |\n';
    for (let r = 1; r < slice.length; r++) {
      const line = Array.from({ length: totalCols }, (_, i) => sanitize(slice[r][i]));
      md += '| ' + line.join(' | ') + ' |\n';
    }
    if (rows.length > maxRows) {
      md += `\n*... and ${rows.length - maxRows} additional rows (use read_sheet_cells for specific rows/ranges).*\n`;
    }
    return md;
  }

  const header = ['Row', ...Array.from({ length: totalCols }, (_, i) => indexToColLetters(i))];
  let md = '| ' + header.join(' | ') + ' |\n';
  md += '| ' + header.map(() => '---').join(' | ') + ' |\n';
  slice.forEach((r, idx) => {
    const line = [String(startRowNumber + idx), ...Array.from({ length: totalCols }, (_, i) => sanitize(r[i]))];
    md += '| ' + line.join(' | ') + ' |\n';
  });
  return md;
}

function resolveZipTarget(baseDir: string, target: string): string {
  const clean = target.replace(/^\/+/, '');
  if (target.startsWith('/')) return clean;
  const parts = `${baseDir}${clean}`.split('/');
  const out: string[] = [];
  for (const p of parts) {
    if (!p || p === '.') continue;
    if (p === '..') out.pop();
    else out.push(p);
  }
  return out.join('/');
}

async function parseRelsMap(zip: any, relsPath: string): Promise<Map<string, { target: string; type: string }>> {
  const map = new Map<string, { target: string; type: string }>();
  const f = zip.file(relsPath);
  if (!f) return map;
  const xml = await f.async('string');
  for (const m of xml.matchAll(/<Relationship\b([^>]+)\/?>/gi)) {
    const attrs = m[1];
    const id = attrs.match(/\bId="([^"]+)"/i)?.[1];
    const target = attrs.match(/\bTarget="([^"]+)"/i)?.[1];
    const type = attrs.match(/\bType="([^"]+)"/i)?.[1] || '';
    if (id && target) {
      map.set(id, { target, type });
    }
  }
  return map;
}

/**
 * Lightweight OLE2 Compound File Binary reader for legacy .xls / .ppt / .doc text & image stream extraction.
 */
function extractOle2StreamsTextAndImages(buffer: Buffer): {
  textRuns: string[];
  images: Array<{ mimeType: string; buffer: Buffer }>;
} {
  const textRuns: string[] = [];
  const images: Array<{ mimeType: string; buffer: Buffer }> = [];
  if (!isOle2Buffer(buffer)) return { textRuns, images };

  // Extract UTF-16LE readable strings (>= 4 chars) & ASCII strings
  const seen = new Set<string>();
  let current = '';
  for (let i = 0; i + 1 < buffer.length; i += 2) {
    const code = buffer.readUInt16LE(i);
    if ((code >= 0x20 && code <= 0x7e) || code === 0x09) {
      current += String.fromCharCode(code);
    } else {
      const t = current.replace(/\s+/g, ' ').trim();
      if (t.length >= 4 && !seen.has(t) && !/^(Root Entry|Workbook|PowerPoint Document|SummaryInformation)/i.test(t)) {
        seen.add(t);
        textRuns.push(t);
      }
      current = '';
    }
  }
  // Odd byte alignment UTF-16LE pass for packed BIFF/PPT records
  current = '';
  for (let i = 1; i + 1 < buffer.length; i += 2) {
    const code = buffer.readUInt16LE(i);
    if ((code >= 0x20 && code <= 0x7e) || code === 0x09) {
      current += String.fromCharCode(code);
    } else {
      const t = current.replace(/\s+/g, ' ').trim();
      if (t.length >= 6 && /[a-zA-Z0-9]{3,}/.test(t) && !seen.has(t)) {
        seen.add(t);
        textRuns.push(t);
      }
      current = '';
    }
  }

  // Scan for embedded PNG / JPEG signatures inside OLE2 binary (e.g. PPT Pictures stream)
  for (let i = 0; i < buffer.length - 16 && images.length < 12; i++) {
    // PNG: 89 50 4E 47 0D 0A 1A 0A ... IEND
    if (
      buffer[i] === 0x89 &&
      buffer[i + 1] === 0x50 &&
      buffer[i + 2] === 0x4e &&
      buffer[i + 3] === 0x47 &&
      buffer[i + 4] === 0x0d &&
      buffer[i + 5] === 0x0a
    ) {
      const iendIdx = buffer.indexOf(Buffer.from([0x49, 0x45, 0x4e, 0x44, 0xae, 0x42, 0x60, 0x82]), i + 8);
      if (iendIdx !== -1 && iendIdx - i < 5 * 1024 * 1024) {
        const pngBuf = buffer.subarray(i, iendIdx + 8);
        if (pngBuf.length > 256) {
          images.push({ mimeType: 'image/png', buffer: Buffer.from(pngBuf) });
        }
        i = iendIdx + 8;
        continue;
      }
    }
    // JPEG: FF D8 FF ... FF D9
    if (buffer[i] === 0xff && buffer[i + 1] === 0xd8 && buffer[i + 2] === 0xff && (buffer[i + 3] === 0xe0 || buffer[i + 3] === 0xe1 || buffer[i + 3] === 0xdb)) {
      const eoiIdx = buffer.indexOf(Buffer.from([0xff, 0xd9]), i + 16);
      if (eoiIdx !== -1 && eoiIdx - i < 5 * 1024 * 1024) {
        const jpgBuf = buffer.subarray(i, eoiIdx + 2);
        if (jpgBuf.length > 512) {
          images.push({ mimeType: 'image/jpeg', buffer: Buffer.from(jpgBuf) });
        }
        i = eoiIdx + 2;
      }
    }
  }

  return { textRuns, images };
}

/**
 * Parses XLSX, XLSM, ODS, XLS, CSV, TSV into full structured sheets.
 */
export async function parseSpreadsheetBuffer(
  buffer: Buffer,
  filename: string
): Promise<ParsedWorkbookData> {
  const ext = filename.split('.').pop()?.toLowerCase() || '';
  const sheets: ParsedSheetGrid[] = [];

  // 1. CSV / TSV
  if (ext === 'csv' || ext === 'tsv') {
    const raw = new TextDecoder('utf-8', { fatal: false }).decode(buffer);
    const rows = parseDelimitedText(raw, ext === 'tsv' ? '\t' : undefined);
    const name = filename.replace(/\.[^/.]+$/, '') || 'Sheet1';
    const maxCols = rows.length > 0 ? Math.max(...rows.map((r) => r.length)) : 0;
    sheets.push({ name, index: 0, rows, totalRows: rows.length, totalCols: maxCols });
  }
  // 2. ODS (OpenDocument Spreadsheet)
  else if (ext === 'ods' && isZipBuffer(buffer)) {
    const JSZip = (await import('jszip')).default;
    const zip = await JSZip.loadAsync(buffer);
    const contentFile = zip.file('content.xml');
    if (contentFile) {
      const xml = await contentFile.async('string');
      const tableMatches = xml.match(/<table:table\b[^>]*>[\s\S]*?<\/table:table>/gi) || [];
      tableMatches.forEach((tblXml, sIdx) => {
        const nameMatch = tblXml.match(/\btable:name="([^"]+)"/i);
        const name = nameMatch ? decodeXmlEntities(nameMatch[1]) : `Sheet${sIdx + 1}`;
        const rows: string[][] = [];
        const rowMatches = tblXml.match(/<table:table-row\b[^>]*>[\s\S]*?<\/table:table-row>/gi) || [];
        for (const rXml of rowMatches) {
          if (rows.length >= 2000) break;
          const rowCells: string[] = [];
          for (const cMatch of rXml.matchAll(/<table:(?:covered-)?table-cell\b([^>]*)(?:\/>|>([\s\S]*?)<\/table:(?:covered-)?table-cell>)/gi)) {
            const attrs = cMatch[1] || '';
            const inner = cMatch[2] || '';
            const repeat = Math.min(64, parseInt(attrs.match(/\btable:number-columns-repeated="(\d+)"/i)?.[1] || '1', 10) || 1);
            const ps = Array.from(inner.matchAll(/<text:p\b[^>]*>([\s\S]*?)<\/text:p>/gi))
              .map((m) => decodeXmlEntities(m[1].replace(/<[^>]+>/g, '')))
              .join(' ')
              .trim();
            const val = ps || decodeXmlEntities(attrs.match(/\boffice:value="([^"]+)"/i)?.[1] || '');
            for (let k = 0; k < repeat && rowCells.length < 128; k++) {
              rowCells.push(val);
            }
          }
          while (rowCells.length > 0 && !rowCells[rowCells.length - 1]) rowCells.pop();
          if (rowCells.some((c) => c.length > 0)) {
            rows.push(rowCells);
          }
        }
        const maxCols = rows.length > 0 ? Math.max(...rows.map((r) => r.length)) : 0;
        sheets.push({ name, index: sIdx, rows, totalRows: rows.length, totalCols: maxCols });
      });
    }
  }
  // 3. OOXML XLSX / XLSM
  else if ((ext === 'xlsx' || ext === 'xlsm' || isZipBuffer(buffer)) && isZipBuffer(buffer)) {
    const JSZip = (await import('jszip')).default;
    const zip = await JSZip.loadAsync(buffer);

    // Parse Shared Strings
    const sharedStrings: string[] = [];
    const ssFile = zip.file('xl/sharedStrings.xml');
    if (ssFile) {
      const ssXml = await ssFile.async('string');
      const siMatches = ssXml.match(/<si\b[^>]*>[\s\S]*?<\/si>/gi) || [];
      for (const si of siMatches) {
        const tParts = Array.from(si.matchAll(/<t\b[^>]*>([\s\S]*?)<\/t>/gi)).map((m) =>
          decodeXmlEntities(m[1])
        );
        sharedStrings.push(tParts.join(''));
      }
    }

    // Resolve authoritative sheet names and target paths via workbook.xml + workbook.xml.rels
    const wbRels = await parseRelsMap(zip, 'xl/_rels/workbook.xml.rels');
    const wbFile = zip.file('xl/workbook.xml');
    const orderedSheets: Array<{ name: string; path: string }> = [];

    if (wbFile) {
      const wbXml = await wbFile.async('string');
      for (const m of wbXml.matchAll(/<sheet\b([^>]+)\/?>/gi)) {
        const attrs = m[1];
        const name = decodeXmlEntities(attrs.match(/\bname="([^"]+)"/i)?.[1] || `Sheet${orderedSheets.length + 1}`);
        const rId = attrs.match(/\br:id="([^"]+)"/i)?.[1];
        const relTarget = rId ? wbRels.get(rId)?.target : undefined;
        if (relTarget) {
          const fullPath = resolveZipTarget('xl/', relTarget);
          if (zip.file(fullPath)) {
            orderedSheets.push({ name, path: fullPath });
          }
        }
      }
    }

    if (orderedSheets.length === 0) {
      const fallbackPaths = Object.keys(zip.files)
        .filter((p) => /^xl\/worksheets\/sheet\d*\.xml$/i.test(p))
        .sort((a, b) => {
          const na = parseInt(a.match(/(\d+)\.xml$/)?.[1] || '0', 10);
          const nb = parseInt(b.match(/(\d+)\.xml$/)?.[1] || '0', 10);
          return na - nb;
        });
      fallbackPaths.forEach((p, idx) => orderedSheets.push({ name: `Sheet${idx + 1}`, path: p }));
    }

    for (let sIdx = 0; sIdx < orderedSheets.length; sIdx++) {
      const { name, path } = orderedSheets[sIdx];
      const sheetFile = zip.file(path);
      if (!sheetFile) continue;
      const sheetXml = await sheetFile.async('string');
      const rowMatches = sheetXml.match(/<row\b[^>]*>[\s\S]*?<\/row>/gi) || [];
      const rows: string[][] = [];

      for (let r = 0; r < Math.min(rowMatches.length, 4000); r++) {
        const rowXml = rowMatches[r];
        const rowCells: string[] = [];
        for (const cMatch of rowXml.matchAll(/<c\b([^>]*)(?:\/>|>([\s\S]*?)<\/c>)/gi)) {
          const attrs = cMatch[1] || '';
          const body = cMatch[2] || '';
          const ref = attrs.match(/\br="([A-Z]+\d+)"/i)?.[1] || '';
          const colIdx = ref ? colLettersToIndex(ref) : rowCells.length;
          const cellType = attrs.match(/\bt="([^"]+)"/i)?.[1] || '';
          let val = '';

          if (cellType === 'inlineStr') {
            val = Array.from(body.matchAll(/<t\b[^>]*>([\s\S]*?)<\/t>/gi))
              .map((t) => decodeXmlEntities(t[1]))
              .join('');
          } else {
            const vMatch = body.match(/<v\b[^>]*>([\s\S]*?)<\/v>/i);
            const rawV = vMatch ? decodeXmlEntities(vMatch[1]) : '';
            if (cellType === 's') {
              const strIdx = parseInt(rawV, 10);
              val = Number.isFinite(strIdx) && sharedStrings[strIdx] !== undefined ? sharedStrings[strIdx] : rawV;
            } else if (cellType === 'b') {
              val = rawV === '1' ? 'TRUE' : rawV === '0' ? 'FALSE' : rawV;
            } else if (rawV) {
              val = rawV;
            } else {
              const fMatch = body.match(/<f\b[^>]*>([\s\S]*?)<\/f>/i);
              if (fMatch) val = `=${decodeXmlEntities(fMatch[1])}`;
            }
          }
          rowCells[colIdx] = val.replace(/\s+/g, ' ').trim();
        }
        if (rowCells.some((c) => c && c.length > 0)) {
          rows.push(Array.from({ length: rowCells.length }, (_, i) => rowCells[i] || ''));
        }
      }

      const maxCols = rows.length > 0 ? Math.max(...rows.map((r) => r.length)) : 0;
      sheets.push({ name, index: sIdx, rows, totalRows: rows.length, totalCols: maxCols });
    }
  }
  // 4. Legacy .xls (XML SpreadsheetML, HTML-exported .xls, or binary OLE2 BIFF8)
  else if (ext === 'xls') {
    const asText = new TextDecoder('utf-8', { fatal: false }).decode(buffer);
    if (/<Worksheet\b/i.test(asText)) {
      for (const wsMatch of asText.matchAll(/<Worksheet\b[^>]*ss:Name="([^"]+)"[^>]*>([\s\S]*?)<\/Worksheet>/gi)) {
        const name = decodeXmlEntities(wsMatch[1]);
        const rows: string[][] = [];
        for (const rMatch of wsMatch[2].matchAll(/<Row\b[^>]*>([\s\S]*?)<\/Row>/gi)) {
          const rowCells: string[] = [];
          for (const cMatch of rMatch[1].matchAll(/<Cell\b([^>]*)>([\s\S]*?)<\/Cell>/gi)) {
            const idxAttr = cMatch[1].match(/\bss:Index="(\d+)"/i)?.[1];
            if (idxAttr) {
              const targetIdx = Math.max(0, parseInt(idxAttr, 10) - 1);
              while (rowCells.length < targetIdx) rowCells.push('');
            }
            const dMatch = cMatch[2].match(/<Data\b[^>]*>([\s\S]*?)<\/Data>/i);
            rowCells.push(dMatch ? decodeXmlEntities(dMatch[1].replace(/<[^>]+>/g, ' ')).trim() : '');
          }
          if (rowCells.some((c) => c.length > 0)) rows.push(rowCells);
        }
        const maxCols = rows.length > 0 ? Math.max(...rows.map((r) => r.length)) : 0;
        sheets.push({ name, index: sheets.length, rows, totalRows: rows.length, totalCols: maxCols });
      }
    } else if (/<table\b/i.test(asText)) {
      const tableRows: string[][] = [];
      for (const tr of asText.matchAll(/<tr\b[^>]*>([\s\S]*?)<\/tr>/gi)) {
        const cells = Array.from(tr[1].matchAll(/<(?:th|td)\b[^>]*>([\s\S]*?)<\/(?:th|td)>/gi)).map((c) =>
          decodeXmlEntities(c[1].replace(/<[^>]+>/g, ' ')).replace(/\s+/g, ' ').trim()
        );
        if (cells.some((c) => c.length > 0)) tableRows.push(cells);
      }
      if (tableRows.length > 0) {
        sheets.push({
          name: 'Sheet1',
          index: 0,
          rows: tableRows,
          totalRows: tableRows.length,
          totalCols: Math.max(...tableRows.map((r) => r.length)),
        });
      }
    } else if (isOle2Buffer(buffer)) {
      const ole = extractOle2StreamsTextAndImages(buffer);
      if (ole.textRuns.length > 0) {
        sheets.push({
          name: 'Extracted Values',
          index: 0,
          rows: [['Extracted Value'], ...ole.textRuns.slice(0, 400).map((t) => [t])],
          totalRows: Math.min(401, ole.textRuns.length + 1),
          totalCols: 1,
        });
      }
    }
  }

  if (sheets.length === 0) {
    sheets.push({ name: 'Sheet1', index: 0, rows: [], totalRows: 0, totalCols: 0 });
  }

  const sheetNames = sheets.map((s) => s.name);
  let extractedText = `# Spreadsheet: ${filename}\nSheets (${sheetNames.length}): ${sheetNames.join(', ')}\n\n`;
  for (const sheet of sheets) {
    extractedText += `## Sheet: ${sheet.name} (${sheet.totalRows} rows × ${sheet.totalCols} cols)\n`;
    extractedText += formatGridAsMarkdown(sheet.rows, 60, 24, 1) + '\n';
  }

  return {
    filename,
    sheets,
    sheetNames,
    extractedText: extractedText.trim(),
  };
}

/**
 * Queries a specific sheet, A1 cell range, row slice, or search keyword from a parsed spreadsheet.
 */
export async function querySpreadsheetBuffer(
  buffer: Buffer,
  filename: string,
  options: {
    sheetName?: string;
    sheetIndex?: number;
    range?: string;
    startRow?: number;
    endRow?: number;
    searchQuery?: string;
    listSheetsOnly?: boolean;
  } = {}
): Promise<{
  success: boolean;
  filename: string;
  sheets: Array<{ name: string; index: number; totalRows: number; totalCols: number; headers: string[] }>;
  selectedSheet?: string;
  range?: string;
  headers?: string[];
  rows?: string[][];
  matchingRows?: Array<{ sheetName: string; rowNumber: number; values: Record<string, string> }>;
  markdownPreview?: string;
  error?: string;
}> {
  const wb = await parseSpreadsheetBuffer(buffer, filename);
  const sheetSummaries = wb.sheets.map((s) => ({
    name: s.name,
    index: s.index + 1,
    totalRows: s.totalRows,
    totalCols: s.totalCols,
    headers: (s.rows[0] || []).slice(0, 30),
  }));

  if (options.listSheetsOnly) {
    return {
      success: true,
      filename,
      sheets: sheetSummaries,
      markdownPreview: sheetSummaries
        .map((s) => `- **${s.name}** (${s.totalRows} rows × ${s.totalCols} cols) — Headers: ${s.headers.join(', ') || '(none)'}`)
        .join('\n'),
    };
  }

  // Search mode across selected sheet or all sheets
  if (options.searchQuery && options.searchQuery.trim()) {
    const q = options.searchQuery.trim().toLowerCase();
    const targetSheets = options.sheetName
      ? wb.sheets.filter((s) => s.name.toLowerCase() === options.sheetName!.toLowerCase() || s.name.toLowerCase().includes(options.sheetName!.toLowerCase()))
      : typeof options.sheetIndex === 'number'
      ? wb.sheets.filter((s) => s.index + 1 === options.sheetIndex)
      : wb.sheets;

    const matchingRows: Array<{ sheetName: string; rowNumber: number; values: Record<string, string> }> = [];
    for (const s of targetSheets) {
      const hdrs = s.rows[0] || [];
      for (let r = 0; r < s.rows.length; r++) {
        const row = s.rows[r];
        if (row.some((cell) => (cell || '').toLowerCase().includes(q))) {
          const obj: Record<string, string> = {};
          row.forEach((val, cIdx) => {
            if (val !== undefined && val !== '') {
              const key = hdrs[cIdx] ? `${indexToColLetters(cIdx)} (${hdrs[cIdx]})` : indexToColLetters(cIdx);
              obj[key] = val;
            }
          });
          matchingRows.push({ sheetName: s.name, rowNumber: r + 1, values: obj });
          if (matchingRows.length >= 60) break;
        }
      }
      if (matchingRows.length >= 60) break;
    }

    return {
      success: true,
      filename,
      sheets: sheetSummaries,
      matchingRows,
      markdownPreview:
        matchingRows.length > 0
          ? matchingRows
              .map((m) => `[${m.sheetName} Row ${m.rowNumber}] ${Object.entries(m.values).map(([k, v]) => `${k}: ${v}`).join(' | ')}`)
              .join('\n')
          : `No rows matched "${options.searchQuery}".`,
    };
  }

  // Select target sheet
  let targetSheet = wb.sheets[0];
  if (options.sheetName && options.sheetName.trim()) {
    const qName = options.sheetName.trim().toLowerCase();
    const matched =
      wb.sheets.find((s) => s.name.toLowerCase() === qName) ||
      wb.sheets.find((s) => s.name.toLowerCase().includes(qName));
    if (!matched) {
      return {
        success: false,
        filename,
        sheets: sheetSummaries,
        error: `Sheet "${options.sheetName}" not found. Available sheets: ${wb.sheetNames.join(', ')}`,
      };
    }
    targetSheet = matched;
  } else if (typeof options.sheetIndex === 'number' && options.sheetIndex >= 1) {
    const matched = wb.sheets[options.sheetIndex - 1];
    if (!matched) {
      return {
        success: false,
        filename,
        sheets: sheetSummaries,
        error: `Sheet #${options.sheetIndex} out of range (1..${wb.sheets.length}). Available: ${wb.sheetNames.join(', ')}`,
      };
    }
    targetSheet = matched;
  }

  if (options.range) {
    const parsedRange = parseA1Range(options.range);
    if (!parsedRange) {
      return {
        success: false,
        filename,
        sheets: sheetSummaries,
        selectedSheet: targetSheet.name,
        error: `Invalid A1 range "${options.range}". Example: "A1:F25".`,
      };
    }
    const rStart = Math.max(1, parsedRange.startRow);
    const rEnd = Math.min(targetSheet.totalRows, parsedRange.endRow, rStart + 199);
    const slicedRows: string[][] = [];
    for (let r = rStart - 1; r < rEnd; r++) {
      const srcRow = targetSheet.rows[r] || [];
      const rowSlice: string[] = [];
      for (let c = parsedRange.startCol; c <= Math.min(parsedRange.endCol, parsedRange.startCol + 29); c++) {
        rowSlice.push(srcRow[c] || '');
      }
      slicedRows.push(rowSlice);
    }

    return {
      success: true,
      filename,
      sheets: sheetSummaries,
      selectedSheet: targetSheet.name,
      range: `${indexToColLetters(parsedRange.startCol)}${rStart}:${indexToColLetters(parsedRange.endCol)}${rEnd}`,
      headers: targetSheet.rows[0] || [],
      rows: slicedRows,
      markdownPreview: formatGridAsMarkdown(slicedRows, 200, 30, rStart),
    };
  }

  const startRow = typeof options.startRow === 'number' && options.startRow >= 1 ? Math.floor(options.startRow) : 1;
  const endRow =
    typeof options.endRow === 'number' && options.endRow >= startRow
      ? Math.min(targetSheet.totalRows, Math.floor(options.endRow), startRow + 99)
      : Math.min(targetSheet.totalRows, startRow + 59);

  const sliced = targetSheet.rows.slice(startRow - 1, endRow);

  return {
    success: true,
    filename,
    sheets: sheetSummaries,
    selectedSheet: targetSheet.name,
    range: `Rows ${startRow}-${endRow} of ${targetSheet.totalRows}`,
    headers: (targetSheet.rows[0] || []).slice(0, 30),
    rows: sliced,
    markdownPreview: formatGridAsMarkdown(sliced, 100, 30, startRow),
  };
}

/**
 * Extracts text, tables, speaker notes, charts, and per-slide media mappings from PPTX, PPTM, PPSX, ODP, or legacy PPT.
 */
export async function parsePresentationBuffer(
  buffer: Buffer,
  filename: string
): Promise<ParsedPresentationData> {
  const ext = filename.split('.').pop()?.toLowerCase() || '';
  const slides: ParsedSlideData[] = [];
  let slideWidthPx = 1280;
  let slideHeightPx = 720;

  // 1. ODP (OpenDocument Presentation)
  if (ext === 'odp' && isZipBuffer(buffer)) {
    const JSZip = (await import('jszip')).default;
    const zip = await JSZip.loadAsync(buffer);
    const contentXml = await zip.file('content.xml')?.async('string');
    if (contentXml) {
      const pageMatches = contentXml.match(/<draw:page\b[^>]*>[\s\S]*?<\/draw:page>/gi) || [];
      for (let i = 0; i < pageMatches.length; i++) {
        const pageXml = pageMatches[i];
        const notesMatch = pageXml.match(/<presentation:notes\b[\s\S]*?<\/presentation:notes>/i);
        const bodyWithoutNotes = notesMatch ? pageXml.replace(notesMatch[0], '') : pageXml;
        const textLines = Array.from(bodyWithoutNotes.matchAll(/<text:p\b[^>]*>([\s\S]*?)<\/text:p>/gi))
          .map((m) => decodeXmlEntities(m[1].replace(/<[^>]+>/g, '')).replace(/\s+/g, ' ').trim())
          .filter(Boolean);
        const notesLines = notesMatch
          ? Array.from(notesMatch[0].matchAll(/<text:p\b[^>]*>([\s\S]*?)<\/text:p>/gi))
              .map((m) => decodeXmlEntities(m[1].replace(/<[^>]+>/g, '')).replace(/\s+/g, ' ').trim())
              .filter(Boolean)
          : [];
        const slideMedia: ParsedSlideMediaRef[] = [];
        for (const hrefMatch of pageXml.matchAll(/xlink:href="([^"]+)"/gi)) {
          const mediaFile = zip.file(hrefMatch[1]);
          if (mediaFile && /\.(png|jpe?g|webp|gif)$/i.test(hrefMatch[1])) {
            const mediaBuf = await mediaFile.async('nodebuffer');
            const mExt = hrefMatch[1].split('.').pop()?.toLowerCase() || 'png';
            slideMedia.push({
              filename: hrefMatch[1].split('/').pop() || 'image',
              zipPath: hrefMatch[1],
              buffer: mediaBuf,
              mimeType: mExt === 'png' ? 'image/png' : mExt === 'webp' ? 'image/webp' : 'image/jpeg',
            });
          }
        }
        const totalChars = textLines.join(' ').length;
        const hasVisuals = slideMedia.length > 0 || /<draw:(?:custom-shape|connector|line|rect|ellipse)/i.test(bodyWithoutNotes);
        slides.push({
          slideNumber: i + 1,
          title: textLines[0] || `Slide ${i + 1}`,
          textLines,
          tables: [],
          notes: notesLines.join(' '),
          chartSummaries: [],
          media: slideMedia,
          hasShapesOrVisuals: hasVisuals,
          needsVisualInspection: slideMedia.length > 0 || (hasVisuals && totalChars < 80),
        });
      }
    }
  }
  // 2. OOXML PPTX / PPTM / PPSX
  else if (isZipBuffer(buffer)) {
    const JSZip = (await import('jszip')).default;
    const zip = await JSZip.loadAsync(buffer);

    const presRels = await parseRelsMap(zip, 'ppt/_rels/presentation.xml.rels');
    const presXml = (await zip.file('ppt/presentation.xml')?.async('string')) || '';

    const sldSzMatch = presXml.match(/<p:sldSz\b([^>]+)\/?>/i);
    if (sldSzMatch) {
      const cx = parseInt(sldSzMatch[1].match(/\bcx="(\d+)"/i)?.[1] || '0', 10);
      const cy = parseInt(sldSzMatch[1].match(/\bcy="(\d+)"/i)?.[1] || '0', 10);
      if (cx > 0 && cy > 0) {
        slideWidthPx = 1280;
        slideHeightPx = Math.max(480, Math.min(1280, Math.round((1280 * cy) / cx)));
      }
    }

    const orderedSlidePaths: string[] = [];
    for (const m of presXml.matchAll(/<p:sldId\b([^>]+)\/?>/gi)) {
      const rId = m[1].match(/\br:id="([^"]+)"/i)?.[1];
      const rel = rId ? presRels.get(rId)?.target : undefined;
      if (rel) {
        const p = resolveZipTarget('ppt/', rel);
        if (zip.file(p)) orderedSlidePaths.push(p);
      }
    }

    if (orderedSlidePaths.length === 0) {
      const fallback = Object.keys(zip.files)
        .filter((p) => /^ppt\/slides\/slide\d+\.xml$/i.test(p))
        .sort((a, b) => {
          const na = parseInt(a.match(/slide(\d+)\.xml$/i)?.[1] || '0', 10);
          const nb = parseInt(b.match(/slide(\d+)\.xml$/i)?.[1] || '0', 10);
          return na - nb;
        });
      orderedSlidePaths.push(...fallback);
    }

    for (let i = 0; i < orderedSlidePaths.length; i++) {
      const slidePath = orderedSlidePaths[i];
      const slideNum = i + 1;
      const slideXml = (await zip.file(slidePath)?.async('string')) || '';
      const slideFileName = slidePath.split('/').pop() || `slide${slideNum}.xml`;
      const slideDir = slidePath.slice(0, slidePath.lastIndexOf('/') + 1);
      const slideRels = await parseRelsMap(zip, `${slideDir}_rels/${slideFileName}.rels`);

      // Extract tables first (<a:tbl>)
      const tables: string[][][] = [];
      let xmlWithoutTables = slideXml;
      for (const tblMatch of slideXml.matchAll(/<a:tbl\b[^>]*>[\s\S]*?<\/a:tbl>/gi)) {
        const tRows: string[][] = [];
        for (const trMatch of tblMatch[0].matchAll(/<a:tr\b[^>]*>[\s\S]*?<\/a:tr>/gi)) {
          const tCells: string[] = [];
          for (const tcMatch of trMatch[0].matchAll(/<a:tc\b[^>]*>[\s\S]*?<\/a:tc>/gi)) {
            const cellText = Array.from(tcMatch[0].matchAll(/<a:t\b[^>]*>([\s\S]*?)<\/a:t>/gi))
              .map((t) => decodeXmlEntities(t[1]))
              .join('')
              .replace(/\s+/g, ' ')
              .trim();
            tCells.push(cellText);
          }
          if (tCells.length > 0) tRows.push(tCells);
        }
        if (tRows.length > 0) tables.push(tRows);
        xmlWithoutTables = xmlWithoutTables.replace(tblMatch[0], '');
      }

      // Extract non-table text lines
      const textLines: string[] = [];
      for (const pMatch of xmlWithoutTables.matchAll(/<a:p\b[^>]*>([\s\S]*?)<\/a:p>/gi)) {
        const runs = Array.from(pMatch[1].matchAll(/<a:t\b[^>]*>([\s\S]*?)<\/a:t>/gi)).map((t) =>
          decodeXmlEntities(t[1])
        );
        const line = runs.join('').replace(/\s+/g, ' ').trim();
        if (line) textLines.push(line);
      }

      // Extract speaker notes, SmartArt diagrams, Charts, and Slide Media via slideRels
      let notes = '';
      const chartSummaries: string[] = [];
      const slideMedia: ParsedSlideMediaRef[] = [];

      // Collect picture placement bounding boxes from <p:pic>
      const picPlacementByRid = new Map<string, { x: number; y: number; cx: number; cy: number }>();
      for (const picMatch of slideXml.matchAll(/<p:pic\b[^>]*>[\s\S]*?<\/p:pic>/gi)) {
        const embedId = picMatch[0].match(/\br:embed="([^"]+)"/i)?.[1];
        const off = picMatch[0].match(/<a:off\b([^>]+)\/?>/i)?.[1] || '';
        const extAttr = picMatch[0].match(/<a:ext\b([^>]+)\/?>/i)?.[1] || '';
        const x = parseInt(off.match(/\bx="(-?\d+)"/i)?.[1] || '0', 10);
        const y = parseInt(off.match(/\by="(-?\d+)"/i)?.[1] || '0', 10);
        const cx = parseInt(extAttr.match(/\bcx="(\d+)"/i)?.[1] || '0', 10);
        const cy = parseInt(extAttr.match(/\bcy="(\d+)"/i)?.[1] || '0', 10);
        if (embedId) picPlacementByRid.set(embedId, { x, y, cx, cy });
      }

      for (const [rId, rel] of slideRels.entries()) {
        const resolved = resolveZipTarget(slideDir, rel.target);
        const relFile = zip.file(resolved);
        if (!relFile) continue;

        if (rel.type.includes('notesSlide') || /notesSlide\d+\.xml$/i.test(resolved)) {
          const notesXml = await relFile.async('string');
          const nLines = Array.from(notesXml.matchAll(/<a:p\b[^>]*>([\s\S]*?)<\/a:p>/gi))
            .map((pm) =>
              Array.from(pm[1].matchAll(/<a:t\b[^>]*>([\s\S]*?)<\/a:t>/gi))
                .map((t) => decodeXmlEntities(t[1]))
                .join('')
                .replace(/\s+/g, ' ')
                .trim()
            )
            .filter((l) => l && !/^\d+$/.test(l));
          if (nLines.length > 0) notes = nLines.join(' ');
        } else if (rel.type.includes('diagramData') || /diagrams\/data\d+\.xml$/i.test(resolved)) {
          const diagXml = await relFile.async('string');
          const dTexts = Array.from(diagXml.matchAll(/<a:t\b[^>]*>([\s\S]*?)<\/a:t>/gi))
            .map((t) => decodeXmlEntities(t[1]).trim())
            .filter(Boolean);
          if (dTexts.length > 0) {
            textLines.push(`[Diagram]: ${dTexts.join(' -> ')}`);
          }
        } else if (rel.type.includes('chart') || /charts\/chart\d+\.xml$/i.test(resolved)) {
          const chartXml = await relFile.async('string');
          const chartTitle = Array.from(chartXml.matchAll(/<c:title\b[\s\S]*?<a:t\b[^>]*>([\s\S]*?)<\/a:t>/gi))
            .map((m) => decodeXmlEntities(m[1]).trim())
            .join(' ');
          const seriesNames = Array.from(chartXml.matchAll(/<c:ser\b[\s\S]*?<c:tx\b[\s\S]*?<c:v\b[^>]*>([\s\S]*?)<\/c:v>/gi)).map((m) =>
            decodeXmlEntities(m[1]).trim()
          );
          const cats = Array.from(chartXml.matchAll(/<c:cat\b[\s\S]*?<c:v\b[^>]*>([\s\S]*?)<\/c:v>/gi))
            .slice(0, 12)
            .map((m) => decodeXmlEntities(m[1]).trim());
          const vals = Array.from(chartXml.matchAll(/<c:val\b[\s\S]*?<c:v\b[^>]*>([\s\S]*?)<\/c:v>/gi))
            .slice(0, 12)
            .map((m) => decodeXmlEntities(m[1]).trim());
          const summary = `Chart${chartTitle ? ` "${chartTitle}"` : ''}${seriesNames.length ? ` (Series: ${seriesNames.join(', ')})` : ''}${
            cats.length ? ` | Categories: ${cats.join(', ')}` : ''
          }${vals.length ? ` | Values: ${vals.join(', ')}` : ''}`;
          chartSummaries.push(summary);
        } else if (/\.(png|jpe?g|webp|gif|bmp)$/i.test(resolved)) {
          const mediaBuf = await relFile.async('nodebuffer');
          if (mediaBuf && mediaBuf.length > 0) {
            const mExt = resolved.split('.').pop()?.toLowerCase() || 'png';
            const origMime = mExt === 'png' ? 'image/png' : mExt === 'webp' ? 'image/webp' : mExt === 'gif' ? 'image/gif' : 'image/jpeg';
            const box = picPlacementByRid.get(rId);
            slideMedia.push({
              filename: resolved.split('/').pop() || `slide-${slideNum}-img`,
              zipPath: resolved,
              buffer: mediaBuf,
              mimeType: origMime,
              x: box?.x,
              y: box?.y,
              cx: box?.cx,
              cy: box?.cy,
            });
          }
        }
      }

      const totalTextChars = textLines.join(' ').length;
      const hasShapesOrVisuals =
        slideMedia.length > 0 ||
        chartSummaries.length > 0 ||
        /<p:pic\b|<a:custGeom|<a:prstGeom[^>]*prst="(?!rect")|<c:chart\b|<p:cxnSp\b/i.test(slideXml);
      const needsVisualInspection =
        slideMedia.length > 0 || chartSummaries.length > 0 || (hasShapesOrVisuals && totalTextChars < 90);

      slides.push({
        slideNumber: slideNum,
        title: textLines[0] || `Slide ${slideNum}`,
        textLines,
        tables,
        notes,
        chartSummaries,
        media: slideMedia,
        hasShapesOrVisuals,
        needsVisualInspection,
      });
    }
  }
  // 3. Legacy Binary .ppt (OLE2)
  else if (isOle2Buffer(buffer)) {
    const ole = extractOle2StreamsTextAndImages(buffer);
    const chunkedLines = ole.textRuns.slice(0, 200);
    const totalMedia = ole.images;
    if (chunkedLines.length > 0 || totalMedia.length > 0) {
      slides.push({
        slideNumber: 1,
        title: `${filename} (Extracted PPT Content)`,
        textLines: chunkedLines,
        tables: [],
        notes: '',
        chartSummaries: [],
        media: totalMedia.map((img, idx) => ({
          filename: `ppt-embedded-${idx + 1}.${img.mimeType === 'image/png' ? 'png' : 'jpg'}`,
          zipPath: `Pictures/${idx + 1}`,
          buffer: img.buffer,
          mimeType: img.mimeType,
        })),
        hasShapesOrVisuals: totalMedia.length > 0,
        needsVisualInspection: totalMedia.length > 0,
      });
    }
  }

  if (slides.length === 0) {
    slides.push({
      slideNumber: 1,
      title: filename,
      textLines: [`Unable to extract text from "${filename}". Try visually inspecting or converting to .pptx/.pdf.`],
      tables: [],
      notes: '',
      chartSummaries: [],
      media: [],
      hasShapesOrVisuals: false,
      needsVisualInspection: false,
    });
  }

  const visualSlides: number[] = [];
  let extractedText = `# Presentation: ${filename}\nTotal Slides: ${slides.length}\n\n`;

  for (const sl of slides) {
    if (sl.needsVisualInspection) visualSlides.push(sl.slideNumber);
    extractedText += `--- Slide ${sl.slideNumber}: ${sl.title} ---\n`;
    if (sl.textLines.length > 0) {
      extractedText += sl.textLines.map((l, idx) => (idx === 0 ? `## ${l}` : `- ${l}`)).join('\n') + '\n';
    } else {
      extractedText += '*(Visual slide / no native text — inspect slide as image with inspect_source_image)*\n';
    }
    for (const tbl of sl.tables) {
      extractedText += '\n' + formatGridAsMarkdown(tbl, 30, 12, 1);
    }
    for (const ch of sl.chartSummaries) {
      extractedText += `\n[${ch}]\n`;
    }
    if (sl.notes) {
      extractedText += `\n> Speaker Notes: ${sl.notes}\n`;
    }
    if (sl.media.length > 0) {
      extractedText += `[Slide Media (${sl.media.length}): ${sl.media.map((m) => m.filename).join(', ')}]\n`;
    }
    extractedText += '\n';
  }

  return {
    filename,
    slideWidthPx,
    slideHeightPx,
    slides,
    extractedText: extractedText.trim(),
    visualSlides,
  };
}

/**
 * Renders a presentation slide to a crisp JPEG data URL using @napi-rs/canvas (and embedded PPT media),
 * allowing Vision LLMs to read visual slides, charts, diagrams, or scanned PPT slides as images.
 */
const renderedSlideCache = new Map<string, { totalSlides: number; dataUrl: string; mimeType: 'image/jpeg'; width: number; height: number; byteLength: number }>();

export async function renderPresentationSlideAsImage(
  buffer: Buffer,
  filename: string,
  slideNumber = 1
): Promise<{
  success: boolean;
  slideNumber: number;
  totalSlides: number;
  mimeType: 'image/jpeg';
  width: number;
  height: number;
  byteLength: number;
  dataUrl: string;
  error?: string;
}> {
  const hash = crypto.createHash('sha1').update(buffer).digest('hex').slice(0, 16);
  const cacheKey = `${hash}:${slideNumber}`;
  const cached = renderedSlideCache.get(cacheKey);
  if (cached) {
    return { success: true, slideNumber, ...cached };
  }

  const parsed = await parsePresentationBuffer(buffer, filename);
  const totalSlides = parsed.slides.length;
  const clampedNum = Math.max(1, Math.min(slideNumber, totalSlides));
  const slide = parsed.slides[clampedNum - 1];
  if (!slide) {
    return {
      success: false,
      slideNumber,
      totalSlides,
      mimeType: 'image/jpeg',
      width: 0,
      height: 0,
      byteLength: 0,
      dataUrl: '',
      error: `Slide ${slideNumber} out of range (1..${totalSlides}).`,
    };
  }

  // Fast path: if the slide has 0-1 short text lines and 1 high-res image, return that optimized image directly!
  if (slide.textLines.length === 0 && slide.tables.length === 0 && slide.media.length === 1) {
    try {
      const opt = await optimizeImageBufferForVision(slide.media[0].buffer, slide.media[0].mimeType, {
        maxDimension: 1568,
        maxBytes: 850 * 1024,
        quality: 88,
      });
      const outMime = 'image/jpeg' as const;
      let finalBuf = opt.buffer;
      if (opt.mimeType !== 'image/jpeg') {
        const sharp = (await import('sharp')).default;
        finalBuf = await sharp(opt.buffer).flatten({ background: '#ffffff' }).jpeg({ quality: 88 }).toBuffer();
      }
      const dataUrl = `data:image/jpeg;base64,${finalBuf.toString('base64')}`;
      const res = {
        success: true,
        slideNumber: clampedNum,
        totalSlides,
        mimeType: outMime,
        width: opt.width || parsed.slideWidthPx,
        height: opt.height || parsed.slideHeightPx,
        byteLength: finalBuf.length,
        dataUrl,
      };
      renderedSlideCache.set(cacheKey, {
        totalSlides,
        dataUrl: res.dataUrl,
        mimeType: outMime,
        width: res.width,
        height: res.height,
        byteLength: res.byteLength,
      });
      return res;
    } catch {
      // Fall through to composite canvas renderer if single-image transcode fails
    }
  }

  // Composite full slide scene using @napi-rs/canvas
  try {
    const { createCanvas, loadImage } = await import('@napi-rs/canvas');
    const width = parsed.slideWidthPx;
    const height = parsed.slideHeightPx;
    const canvas = createCanvas(width, height);
    const ctx = canvas.getContext('2d');

    // Slide background
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, width, height);

    // Subtle header accent bar
    ctx.fillStyle = '#245C45';
    ctx.fillRect(0, 0, width, 10);

    // Standard PowerPoint 16:9 widescreen is ~12192000 x 6858000 EMU
    const slideEmuW = 12192000;
    const slideEmuH = Math.round((height / width) * slideEmuW);

    // Draw embedded images in their positioned bounding boxes (or clean grid fallback)
    for (let idx = 0; idx < slide.media.length; idx++) {
      const m = slide.media[idx];
      try {
        const opt = await optimizeImageBufferForVision(m.buffer, m.mimeType, { maxDimension: 1280, maxBytes: 700 * 1024 });
        const img = await loadImage(opt.buffer);
        if (m.cx && m.cy && m.cx > 0 && m.cy > 0) {
          const dx = Math.max(0, Math.round(((m.x || 0) / slideEmuW) * width));
          const dy = Math.max(0, Math.round(((m.y || 0) / slideEmuH) * height));
          const dw = Math.min(width - dx, Math.max(40, Math.round((m.cx / slideEmuW) * width)));
          const dh = Math.min(height - dy, Math.max(40, Math.round((m.cy / slideEmuH) * height)));
          ctx.drawImage(img, dx, dy, dw, dh);
        } else {
          const cols = slide.media.length === 1 ? 1 : 2;
          const cellW = Math.floor((width - 120) / cols);
          const cellH = Math.floor(height * 0.55);
          const dx = 60 + (idx % cols) * (cellW + 20);
          const dy = Math.floor(height * 0.34) + Math.floor(idx / cols) * 180;
          const scale = Math.min(cellW / img.width, cellH / img.height, 1);
          ctx.drawImage(img, dx, dy, Math.round(img.width * scale), Math.round(img.height * scale));
        }
      } catch {
        // Ignore single broken media item
      }
    }

    // Draw slide title and text blocks on clean semi-opaque backdrop if media exists behind
    const textMaxWidth = slide.media.length > 0 && slide.media.some((m) => (m.cx || 0) < slideEmuW * 0.7) ? Math.floor(width * 0.62) : width - 120;
    let cursorY = 58;

    if (slide.title) {
      ctx.fillStyle = '#151A17';
      ctx.font = 'bold 34px sans-serif';
      const words = slide.title.split(' ');
      let line = '';
      for (const w of words) {
        const test = line ? `${line} ${w}` : w;
        if (ctx.measureText(test).width > width - 120 && line) {
          ctx.fillText(line, 60, cursorY);
          cursorY += 42;
          line = w;
        } else {
          line = test;
        }
      }
      if (line) {
        ctx.fillText(line, 60, cursorY);
        cursorY += 48;
      }
      ctx.strokeStyle = '#DCE3DF';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(60, cursorY - 18);
      ctx.lineTo(width - 60, cursorY - 18);
      ctx.stroke();
    }

    ctx.fillStyle = '#27302B';
    ctx.font = '20px sans-serif';
    for (const item of slide.textLines.slice(1, 18)) {
      if (cursorY > height - 90) break;
      const words = (`• ${item}`).split(' ');
      let line = '';
      for (const w of words) {
        const test = line ? `${line} ${w}` : w;
        if (ctx.measureText(test).width > textMaxWidth && line) {
          ctx.fillText(line, 64, cursorY);
          cursorY += 28;
          line = `  ${w}`;
        } else {
          line = test;
        }
      }
      if (line && cursorY <= height - 70) {
        ctx.fillText(line, 64, cursorY);
        cursorY += 32;
      }
    }

    // Draw tables cleanly if present
    for (const tbl of slide.tables.slice(0, 2)) {
      if (cursorY > height - 100) break;
      const colCount = Math.max(1, ...tbl.map((r) => r.length));
      const tblW = width - 120;
      const colW = Math.floor(tblW / colCount);
      for (let r = 0; r < Math.min(tbl.length, 8); r++) {
        if (cursorY > height - 50) break;
        const rowH = 30;
        ctx.fillStyle = r === 0 ? '#245C45' : r % 2 === 0 ? '#F4F7F5' : '#FFFFFF';
        ctx.fillRect(60, cursorY, colW * colCount, rowH);
        ctx.strokeStyle = '#CBD5CF';
        ctx.strokeRect(60, cursorY, colW * colCount, rowH);
        ctx.fillStyle = r === 0 ? '#FFFFFF' : '#151A17';
        ctx.font = r === 0 ? 'bold 15px sans-serif' : '15px sans-serif';
        for (let c = 0; c < colCount; c++) {
          const val = (tbl[r][c] || '').slice(0, 28);
          ctx.fillText(val, 68 + c * colW, cursorY + 20);
        }
        cursorY += rowH;
      }
      cursorY += 16;
    }

    // Slide footer tag
    ctx.fillStyle = '#6B7C73';
    ctx.font = '14px sans-serif';
    ctx.fillText(`${filename} — Slide ${clampedNum} of ${totalSlides}`, 60, height - 24);

    const jpgBuf = canvas.toBuffer('image/jpeg', 88);
    const dataUrl = `data:image/jpeg;base64,${jpgBuf.toString('base64')}`;
    if (renderedSlideCache.size > 40) {
      const oldest = renderedSlideCache.keys().next().value;
      if (oldest) renderedSlideCache.delete(oldest);
    }
    renderedSlideCache.set(cacheKey, {
      totalSlides,
      dataUrl,
      mimeType: 'image/jpeg',
      width,
      height,
      byteLength: jpgBuf.length,
    });

    return {
      success: true,
      slideNumber: clampedNum,
      totalSlides,
      mimeType: 'image/jpeg',
      width,
      height,
      byteLength: jpgBuf.length,
      dataUrl,
    };
  } catch (err: unknown) {
    return {
      success: false,
      slideNumber: clampedNum,
      totalSlides,
      mimeType: 'image/jpeg',
      width: 0,
      height: 0,
      byteLength: 0,
      dataUrl: '',
      error: err instanceof Error ? err.message : 'Slide rendering failed.',
    };
  }
}

/**
 * Extracts text from ODT, RTF, IPYNB, EPUB, EML.
 */
export async function parseAdditionalDocumentFormat(
  buffer: Buffer,
  filename: string
): Promise<{ text: string; outline: string[]; mimeType: string; summaryLabel: string } | null> {
  const ext = filename.split('.').pop()?.toLowerCase() || '';

  if (ext === 'odt' && isZipBuffer(buffer)) {
    const JSZip = (await import('jszip')).default;
    const zip = await JSZip.loadAsync(buffer);
    const contentXml = await zip.file('content.xml')?.async('string');
    if (!contentXml) return null;
    const outline: string[] = [];
    let body = contentXml
      .replace(/<text:h\b[^>]*text:outline-level="(\d)"[^>]*>([\s\S]*?)<\/text:h>/gi, (_m, lvl, inner) => {
        const text = decodeXmlEntities(inner.replace(/<[^>]+>/g, ' ')).replace(/\s+/g, ' ').trim();
        if (!text) return '';
        const h = `${'#'.repeat(Math.min(6, Number(lvl) || 1))} ${text}`;
        outline.push(h);
        return `\n${h}\n`;
      })
      .replace(/<text:p\b[^>]*>([\s\S]*?)<\/text:p>/gi, (_m, inner) => {
        const text = decodeXmlEntities(inner.replace(/<[^>]+>/g, ' ')).replace(/\s+/g, ' ').trim();
        return text ? `${text}\n\n` : '';
      })
      .replace(/<[^>]+>/g, '');
    body = decodeXmlEntities(body).replace(/\n{3,}/g, '\n\n').trim();
    return {
      text: body || `OpenDocument Text "${filename}"`,
      outline,
      mimeType: 'application/vnd.oasis.opendocument.text',
      summaryLabel: 'OpenDocument Text',
    };
  }

  if (ext === 'rtf') {
    const raw = new TextDecoder('utf-8', { fatal: false }).decode(buffer);
    // Strip RTF header destination groups cleanly, decode \par, \tab, \'hh, \uN?
    let text = raw
      .replace(/\{\\(?:fonttbl|colortbl|stylesheet|info|pict|object|header|footer)[\s\S]*?\}/gi, ' ')
      .replace(/\\par\b\s?/g, '\n')
      .replace(/\\line\b\s?/g, '\n')
      .replace(/\\tab\b\s?/g, '\t')
      .replace(/\\u(-?\d+)\??/g, (_m, codeStr) => {
        let code = parseInt(codeStr, 10);
        if (code < 0) code += 65536;
        return String.fromCodePoint(code);
      })
      .replace(/\\'([0-9a-fA-F]{2})/g, (_m, hex) => String.fromCharCode(parseInt(hex, 16)))
      .replace(/\\[{}\\]/g, (m) => m[1])
      .replace(/\\[a-zA-Z]+-?\d*\s?/g, '')
      .replace(/[{}]/g, '')
      .replace(/\n{3,}/g, '\n\n')
      .trim();
    return {
      text: text || `RTF document "${filename}"`,
      outline: [],
      mimeType: 'application/rtf',
      summaryLabel: 'Rich Text Document (RTF)',
    };
  }

  if (ext === 'ipynb') {
    try {
      const json = JSON.parse(new TextDecoder('utf-8').decode(buffer));
      const cells = Array.isArray(json.cells) ? json.cells : [];
      const lang = json.metadata?.kernelspec?.language || 'python';
      const parts: string[] = [`# Jupyter Notebook: ${filename} (${cells.length} cells)\n`];
      cells.forEach((cell: any, idx: number) => {
        const src = Array.isArray(cell.source) ? cell.source.join('') : String(cell.source || '');
        if (!src.trim()) return;
        if (cell.cell_type === 'markdown') {
          parts.push(src.trim());
        } else if (cell.cell_type === 'code') {
          parts.push(`### Cell ${idx + 1} (${lang})\n\`\`\`${lang}\n${src.trim()}\n\`\`\``);
          const outs = Array.isArray(cell.outputs) ? cell.outputs : [];
          const outText = outs
            .map((o: any) => {
              if (Array.isArray(o.text)) return o.text.join('');
              if (o.data?.['text/plain']) {
                return Array.isArray(o.data['text/plain']) ? o.data['text/plain'].join('') : String(o.data['text/plain']);
              }
              return '';
            })
            .filter(Boolean)
            .join('\n')
            .slice(0, 800);
          if (outText.trim()) {
            parts.push(`Output:\n\`\`\`\n${outText.trim()}\n\`\`\``);
          }
        }
      });
      return {
        text: parts.join('\n\n'),
        outline: [],
        mimeType: 'application/x-ipynb+json',
        summaryLabel: `Jupyter Notebook (${cells.length} cells)`,
      };
    } catch {
      return null;
    }
  }

  if (ext === 'epub' && isZipBuffer(buffer)) {
    const JSZip = (await import('jszip')).default;
    const zip = await JSZip.loadAsync(buffer);
    const xhtmlFiles = Object.keys(zip.files)
      .filter((p) => /\.(x?html|htm)$/i.test(p) && !/toc\.x?html$/i.test(p))
      .sort()
      .slice(0, 30);
    const chapters: string[] = [`# EPUB Book: ${filename}\n`];
    for (const p of xhtmlFiles) {
      const html = await zip.file(p)?.async('string');
      if (!html) continue;
      const clean = decodeXmlEntities(
        html
          .replace(/<script\b[\s\S]*?<\/script>/gi, '')
          .replace(/<style\b[\s\S]*?<\/style>/gi, '')
          .replace(/<\/(?:p|div|h[1-6]|li)>/gi, '\n')
          .replace(/<[^>]+>/g, ' ')
      )
        .replace(/[ \t]+/g, ' ')
        .replace(/\n{3,}/g, '\n\n')
        .trim();
      if (clean.length > 20) chapters.push(clean);
    }
    return {
      text: chapters.join('\n\n---\n\n'),
      outline: [],
      mimeType: 'application/epub+zip',
      summaryLabel: `EPUB Book (${xhtmlFiles.length} chapters)`,
    };
  }

  if (ext === 'eml') {
    const raw = new TextDecoder('utf-8', { fatal: false }).decode(buffer);
    const splitIdx = raw.search(/\r?\n\r?\n/);
    const headers = splitIdx !== -1 ? raw.slice(0, splitIdx) : raw.slice(0, 1200);
    const body = splitIdx !== -1 ? raw.slice(splitIdx).replace(/<[^>]+>/g, ' ').trim() : '';
    const keepHeaders = headers
      .split(/\r?\n/)
      .filter((l) => /^(From|To|Cc|Subject|Date):/i.test(l))
      .join('\n');
    return {
      text: `# Email: ${filename}\n\n${keepHeaders}\n\n${body}`.trim(),
      outline: [],
      mimeType: 'message/rfc822',
      summaryLabel: 'Email Message (EML)',
    };
  }

  return null;
}
