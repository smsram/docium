import { CellBorder, CellData, NumberFormat, SheetData, SpreadsheetItem } from '@/lib/types';
import { colIndexToLetter, colLetterToIndex, formatCoord, parseCoord, parseRange } from './cellUtils';
import { extractNumericValue, formatCellValue } from './numberFormat';
import { FONT_CATALOG, resolveFontFamilyValue } from '@/lib/editor/fontCatalog';

function resolveExcelFontSpec(rawFont?: string): { name: string; familyNum: number } {
  const resolved = resolveFontFamilyValue(rawFont);
  const primary = resolved.split(',')[0].replace(/['"]/g, '').trim() || 'Calibri';
  const entry = FONT_CATALOG.find(
    (f) => f.name.toLowerCase() === primary.toLowerCase() || f.value.toLowerCase() === resolved.toLowerCase()
  );
  const cat = entry?.category;
  const familyNum =
    cat === 'serif' ? 1 :
    cat === 'monospace' ? 3 :
    cat === 'handwriting' ? 4 :
    cat === 'display' ? 5 : 2;
  return { name: (entry?.name || primary).slice(0, 31), familyNum };
}

function argbToCssHex(rgb?: string): string | undefined {
  if (!rgb) return undefined;
  const clean = rgb.trim().toUpperCase();
  if (/^[0-9A-F]{8}$/.test(clean)) return `#${clean.slice(2)}`;
  if (/^[0-9A-F]{6}$/.test(clean)) return `#${clean}`;
  return undefined;
}

function toAbsExcelRange(ref: string): string {
  const parsed = parseRange(ref);
  if (!parsed) return ref.toUpperCase();
  const s = `$${colIndexToLetter(parsed.start.col)}$${parsed.start.row}`;
  const e = `$${colIndexToLetter(parsed.end.col)}$${parsed.end.row}`;
  return parsed.start.col === parsed.end.col && parsed.start.row === parsed.end.row ? s : `${s}:${e}`;
}

function escapeXml(str: string): string {
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function unescapeXml(str: string): string {
  return str
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&apos;|&#39;/g, "'");
}

function toArgbHex(color?: string, fallback = 'FF000000'): string {
  if (!color) return fallback;
  const clean = color.replace('#', '').trim().toUpperCase();
  if (clean.length === 6 && /^[0-9A-F]{6}$/.test(clean)) return `FF${clean}`;
  if (clean.length === 8 && /^[0-9A-F]{8}$/.test(clean)) return clean;
  return fallback;
}

function mapNumFmtCode(fmt?: NumberFormat, sym = '$', dec?: number, custom?: string): { id: number; code?: string } {
  if (fmt === 'custom' && custom) return { id: 164, code: custom };
  switch (fmt) {
    case 'number': return { id: 3 }; // #,##0
    case 'number2': return { id: 4 }; // #,##0.00
    case 'currency': return { id: 165, code: `${sym}#,##0` };
    case 'currency2': return { id: 166, code: `${sym}#,##0.00` };
    case 'accounting': return { id: 44 };
    case 'percent': return { id: 167, code: '0.0%' };
    case 'percent2': return { id: 10 }; // 0.00%
    case 'scientific': return { id: 11 };
    case 'fraction': return { id: 12 };
    case 'short_date': return { id: 14 };
    case 'long_date': return { id: 168, code: '[$-F800]dddd, mmmm dd, yyyy' };
    case 'time': return { id: 19 };
    case 'datetime': return { id: 22 };
    case 'text': return { id: 49 };
    default:
      if (typeof dec === 'number') {
        const zeros = dec > 0 ? `.${'0'.repeat(dec)}` : '';
        return { id: 169, code: `#,##0${zeros}` };
      }
      return { id: 0 };
  }
}

export async function exportWorkbookToXlsx(
  doc: SpreadsheetItem,
  evaluatedMap: Map<string, string>
): Promise<Blob> {
  const JSZip = (await import('jszip')).default;
  const zip = new JSZip();

  // Style registries
  const fonts: string[] = [];
  const fontIndex = new Map<string, number>();
  const getFontId = (cell?: CellData): number => {
    const spec = resolveExcelFontSpec(cell?.fontFamily);
    const size = cell?.fontSize || 11;
    const bold = cell?.bold ? 1 : 0;
    const italic = cell?.italic ? 1 : 0;
    const underline = cell?.underline ? 1 : 0;
    const strike = cell?.strikethrough ? 1 : 0;
    const color = toArgbHex(cell?.color, 'FF171C19');
    const key = `${spec.name}|${size}|${bold}|${italic}|${underline}|${strike}|${color}`;
    if (fontIndex.has(key)) return fontIndex.get(key)!;
    const xml = `<font>${bold ? '<b/>' : ''}${italic ? '<i/>' : ''}${strike ? '<strike/>' : ''}${underline ? '<u/>' : ''}<sz val="${size}"/><color rgb="${color}"/><name val="${escapeXml(spec.name)}"/><family val="${spec.familyNum}"/></font>`;
    const id = fonts.length;
    fonts.push(xml);
    fontIndex.set(key, id);
    return id;
  };

  const fills: string[] = [
    '<fill><patternFill patternType="none"/></fill>',
    '<fill><patternFill patternType="gray125"/></fill>',
  ];
  const fillIndex = new Map<string, number>();
  const getFillId = (bg?: string): number => {
    if (!bg || bg === 'transparent') return 0;
    const argb = toArgbHex(bg, '');
    if (!argb) return 0;
    if (fillIndex.has(argb)) return fillIndex.get(argb)!;
    const xml = `<fill><patternFill patternType="solid"><fgColor rgb="${argb}"/><bgColor indexed="64"/></patternFill></fill>`;
    const id = fills.length;
    fills.push(xml);
    fillIndex.set(argb, id);
    return id;
  };

  const borders: string[] = ['<border><left/><right/><top/><bottom/><diagonal/></border>'];
  const borderIndex = new Map<string, number>();
  const serializeSide = (tag: string, b?: CellBorder) => {
    if (!b || !b.style || b.style === 'none') return `<${tag}/>`;
    const color = toArgbHex(b.color, 'FF171C19');
    return `<${tag} style="${b.style}"><color rgb="${color}"/></${tag}>`;
  };
  const getBorderId = (cell?: CellData): number => {
    if (!cell?.borderTop && !cell?.borderBottom && !cell?.borderLeft && !cell?.borderRight) return 0;
    const key = JSON.stringify([cell.borderTop, cell.borderBottom, cell.borderLeft, cell.borderRight]);
    if (borderIndex.has(key)) return borderIndex.get(key)!;
    const xml = `<border>${serializeSide('left', cell.borderLeft)}${serializeSide('right', cell.borderRight)}${serializeSide('top', cell.borderTop)}${serializeSide('bottom', cell.borderBottom)}<diagonal/></border>`;
    const id = borders.length;
    borders.push(xml);
    borderIndex.set(key, id);
    return id;
  };

  const customNumFmts = new Map<number, string>();
  let nextCustomFmtId = 170;
  const customFmtCodeToId = new Map<string, number>();

  const xfs: string[] = [];
  const xfIndex = new Map<string, number>();
  const getStyleId = (cell?: CellData): number => {
    const fId = getFontId(cell);
    const flId = getFillId(cell?.bg);
    const bId = getBorderId(cell);
    const mapped = mapNumFmtCode(cell?.format, cell?.currencySymbol || '$', cell?.decimalPlaces, cell?.customFormat);
    let numFmtId = mapped.id;
    if (mapped.code) {
      if (customFmtCodeToId.has(mapped.code)) {
        numFmtId = customFmtCodeToId.get(mapped.code)!;
      } else {
        numFmtId = nextCustomFmtId++;
        customFmtCodeToId.set(mapped.code, numFmtId);
        customNumFmts.set(numFmtId, mapped.code);
      }
    }
    const hAlign = cell?.align || '';
    const vAlign = cell?.verticalAlign === 'middle' ? 'center' : cell?.verticalAlign || '';
    const wrap = cell?.wrapText ? 1 : 0;
    const indent = cell?.indent || 0;
    const rot = cell?.textRotation || 0;
    const hasExplicitFont = Boolean(
      cell?.fontFamily ||
      cell?.fontSize ||
      cell?.bold ||
      cell?.italic ||
      cell?.underline ||
      cell?.strikethrough ||
      cell?.color
    );
    const key = `${fId}|${flId}|${bId}|${numFmtId}|${hAlign}|${vAlign}|${wrap}|${indent}|${rot}|${hasExplicitFont ? 1 : 0}`;
    if (xfIndex.has(key)) return xfIndex.get(key)!;

    const hasAlign = Boolean(hAlign || vAlign || wrap || indent || rot);
    const alignAttr = [
      hAlign ? `horizontal="${hAlign}"` : '',
      vAlign ? `vertical="${vAlign}"` : '',
      wrap ? 'wrapText="1"' : '',
      indent ? `indent="${indent}"` : '',
      rot ? `textRotation="${rot < 0 ? 90 + Math.abs(rot) : rot}"` : '',
    ]
      .filter(Boolean)
      .join(' ');

    const xml = `<xf numFmtId="${numFmtId}" fontId="${fId}" fillId="${flId}" borderId="${bId}" xfId="0"${
      fId > 0 || hasExplicitFont ? ' applyFont="1"' : ''
    }${flId > 0 ? ' applyFill="1"' : ''}${bId > 0 ? ' applyBorder="1"' : ''}${
      numFmtId > 0 ? ' applyNumberFormat="1"' : ''
    }${hasAlign ? ` applyAlignment="1"><alignment ${alignAttr}/></xf>` : '/>'}`;

    const id = xfs.length;
    xfs.push(xml);
    xfIndex.set(key, id);
    return id;
  };

  // Register base default xf (index 0)
  getStyleId(undefined);

  const sharedStrings: string[] = [];
  const ssMap = new Map<string, number>();
  const getSharedStringId = (s: string): number => {
    if (ssMap.has(s)) return ssMap.get(s)!;
    const idx = sharedStrings.length;
    sharedStrings.push(s);
    ssMap.set(s, idx);
    return idx;
  };

  // Build worksheets XML
  doc.sheets.forEach((sheet, sheetIdx) => {
    const rowsByNum = new Map<number, { colIdx: number; coord: string; cell: CellData }[]>();
    let maxRow = 1;
    let maxCol = 0;

    for (const [rawCoord, cell] of Object.entries(sheet.cells)) {
      const parsed = parseCoord(rawCoord);
      if (!parsed) continue;
      if (
        !cell.value &&
        !cell.bg &&
        !cell.borderTop &&
        !cell.borderBottom &&
        !cell.borderLeft &&
        !cell.borderRight &&
        !cell.fontFamily &&
        !cell.fontSize &&
        !cell.bold &&
        !cell.italic &&
        !cell.color
      ) continue;
      maxRow = Math.max(maxRow, parsed.row);
      maxCol = Math.max(maxCol, parsed.col);
      const list = rowsByNum.get(parsed.row) || [];
      list.push({ colIdx: parsed.col, coord: formatCoord(parsed.col, parsed.row), cell });
      rowsByNum.set(parsed.row, list);
    }

    // Frozen panes view
    const fRow = sheet.frozenPanes?.row || 0;
    const fCol = sheet.frozenPanes?.col || 0;
    const showGrid = sheet.gridlinesVisible !== false ? '1' : '0';
    let paneXml = '';
    if (fRow > 0 || fCol > 0) {
      const topLeft = formatCoord(fCol, fRow + 1);
      paneXml = `<pane ${fCol > 0 ? `xSplit="${fCol}" ` : ''}${fRow > 0 ? `ySplit="${fRow}" ` : ''}topLeftCell="${topLeft}" activePane="bottomRight" state="frozen"/>`;
    }

    // Column widths
    const colEntries = Object.entries(sheet.colProps || {});
    const colsXml =
      colEntries.length > 0
        ? `<cols>${colEntries
            .map(([colLetter, props]) => {
              const idx = colLetterToIndex(colLetter) + 1;
              const widthChars = props.width ? Math.max(2, Math.round((props.width / 7.5) * 100) / 100) : 12;
              return `<col min="${idx}" max="${idx}" width="${widthChars}" customWidth="1"${props.hidden ? ' hidden="1"' : ''}/>`;
            })
            .join('')}</cols>`
        : '';

    // Rows & cells
    const sortedRowNums = Array.from(rowsByNum.keys()).sort((a, b) => a - b);
    const rowXmls: string[] = [];
    for (const rNum of sortedRowNums) {
      const rowCells = (rowsByNum.get(rNum) || []).sort((a, b) => a.colIdx - b.colIdx);
      const rProp = sheet.rowProps?.[rNum];
      const htPt = rProp?.height ? Math.round((rProp.height * 72) / 96 * 10) / 10 : undefined;
      const cellXmls = rowCells
        .map(({ coord, cell }) => {
          const styleId = getStyleId(cell);
          const raw = cell.value ?? '';
          if (raw.startsWith('=')) {
            const formulaBody = raw.slice(1);
            const cached = evaluatedMap.get(`${sheet.id}::${coord}`) ?? '';
            const numVal = Number(cached);
            if (cached !== '' && Number.isFinite(numVal) && !cached.startsWith('#')) {
              return `<c r="${coord}" s="${styleId}"><f>${escapeXml(formulaBody)}</f><v>${numVal}</v></c>`;
            }
            return `<c r="${coord}" t="str" s="${styleId}"><f>${escapeXml(formulaBody)}</f><v>${escapeXml(cached)}</v></c>`;
          }
          const numMaybe = cell.format !== 'text' ? extractNumericValue(raw) : null;
          const looksLikeZipOrId = /^0\d+/.test(raw.trim());
          if (numMaybe !== null && !looksLikeZipOrId) {
            return `<c r="${coord}" s="${styleId}"><v>${numMaybe}</v></c>`;
          }
          if (raw.toUpperCase() === 'TRUE' || raw.toUpperCase() === 'FALSE') {
            return `<c r="${coord}" t="b" s="${styleId}"><v>${raw.toUpperCase() === 'TRUE' ? 1 : 0}</v></c>`;
          }
          const ssId = getSharedStringId(raw);
          return `<c r="${coord}" t="s" s="${styleId}"><v>${ssId}</v></c>`;
        })
        .join('');

      rowXmls.push(
        `<row r="${rNum}"${htPt ? ` ht="${htPt}" customHeight="1"` : ''}${rProp?.hidden ? ' hidden="1"' : ''}>${cellXmls}</row>`
      );
    }

    const mergeCellsXml =
      sheet.mergedRanges && sheet.mergedRanges.length > 0
        ? `<mergeCells count="${sheet.mergedRanges.length}">${sheet.mergedRanges
            .map((m) => `<mergeCell ref="${escapeXml(m.toUpperCase())}"/>`)
            .join('')}</mergeCells>`
        : '';

    const tabColorXml = sheet.tabColor
      ? `<sheetPr><tabColor rgb="${toArgbHex(sheet.tabColor)}"/></sheetPr>`
      : '';

    const lrMargin = sheet.pageMargins === 'narrow' ? '0.25' : sheet.pageMargins === 'wide' ? '1.0' : '0.7';
    const tbMargin = sheet.pageMargins === 'narrow' ? '0.5' : sheet.pageMargins === 'wide' ? '1.0' : '0.75';
    const paperCode = sheet.pageSize === 'Letter' ? 1 : sheet.pageSize === 'Legal' ? 5 : 9;
    const orient = sheet.pageOrientation || 'landscape';
    const pageMarginsXml = `<pageMargins left="${lrMargin}" right="${lrMargin}" top="${tbMargin}" bottom="${tbMargin}" header="0.3" footer="0.3"/>`;
    const pageSetupXml = `<pageSetup paperSize="${paperCode}" orientation="${orient}"/>`;

    const sheetXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">
  ${tabColorXml}
  <dimension ref="A1:${formatCoord(maxCol, maxRow)}"/>
  <sheetViews><sheetView showGridLines="${showGrid}" workbookViewId="0">${paneXml}</sheetView></sheetViews>
  <sheetFormatPr defaultRowHeight="18"/>
  ${colsXml}
  <sheetData>${rowXmls.join('')}</sheetData>
  ${mergeCellsXml}
  ${pageMarginsXml}
  ${pageSetupXml}
</worksheet>`;

    zip.file(`xl/worksheets/sheet${sheetIdx + 1}.xml`, sheetXml);
  });

  // Styles XML
  const numFmtsXml =
    customNumFmts.size > 0
      ? `<numFmts count="${customNumFmts.size}">${Array.from(customNumFmts.entries())
          .map(([id, code]) => `<numFmt numFmtId="${id}" formatCode="${escapeXml(code)}"/>`)
          .join('')}</numFmts>`
      : '';

  const stylesXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">
  ${numFmtsXml}
  <fonts count="${fonts.length}">${fonts.join('')}</fonts>
  <fills count="${fills.length}">${fills.join('')}</fills>
  <borders count="${borders.length}">${borders.join('')}</borders>
  <cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>
  <cellXfs count="${xfs.length}">${xfs.join('')}</cellXfs>
</styleSheet>`;
  zip.file('xl/styles.xml', stylesXml);

  // Shared strings XML
  const ssXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<sst xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" count="${sharedStrings.length}" uniqueCount="${sharedStrings.length}">
  ${sharedStrings.map((s) => `<si><t xml:space="preserve">${escapeXml(s)}</t></si>`).join('')}
</sst>`;
  zip.file('xl/sharedStrings.xml', ssXml);

  // Workbook XML
  const printAreaNames = doc.sheets
    .map((s, idx) =>
      s.printArea
        ? `<definedName name="_xlnm.Print_Area" localSheetId="${idx}">'${escapeXml(s.name.slice(0, 31))}'!${escapeXml(toAbsExcelRange(s.printArea))}</definedName>`
        : ''
    )
    .filter(Boolean);
  const customDefinedNames = doc.namedRanges
    ? Object.entries(doc.namedRanges).map(
        ([name, ref]) => `<definedName name="${escapeXml(name)}">${escapeXml(ref)}</definedName>`
      )
    : [];
  const allDefinedNames = [...customDefinedNames, ...printAreaNames];
  const definedNamesXml =
    allDefinedNames.length > 0 ? `<definedNames>${allDefinedNames.join('')}</definedNames>` : '';

  const workbookXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">
  <sheets>
    ${doc.sheets
      .map((s, idx) => `<sheet name="${escapeXml(s.name.slice(0, 31))}" sheetId="${idx + 1}" r:id="rId${idx + 1}"/>`)
      .join('')}
  </sheets>
  ${definedNamesXml}
</workbook>`;
  zip.file('xl/workbook.xml', workbookXml);

  // Workbook rels
  const wbRelsXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  ${doc.sheets
    .map(
      (_s, idx) =>
        `<Relationship Id="rId${idx + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet${idx + 1}.xml"/>`
    )
    .join('')}
  <Relationship Id="rIdStyles" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>
  <Relationship Id="rIdSS" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/sharedStrings" Target="sharedStrings.xml"/>
</Relationships>`;
  zip.file('xl/_rels/workbook.xml.rels', wbRelsXml);

  // Content types
  const contentTypesXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
  <Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
  <Default Extension="xml" ContentType="application/xml"/>
  <Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>
  <Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>
  <Override PartName="/xl/sharedStrings.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sharedStrings+xml"/>
  ${doc.sheets
    .map(
      (_s, idx) =>
        `<Override PartName="/xl/worksheets/sheet${idx + 1}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`
    )
    .join('')}
</Types>`;
  zip.file('[Content_Types].xml', contentTypesXml);

  // Root rels
  zip.file(
    '_rels/.rels',
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/>
</Relationships>`
  );

  return zip.generateAsync({
    type: 'blob',
    mimeType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  });
}

function parseDelimitedText(text: string, delimiter: string): SheetData {
  const rows: string[][] = [];
  let row: string[] = [];
  let field = '';
  let inQuotes = false;

  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (inQuotes) {
      if (ch === '"' && text[i + 1] === '"') {
        field += '"';
        i++;
      } else if (ch === '"') {
        inQuotes = false;
      } else {
        field += ch;
      }
    } else {
      if (ch === '"') inQuotes = true;
      else if (ch === delimiter) {
        row.push(field);
        field = '';
      } else if (ch === '\r' && text[i + 1] === '\n') {
        row.push(field);
        rows.push(row);
        row = [];
        field = '';
        i++;
      } else if (ch === '\n' || ch === '\r') {
        row.push(field);
        rows.push(row);
        row = [];
        field = '';
      } else {
        field += ch;
      }
    }
  }
  if (field !== '' || row.length > 0) {
    row.push(field);
    rows.push(row);
  }

  const cells: Record<string, CellData> = {};
  let maxCols = 26;
  rows.forEach((rVals, rIdx) => {
    maxCols = Math.max(maxCols, rVals.length);
    rVals.forEach((val, cIdx) => {
      if (val !== '') {
        cells[formatCoord(cIdx, rIdx + 1)] = {
          value: val,
          bold: rIdx === 0,
        };
      }
    });
  });

  return {
    id: `s-${Date.now()}`,
    name: 'Imported Data',
    rowCount: Math.max(100, rows.length + 20),
    colCount: Math.max(26, maxCols + 4),
    gridlinesVisible: true,
    headingsVisible: true,
    cells,
  };
}

export async function importSpreadsheetFile(file: File): Promise<{ sheets: SheetData[]; title?: string }> {
  const ext = file.name.split('.').pop()?.toLowerCase() || '';
  const baseTitle = file.name.replace(/\.[^.]+$/, '');

  if (ext === 'csv' || ext === 'tsv') {
    const text = await file.text();
    const sheet = parseDelimitedText(text, ext === 'tsv' ? '\t' : ',');
    sheet.name = baseTitle.slice(0, 31) || 'Sheet 1';
    return { sheets: [sheet], title: baseTitle };
  }

  if (ext === 'xlsx' || ext === 'xlsm') {
    const JSZip = (await import('jszip')).default;
    const buffer = await file.arrayBuffer();
    const zip = await JSZip.loadAsync(buffer);

    // 1. Parse shared strings
    const sharedStrings: string[] = [];
    const ssXml = await zip.file('xl/sharedStrings.xml')?.async('string');
    if (ssXml) {
      const siMatches = ssXml.match(/<si[\s\S]*?<\/si>/g) || [];
      for (const si of siMatches) {
        const tParts = Array.from(si.matchAll(/<t(?:\s+[^>]*)?>([\s\S]*?)<\/t>/g)).map((m) => unescapeXml(m[1]));
        sharedStrings.push(tParts.join(''));
      }
    }

    // 2. Parse workbook & rels for sheet names
    const wbXml = (await zip.file('xl/workbook.xml')?.async('string')) || '';
    const relsXml = (await zip.file('xl/_rels/workbook.xml.rels')?.async('string')) || '';
    const relMap = new Map<string, string>();
    for (const m of relsXml.matchAll(/<Relationship\s+[^>]*Id="([^"]+)"[^>]*Target="([^"]+)"/g)) {
      relMap.set(m[1], m[2].replace(/^\/?xl\//, 'xl/'));
    }

    const sheetSpecs: { name: string; path: string }[] = [];
    for (const m of wbXml.matchAll(/<sheet\s+[^>]*name="([^"]+)"[^>]*r:id="([^"]+)"/g)) {
      const name = unescapeXml(m[1]);
      const target = relMap.get(m[2]);
      if (target) {
        const fullPath = target.startsWith('xl/') ? target : `xl/${target}`;
        if (zip.file(fullPath)) sheetSpecs.push({ name, path: fullPath });
      }
    }

    if (sheetSpecs.length === 0) {
      Object.keys(zip.files)
        .filter((p) => /^xl\/worksheets\/sheet\d+\.xml$/i.test(p))
        .sort()
        .forEach((p, idx) => sheetSpecs.push({ name: `Sheet ${idx + 1}`, path: p }));
    }

    // Parse xl/styles.xml so imported .xlsx retains fonts, colors, fills, alignments & borders
    const parsedStyles: Array<Partial<CellData>> = [];
    const stylesXmlText = await zip.file('xl/styles.xml')?.async('string');
    if (stylesXmlText) {
      const fontNodes = stylesXmlText.match(/<font\b[^>]*>[\s\S]*?<\/font>/g) || [];
      const importedFonts = fontNodes.map((fXml) => {
        const name = unescapeXml(fXml.match(/<name\s+[^>]*val="([^"]+)"/)?.[1] || 'Calibri');
        const szStr = fXml.match(/<sz\s+[^>]*val="([\d.]+)"/)?.[1];
        const rgb = fXml.match(/<color\s+[^>]*rgb="([0-9A-Fa-f]{6,8})"/)?.[1];
        const bold = /<b\b(?:\s+val="(?:1|true)")?[^>]*\/?>/i.test(fXml) && !/<b\s+val="0"/i.test(fXml);
        const italic = /<i\b(?:\s+val="(?:1|true)")?[^>]*\/?>/i.test(fXml) && !/<i\s+val="0"/i.test(fXml);
        const underline = /<u\b(?:\s+val="(?!none)[^"]+")?[^>]*\/?>/i.test(fXml) && !/<u\s+val="none"/i.test(fXml);
        const strikethrough = /<strike\b[^>]*\/?>/i.test(fXml);
        return {
          fontFamily: resolveFontFamilyValue(name),
          fontSize: szStr ? Number(szStr) : undefined,
          color: argbToCssHex(rgb),
          bold: bold || undefined,
          italic: italic || undefined,
          underline: underline || undefined,
          strikethrough: strikethrough || undefined,
        };
      });

      const fillNodes = stylesXmlText.match(/<fill\b[^>]*>[\s\S]*?<\/fill>/g) || [];
      const importedFills = fillNodes.map((flXml) => {
        if (!/patternType="solid"/i.test(flXml)) return undefined;
        const rgb = flXml.match(/<fgColor\s+[^>]*rgb="([0-9A-Fa-f]{6,8})"/)?.[1];
        return argbToCssHex(rgb);
      });

      const borderNodes = stylesXmlText.match(/<border\b[^>]*>[\s\S]*?<\/border>/g) || [];
      const parseSide = (bXml: string, tag: string): CellBorder | undefined => {
        const m = bXml.match(new RegExp(`<${tag}\\s+([^>]*)(?:\\/>|>([\\s\\S]*?)<\\/${tag}>)`));
        if (!m) return undefined;
        const styleAttr = m[1].match(/style="([^"]+)"/)?.[1] as CellBorder['style'] | undefined;
        if (!styleAttr) return undefined;
        const rgb = (m[2] || '').match(/rgb="([0-9A-Fa-f]{6,8})"/)?.[1];
        return { style: styleAttr, color: argbToCssHex(rgb) || '#171C19' };
      };
      const importedBorders = borderNodes.map((bXml) => ({
        borderLeft: parseSide(bXml, 'left'),
        borderRight: parseSide(bXml, 'right'),
        borderTop: parseSide(bXml, 'top'),
        borderBottom: parseSide(bXml, 'bottom'),
      }));

      const cellXfsBlock = stylesXmlText.match(/<cellXfs\b[^>]*>([\s\S]*?)<\/cellXfs>/)?.[1] || '';
      const xfNodes = cellXfsBlock.match(/<xf\b[^>]*?(?:\/>|>[\s\S]*?<\/xf>)/g) || [];
      for (const xfXml of xfNodes) {
        const fId = parseInt(xfXml.match(/fontId="(\d+)"/)?.[1] || '0', 10);
        const flId = parseInt(xfXml.match(/fillId="(\d+)"/)?.[1] || '0', 10);
        const bId = parseInt(xfXml.match(/borderId="(\d+)"/)?.[1] || '0', 10);
        const hAlign = xfXml.match(/horizontal="(left|center|right)"/)?.[1] as CellData['align'] | undefined;
        const vAlignRaw = xfXml.match(/vertical="(top|center|bottom)"/)?.[1];
        const verticalAlign = (vAlignRaw === 'center' ? 'middle' : vAlignRaw) as CellData['verticalAlign'] | undefined;
        const wrapText = /wrapText="1"/.test(xfXml) ? true : undefined;
        const fSpec = importedFonts[fId] || {};
        const bgSpec = importedFills[flId];
        const bSpec = importedBorders[bId] || {};
        parsedStyles.push({
          ...fSpec,
          ...(bgSpec ? { bg: bgSpec } : {}),
          ...bSpec,
          ...(hAlign ? { align: hAlign } : {}),
          ...(verticalAlign ? { verticalAlign } : {}),
          ...(wrapText ? { wrapText } : {}),
        });
      }
    }

    const parsedSheets: SheetData[] = [];
    for (let sIdx = 0; sIdx < sheetSpecs.length; sIdx++) {
      const spec = sheetSpecs[sIdx];
      const xml = (await zip.file(spec.path)?.async('string')) || '';
      const cells: Record<string, CellData> = {};
      let maxRow = 100;
      let maxCol = 26;

      for (const cMatch of xml.matchAll(/<c\s+([^>]*?)(?:\/>|>([\s\S]*?)<\/c>)/g)) {
        const attrsStr = cMatch[1];
        const inner = cMatch[2] || '';
        const rAttr = attrsStr.match(/\br="([A-Z]+\d+)"/i);
        if (!rAttr) continue;
        const coord = rAttr[1].toUpperCase();
        const parsedC = parseCoord(coord);
        if (parsedC) {
          maxRow = Math.max(maxRow, parsedC.row + 15);
          maxCol = Math.max(maxCol, parsedC.col + 4);
        }

        const tAttr = attrsStr.match(/\bt="([^"]+)"/)?.[1];
        const sAttr = attrsStr.match(/\bs="(\d+)"/)?.[1];
        const fMatch = inner.match(/<f(?:\s+[^>]*)?>([\s\S]*?)<\/f>/);
        const vMatch = inner.match(/<v>([\s\S]*?)<\/v>/);
        const isInline = inner.match(/<is>[\s\S]*?<t[^>]*>([\s\S]*?)<\/t>[\s\S]*?<\/is>/);

        let value = '';
        if (fMatch) {
          value = `=${unescapeXml(fMatch[1])}`;
        } else if (tAttr === 's' && vMatch) {
          const idx = parseInt(vMatch[1], 10);
          value = sharedStrings[idx] ?? '';
        } else if (tAttr === 'inlineStr' && isInline) {
          value = unescapeXml(isInline[1]);
        } else if (tAttr === 'b' && vMatch) {
          value = vMatch[1] === '1' ? 'TRUE' : 'FALSE';
        } else if (vMatch) {
          value = unescapeXml(vMatch[1]);
        }

        const styleObj = sAttr ? parsedStyles[parseInt(sAttr, 10)] : undefined;
        const cleanStyle = styleObj
          ? (Object.fromEntries(Object.entries(styleObj).filter(([, v]) => v !== undefined)) as Partial<CellData>)
          : undefined;
        if (value !== '' || (cleanStyle && Object.keys(cleanStyle).length > 0)) {
          cells[coord] = { value, ...(cleanStyle || {}) };
        }
      }

      // Merged cells
      const mergedRanges: string[] = [];
      for (const mMatch of xml.matchAll(/<mergeCell\s+ref="([^"]+)"/g)) {
        mergedRanges.push(mMatch[1].toUpperCase());
      }

      // Frozen panes
      const paneMatch = xml.match(/<pane\s+([^>]+)state="frozen"/);
      let frozenPanes: SheetData['frozenPanes'];
      if (paneMatch) {
        const yS = paneMatch[1].match(/ySplit="(\d+)"/)?.[1];
        const xS = paneMatch[1].match(/xSplit="(\d+)"/)?.[1];
        frozenPanes = {
          row: yS ? parseInt(yS, 10) : undefined,
          col: xS ? parseInt(xS, 10) : undefined,
        };
      }

      parsedSheets.push({
        id: `s-${Date.now()}-${sIdx}`,
        name: spec.name,
        rowCount: maxRow,
        colCount: maxCol,
        gridlinesVisible: true,
        headingsVisible: true,
        mergedRanges,
        frozenPanes,
        cells,
      });
    }

    if (parsedSheets.length > 0) {
      return { sheets: parsedSheets, title: baseTitle };
    }
  }

  throw new Error(`Unsupported spreadsheet format ".${ext}". Use .xlsx, .csv, or .tsv.`);
}

export function exportSheetToCsv(sheet: SheetData, evaluatedMap: Map<string, string>, delimiter = ','): string {
  let maxRow = 1;
  let maxCol = 1;
  for (const coord of Object.keys(sheet.cells)) {
    const p = parseCoord(coord);
    if (p && (sheet.cells[coord]?.value ?? '') !== '') {
      maxRow = Math.max(maxRow, p.row);
      maxCol = Math.max(maxCol, p.col + 1);
    }
  }

  const lines: string[] = [];
  for (let r = 1; r <= maxRow; r++) {
    const rowCols: string[] = [];
    for (let c = 0; c < maxCol; c++) {
      const coord = formatCoord(c, r);
      const cell = sheet.cells[coord];
      const evalVal = evaluatedMap.get(`${sheet.id}::${coord}`) ?? cell?.value ?? '';
      const display = formatCellValue(evalVal, cell);
      const escaped = display.includes(delimiter) || display.includes('"') || display.includes('\n')
        ? `"${display.replace(/"/g, '""')}"`
        : display;
      rowCols.push(escaped);
    }
    lines.push(rowCols.join(delimiter));
  }
  return lines.join('\n');
}

export function exportWorkbookToHtml(doc: SpreadsheetItem, evaluatedMap: Map<string, string>): string {
  const sections = doc.sheets.map((sheet) => {
    let maxRow = 1;
    let maxCol = 1;
    for (const coord of Object.keys(sheet.cells)) {
      const p = parseCoord(coord);
      if (p && (sheet.cells[coord]?.value ?? '') !== '') {
        maxRow = Math.max(maxRow, p.row);
        maxCol = Math.max(maxCol, p.col + 1);
      }
    }
    let tableRows = '';
    for (let r = 1; r <= maxRow; r++) {
      let tds = '';
      for (let c = 0; c < maxCol; c++) {
        const coord = formatCoord(c, r);
        const cell = sheet.cells[coord];
        const evalVal = evaluatedMap.get(`${sheet.id}::${coord}`) ?? cell?.value ?? '';
        const display = formatCellValue(evalVal, cell);
        const styles = [
          `font-family:${resolveFontFamilyValue(cell?.fontFamily)}`,
          cell?.fontSize ? `font-size:${cell.fontSize}pt` : 'font-size:11pt',
          cell?.bold ? 'font-weight:700' : '',
          cell?.italic ? 'font-style:italic' : '',
          cell?.underline ? 'text-decoration:underline' : '',
          cell?.bg ? `background:${cell.bg}` : '',
          cell?.color ? `color:${cell.color}` : '',
          cell?.align ? `text-align:${cell.align}` : '',
        ]
          .filter(Boolean)
          .join(';');
        const innerHtml = cell?.image?.src
          ? `<img src="${escapeXml(cell.image.src)}" alt="${escapeXml(cell.image.alt || 'Cell image')}" style="max-height:80px;max-width:140px;object-fit:contain"/>`
          : escapeXml(display);
        tds += `<td style="border:1px solid #cbd5e1;padding:6px 10px;${styles}">${innerHtml}</td>`;
      }
      tableRows += `<tr>${tds}</tr>`;
    }
    return `<h2 style="font-family:Calibri,sans-serif;color:#245C45;margin-top:24px">${escapeXml(sheet.name)}</h2><table style="border-collapse:collapse;font-family:Calibri,sans-serif;font-size:13px">${tableRows}</table>`;
  });

  return `<!DOCTYPE html><html><head><meta charset="utf-8"><title>${escapeXml(doc.title)}</title></head><body style="padding:24px;background:#fff">${sections.join('')}</body></html>`;
}
