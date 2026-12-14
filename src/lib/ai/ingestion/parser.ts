import { extractPdfDocument, optimizeImageBufferForVision, detectImageMimeFromBuffer } from '../pdf/pdfService';
import {
  parseSpreadsheetBuffer,
  parsePresentationBuffer,
  parseAdditionalDocumentFormat,
} from './officeParser';

/**
 * Multimodal Document Parser
 * Parses diverse file types:
 * - PDF
 * - DOCX and DOC
 * - PPTX and PPT
 * - XLSX and XLS
 * - CSV
 * - TXT
 * - Markdown
 * - HTML
 * - PNG, JPG, JPEG, WEBP
 *
 * Preserves headings, lists, hierarchy, tables, page numbers,
 * slide numbers, sheet names, cell references, and embedded image assets.
 */

export interface DocumentImageAsset {
  id: string;
  sourceId: string;
  documentId?: string;
  page?: number;
  slide?: number;
  sheet?: string;
  position: number;
  dimensions?: { width: number; height: number };
  mimeType: string;
  url: string; // Base64 data URL or storage URL
  caption?: string;
  ocrText?: string;
}

export interface ParsedDocumentResult {
  title: string;
  type: 'pdf' | 'docx' | 'xlsx' | 'pptx' | 'txt' | 'md' | 'image' | 'url';
  extractedText: string;
  snippet: string;
  pageCount?: number;
  slideCount?: number;
  sheetNames?: string[];
  visualPages?: number[];
  outline?: string[];
  mimeType: string;
  fileSize: string;
  contentHash: string;
  embeddedImages?: DocumentImageAsset[];
  ocrText?: string;
  imageDescription?: string;
}

function decodeXmlAndHtmlEntities(input: string): string {
  return input
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&apos;|&#39;/g, "'")
    .replace(/&nbsp;/g, ' ')
    .replace(/&#(\d+);/g, (_m, dec) => String.fromCharCode(parseInt(dec, 10) || 32))
    .replace(/&#x([0-9a-fA-F]+);/g, (_m, hex) => String.fromCharCode(parseInt(hex, 16) || 32));
}

function htmlTableToMarkdown(tableHtml: string): string {
  const rows: string[][] = [];
  const rowMatches = tableHtml.match(/<tr\b[^>]*>[\s\S]*?<\/tr>/gi) || [];
  for (const rowHtml of rowMatches) {
    const cells: string[] = [];
    const cellMatches = rowHtml.match(/<(?:th|td)\b[^>]*>[\s\S]*?<\/(?:th|td)>/gi) || [];
    for (const cellHtml of cellMatches) {
      const inner = decodeXmlAndHtmlEntities(
        cellHtml
          .replace(/<br\s*\/?>/gi, ' ')
          .replace(/<\/p>/gi, ' ')
          .replace(/<[^>]+>/g, ' ')
      )
        .replace(/\|/g, '\\|')
        .replace(/\s+/g, ' ')
        .trim();
      cells.push(inner);
    }
    if (cells.length > 0) rows.push(cells);
  }
  if (rows.length === 0) return '';
  const colCount = Math.max(...rows.map((r) => r.length));
  const padded = rows.map((r) => [...r, ...Array(Math.max(0, colCount - r.length)).fill('')]);
  let md = '\n| ' + padded[0].join(' | ') + ' |\n';
  md += '| ' + padded[0].map(() => '---').join(' | ') + ' |\n';
  for (let i = 1; i < padded.length; i++) {
    md += '| ' + padded[i].join(' | ') + ' |\n';
  }
  return md + '\n';
}

function htmlToStructuredMarkdown(htmlContent: string): { markdown: string; outline: string[] } {
  const outline: string[] = [];
  let cleaned = htmlContent
    .replace(/<script\b[^<]*(?:(?!<\/script>)<[^<]*)*<\/script>/gi, '')
    .replace(/<style\b[^<]*(?:(?!<\/style>)<[^<]*)*<\/style>/gi, '');

  // Preserve tables as Markdown tables first
  cleaned = cleaned.replace(/<table\b[^>]*>[\s\S]*?<\/table>/gi, (tbl) => htmlTableToMarkdown(tbl));

  // Preserve image placeholders inserted via mammoth convertImage
  cleaned = cleaned.replace(/<img\b[^>]*alt="([^"]*)"[^>]*>/gi, (_m, alt) => `\n${alt}\n`);

  // Preserve headings h1..h6
  cleaned = cleaned.replace(/<h([1-6])\b[^>]*>([\s\S]*?)<\/h\1>/gi, (_m, lvl, inner) => {
    const text = decodeXmlAndHtmlEntities(inner.replace(/<[^>]+>/g, ' ')).replace(/\s+/g, ' ').trim();
    if (!text) return '';
    outline.push(`${'#'.repeat(Number(lvl))} ${text}`);
    return `\n${'#'.repeat(Number(lvl))} ${text}\n`;
  });

  // Preserve blockquotes & list items
  cleaned = cleaned.replace(/<blockquote\b[^>]*>([\s\S]*?)<\/blockquote>/gi, (_m, inner) => {
    const text = decodeXmlAndHtmlEntities(inner.replace(/<[^>]+>/g, ' ')).replace(/\s+/g, ' ').trim();
    return text ? `\n> ${text}\n` : '';
  });
  cleaned = cleaned.replace(/<li\b[^>]*>([\s\S]*?)<\/li>/gi, (_m, inner) => {
    const text = decodeXmlAndHtmlEntities(inner.replace(/<[^>]+>/g, ' ')).replace(/\s+/g, ' ').trim();
    return text ? `- ${text}\n` : '';
  });

  // Preserve paragraphs and line breaks
  cleaned = cleaned.replace(/<\/p>/gi, '\n\n').replace(/<br\s*\/?>/gi, '\n');

  // Strip remaining HTML tags without destroying line structure
  cleaned = decodeXmlAndHtmlEntities(cleaned.replace(/<[^>]+>/g, ' '));

  const normalizedLines = cleaned
    .split('\n')
    .map((line) => line.replace(/[ \t]+/g, ' ').trim())
    .join('\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();

  return { markdown: normalizedLines, outline };
}

function isZipSignature(buffer: Buffer): boolean {
  return buffer.length >= 4 && buffer[0] === 0x50 && buffer[1] === 0x4b;
}

function colRefToIndex(ref: string): number {
  const letters = ref.replace(/[^A-Z]/gi, '').toUpperCase();
  let col = 0;
  for (let i = 0; i < letters.length; i++) {
    col = col * 26 + (letters.charCodeAt(i) - 64);
  }
  return Math.max(0, col - 1);
}

import { computeContentHash } from './hash';
export { computeContentHash };

/**
 * Parses CSV or tabular text into structured Markdown table representation.
 */
export function parseCsvText(
  csvContent: string,
  sheetName = 'Sheet1'
): { markdownTable: string; rowCount: number; colCount: number } {
  const lines = csvContent.split(/\r?\n/).filter((l) => l.trim().length > 0);
  if (lines.length === 0) return { markdownTable: '', rowCount: 0, colCount: 0 };

  const parsedRows = lines.map((line) => {
    const cells: string[] = [];
    let insideQuotes = false;
    let currentCell = '';

    for (let i = 0; i < line.length; i++) {
      const char = line[i];
      if (char === '"') {
        insideQuotes = !insideQuotes;
      } else if (char === ',' && !insideQuotes) {
        cells.push(currentCell.trim());
        currentCell = '';
      } else {
        currentCell += char;
      }
    }
    cells.push(currentCell.trim());
    return cells;
  });

  const header = parsedRows[0];
  const colCount = header.length;
  const rowCount = parsedRows.length - 1;

  let md = `### Table: ${sheetName}\n\n`;
  md += '| ' + header.join(' | ') + ' |\n';
  md += '| ' + header.map(() => '---').join(' | ') + ' |\n';

  for (let r = 1; r < Math.min(parsedRows.length, 60); r++) {
    const row = parsedRows[r];
    while (row.length < colCount) row.push('');
    md += '| ' + row.slice(0, colCount).join(' | ') + ' |\n';
  }

  if (parsedRows.length > 61) {
    md += `\n*... and ${parsedRows.length - 61} additional rows.*\n`;
  }

  return { markdownTable: md, rowCount, colCount };
}

/**
 * Extracts plain text, structural tags, and tables from HTML markup.
 */
export function parseHtmlContent(htmlContent: string): string {
  return htmlToStructuredMarkdown(htmlContent).markdown;
}

/**
 * Extracts structured document text, embedded image assets, and metadata from an uploaded file.
 */
export async function parseUploadedFile(
  file: File | { name: string; type: string; size: number; arrayBuffer: () => Promise<ArrayBuffer> },
  sourceIdPrefix = 'src'
): Promise<ParsedDocumentResult> {
  const filename = file.name;
  const ext = filename.split('.').pop()?.toLowerCase() || '';
  const sizeKb = (file.size / 1024).toFixed(1);
  const fileSize = `${sizeKb} KB`;

  // 1. PLAIN TEXT, MARKDOWN, DATA & CODE FORMATS
  const PLAIN_TEXT_EXTS = new Set([
    'txt', 'md', 'markdown', 'log', 'ini', 'conf', 'cfg', 'env',
    'json', 'jsonl', 'xml', 'yaml', 'yml', 'toml', 'tex', 'latex',
    'sql', 'py', 'js', 'jsx', 'ts', 'tsx', 'java', 'c', 'cpp', 'h',
    'hpp', 'cs', 'go', 'rs', 'rb', 'php', 'sh', 'bat', 'ps1', 'css', 'scss',
  ]);
  if (PLAIN_TEXT_EXTS.has(ext) || file.type.startsWith('text/')) {
    const buffer = await file.arrayBuffer();
    let text = new TextDecoder('utf-8', { fatal: false }).decode(buffer);
    if (ext === 'json') {
      try {
        text = JSON.stringify(JSON.parse(text), null, 2);
      } catch {
        // Keep raw JSON text
      }
    }
    const snippet = text.slice(0, 300).replace(/\s+/g, ' ').trim();
    const hash = computeContentHash(text);

    return {
      title: filename,
      type: ext === 'md' || ext === 'markdown' ? 'md' : 'txt',
      extractedText: text,
      snippet: snippet || `${ext.toUpperCase() || 'Text'} document (${fileSize})`,
      mimeType: file.type || (ext === 'json' ? 'application/json' : 'text/plain'),
      fileSize,
      contentHash: hash,
    };
  }

  // 2. HTML
  if (ext === 'html' || ext === 'htm') {
    const buffer = await file.arrayBuffer();
    const rawHtml = new TextDecoder('utf-8').decode(buffer);
    const { markdown, outline } = htmlToStructuredMarkdown(rawHtml);
    const hash = computeContentHash(markdown || rawHtml);

    return {
      title: filename,
      type: 'txt',
      extractedText: markdown,
      snippet: markdown.slice(0, 280) || `HTML page content (${fileSize})`,
      outline,
      mimeType: 'text/html',
      fileSize,
      contentHash: hash,
    };
  }

  // 3. SPREADSHEETS (XLSX, XLSM, XLS, ODS, CSV, TSV)
  if (ext === 'xlsx' || ext === 'xlsm' || ext === 'xls' || ext === 'ods' || ext === 'csv' || ext === 'tsv') {
    const arrayBuf = await file.arrayBuffer();
    const nodeBuf = Buffer.from(arrayBuf);
    const wb = await parseSpreadsheetBuffer(nodeBuf, filename);
    const hash = computeContentHash(nodeBuf.subarray(0, 1024 * 512).toString('base64') + wb.extractedText);
    const firstSheet = wb.sheets[0];

    return {
      title: filename,
      type: 'xlsx',
      extractedText: wb.extractedText,
      snippet: `Spreadsheet (${wb.sheetNames.length} sheet${wb.sheetNames.length === 1 ? '' : 's'}: ${wb.sheetNames.join(', ')}; ${firstSheet?.totalRows || 0} rows in "${firstSheet?.name || 'Sheet1'}") (${fileSize})`,
      sheetNames: wb.sheetNames,
      outline: wb.sheets.map((s) => `${s.name} (${s.totalRows}×${s.totalCols})`),
      mimeType:
        file.type ||
        (ext === 'csv'
          ? 'text/csv'
          : ext === 'tsv'
          ? 'text/tab-separated-values'
          : ext === 'ods'
          ? 'application/vnd.oasis.opendocument.spreadsheet'
          : 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'),
      fileSize,
      contentHash: hash,
    };
  }

  // 4. PRESENTATIONS (PPTX, PPTM, PPSX, ODP, PPT)
  if (ext === 'pptx' || ext === 'pptm' || ext === 'ppsx' || ext === 'odp' || ext === 'ppt') {
    const arrayBuf = await file.arrayBuffer();
    const nodeBuf = Buffer.from(arrayBuf);
    const pres = await parsePresentationBuffer(nodeBuf, filename);
    const embeddedImages: DocumentImageAsset[] = [];

    for (const sl of pres.slides) {
      for (let mIdx = 0; mIdx < sl.media.length && embeddedImages.length < 25; mIdx++) {
        const m = sl.media[mIdx];
        const opt = await optimizeImageBufferForVision(m.buffer, m.mimeType, {
          maxDimension: 1280,
          maxBytes: 700 * 1024,
        });
        const imgId = `${sourceIdPrefix}-slide${sl.slideNumber}-img-${mIdx + 1}`;
        embeddedImages.push({
          id: imgId,
          sourceId: sourceIdPrefix,
          slide: sl.slideNumber,
          page: sl.slideNumber,
          position: embeddedImages.length + 1,
          dimensions: opt.width && opt.height ? { width: opt.width, height: opt.height } : undefined,
          mimeType: opt.mimeType,
          url: `data:${opt.mimeType};base64,${opt.buffer.toString('base64')}`,
          caption: `${filename} — Slide ${sl.slideNumber} (${m.filename})`,
        });
      }
    }

    const hash = computeContentHash(nodeBuf.subarray(0, 1024 * 512).toString('base64') + pres.extractedText);

    return {
      title: filename,
      type: 'pptx',
      extractedText: pres.extractedText,
      snippet: `Presentation: ${pres.slides.length} slide(s)${embeddedImages.length > 0 ? `, ${embeddedImages.length} embedded image(s)` : ''}${pres.visualSlides.length > 0 ? `, visual slides: [${pres.visualSlides.slice(0, 6).join(', ')}]` : ''} (${fileSize})`,
      slideCount: pres.slides.length,
      visualPages: pres.visualSlides,
      outline: pres.slides.slice(0, 30).map((s) => `Slide ${s.slideNumber}: ${s.title}`),
      mimeType:
        file.type ||
        (ext === 'odp'
          ? 'application/vnd.oasis.opendocument.presentation'
          : ext === 'ppt'
          ? 'application/vnd.ms-powerpoint'
          : 'application/vnd.openxmlformats-officedocument.presentationml.presentation'),
      fileSize,
      contentHash: hash,
      embeddedImages,
    };
  }

  // 5. ADDITIONAL DOCUMENT FORMATS (ODT, RTF, IPYNB, EPUB, EML)
  if (ext === 'odt' || ext === 'rtf' || ext === 'ipynb' || ext === 'epub' || ext === 'eml') {
    const arrayBuf = await file.arrayBuffer();
    const nodeBuf = Buffer.from(arrayBuf);
    const parsedExtra = await parseAdditionalDocumentFormat(nodeBuf, filename);
    if (parsedExtra) {
      const hash = computeContentHash(parsedExtra.text);
      return {
        title: filename,
        type: ext === 'odt' || ext === 'rtf' ? 'docx' : 'txt',
        extractedText: parsedExtra.text,
        snippet: parsedExtra.text.replace(/^#+\s*/gm, '').replace(/\s+/g, ' ').trim().slice(0, 280) || `${parsedExtra.summaryLabel} (${fileSize})`,
        outline: parsedExtra.outline.slice(0, 30),
        mimeType: file.type || parsedExtra.mimeType,
        fileSize,
        contentHash: hash,
      };
    }
  }

  // 6. PDF DOCUMENTS
  if (ext === 'pdf') {
    const arrayBuf = await file.arrayBuffer();
    const nodeBuf = Buffer.from(arrayBuf);
    const pdfAnalysis = await extractPdfDocument(nodeBuf, filename);

    if (pdfAnalysis.success && pdfAnalysis.totalPages > 0) {
      const hash = computeContentHash(pdfAnalysis.fullText);
      const visualCount = pdfAnalysis.visualPages?.length || 0;
      const metaTitleNote =
        pdfAnalysis.title && pdfAnalysis.title.toLowerCase() !== filename.toLowerCase()
          ? ` (Metadata Title: "${pdfAnalysis.title}")`
          : '';
      const snippet = `PDF document: ${pdfAnalysis.totalPages} pages, ${
        pdfAnalysis.hasNativeText ? 'native text extracted' : 'scanned/visual document'
      }${visualCount > 0 ? `, ${visualCount} visual/diagram page(s)` : ''}${metaTitleNote} (${fileSize})`;

      return {
        title: filename,
        type: 'pdf',
        extractedText: pdfAnalysis.fullText,
        snippet,
        pageCount: pdfAnalysis.totalPages,
        visualPages: pdfAnalysis.visualPages,
        mimeType: 'application/pdf',
        fileSize,
        contentHash: hash,
        embeddedImages: [],
      };
    }

    // Fallback: raw stream text extraction if parser had an issue
    const raw = new TextDecoder('utf-8', { fatal: false }).decode(arrayBuf);
    const textMatches = raw.match(/\(([^)]+)\)\s*Tj/g) || [];
    const extractedWords = textMatches
      .map((m) => m.replace(/^[(\s]+|[)\s*Tj]+$/g, ''))
      .filter((w) => w.length > 1)
      .join(' ');

    const fallbackText = extractedWords
      ? `--- Page 1 ---\n# ${filename}\n${extractedWords}\n`
      : `--- Page 1 ---\n# ${filename}\n[Scanned or binary PDF document]\n`;
    const hash = computeContentHash(fallbackText);

    return {
      title: filename,
      type: 'pdf',
      extractedText: fallbackText,
      snippet: `PDF document: 1 page (${fileSize})`,
      pageCount: 1,
      mimeType: 'application/pdf',
      fileSize,
      contentHash: hash,
      embeddedImages: [],
    };
  }

  // 7. WORD DOCUMENTS (DOCX, DOC) — Real mammoth + OOXML parsing with embedded image extraction
  if (ext === 'docx' || ext === 'doc') {
    const arrayBuf = await file.arrayBuffer();
    const nodeBuf = Buffer.from(arrayBuf);
    const embeddedImages: DocumentImageAsset[] = [];
    let docxText = '';
    let outline: string[] = [];

    if (ext === 'docx' && isZipSignature(nodeBuf)) {
      try {
        const mammoth = (await import('mammoth')).default;
        let imageIndex = 0;

        const result = await mammoth.convertToHtml(
          { buffer: nodeBuf },
          {
            styleMap: [
              "p[style-name='Title'] => h1:fresh",
              "p[style-name='Subtitle'] => h2:fresh",
              "p[style-name='Heading 1'] => h1:fresh",
              "p[style-name='Heading 2'] => h2:fresh",
              "p[style-name='Heading 3'] => h3:fresh",
              "p[style-name='Heading 4'] => h4:fresh",
              "p[style-name='Heading 5'] => h5:fresh",
              "p[style-name='Heading 6'] => h6:fresh",
              "p[style-name='Quote'] => blockquote:fresh",
              "p[style-name='Intense Quote'] => blockquote:fresh",
              'u => u',
              'strike => s',
              'b => strong',
              'i => em',
            ],
            includeDefaultStyleMap: true,
            convertImage: mammoth.images.imgElement(async (image) => {
              const rawImgBuf = await image.readAsBuffer();
              const mime = (image.contentType || 'image/png').toLowerCase();
              // Only extract raster web-compatible formats
              if (/^image\/(png|jpe?g|webp|gif)$/i.test(mime) && rawImgBuf.length > 0 && embeddedImages.length < 20) {
                imageIndex++;
                const imgId = `${sourceIdPrefix}-img-${imageIndex}`;
                const opt = await optimizeImageBufferForVision(rawImgBuf, mime, { maxDimension: 1280, maxBytes: 700 * 1024 });
                embeddedImages.push({
                  id: imgId,
                  sourceId: sourceIdPrefix,
                  position: imageIndex,
                  dimensions: opt.width && opt.height ? { width: opt.width, height: opt.height } : undefined,
                  mimeType: opt.mimeType,
                  url: `data:${opt.mimeType};base64,${opt.buffer.toString('base64')}`,
                  caption: `${filename} — Embedded Image ${imageIndex}`,
                });
                return { src: imgId, alt: `[Image: ${imgId}]` };
              }
              return { src: '', alt: '' };
            }),
          }
        );

        const structured = htmlToStructuredMarkdown(result.value || '');
        docxText = structured.markdown;
        outline = structured.outline;
      } catch (docxErr) {
        console.warn(`[DOCIUM Parser] Mammoth DOCX extraction fallback for ${filename}:`, docxErr);
      }
    }

    if (!docxText.trim()) {
      // Honest legacy binary (.doc) or corrupted file ASCII/UTF-16 run extraction
      const rawUtf8 = new TextDecoder('utf-8', { fatal: false }).decode(nodeBuf);
      const cleanSegments = rawUtf8.replace(/[^\x20-\x7E\n\r\t]/g, ' ').replace(/\s+/g, ' ').trim();
      docxText = cleanSegments
        ? `# ${filename}\n\n${cleanSegments.slice(0, 8000)}`
        : `# ${filename}\n\n[Binary Word document "${filename}" (${fileSize}) — save as .docx for full structured extraction]`;
    }

    const snippet = docxText.replace(/^#+\s*/gm, '').replace(/\s+/g, ' ').trim().slice(0, 280) ||
      `Word document "${filename}" (${fileSize})`;
    const hash = computeContentHash(docxText + `:${embeddedImages.length}`);

    return {
      title: filename,
      type: 'docx',
      extractedText: docxText,
      snippet,
      outline: outline.slice(0, 30),
      mimeType: file.type || 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
      fileSize,
      contentHash: hash,
      embeddedImages,
    };
  }

  // 8. STANDALONE IMAGES (PNG, JPG, JPEG, WEBP, SVG)
  if (
    ext === 'png' ||
    ext === 'jpg' ||
    ext === 'jpeg' ||
    ext === 'webp' ||
    ext === 'svg' ||
    file.type.startsWith('image/')
  ) {
    const arrayBuf = await file.arrayBuffer();
    const rawBuf = Buffer.from(arrayBuf);
    const cleanExt = ext.toLowerCase();
    const sniffedMime = detectImageMimeFromBuffer(rawBuf);
    const declaredMime =
      sniffedMime ||
      (file.type && file.type !== 'application/octet-stream'
        ? file.type
        : cleanExt === 'png'
        ? 'image/png'
        : cleanExt === 'webp'
        ? 'image/webp'
        : cleanExt === 'svg'
        ? 'image/svg+xml'
        : 'image/jpeg');

    const opt = await optimizeImageBufferForVision(rawBuf, declaredMime, { maxDimension: 1568, maxBytes: 900 * 1024 });
    const mime = opt.mimeType || declaredMime;
    const base64 = opt.buffer.toString('base64');
    const dataUrl = `data:${mime};base64,${base64}`;

    // Honest unanalyzed metadata placeholder until real VLM captioning runs in upload route / inspect_source_image
    const dimLabel = opt.width && opt.height ? `${opt.width}x${opt.height}, ` : '';
    const imageDescription = `Image asset "${filename}" (${dimLabel}${fileSize}, ${mime}). Ready for visual inspection.`;
    const hash = computeContentHash(rawBuf.toString('base64'));

    const standaloneAsset: DocumentImageAsset = {
      id: `${sourceIdPrefix}-img-standalone`,
      sourceId: sourceIdPrefix,
      position: 1,
      dimensions: opt.width && opt.height ? { width: opt.width, height: opt.height } : undefined,
      mimeType: mime,
      url: dataUrl,
      caption: filename,
    };

    return {
      title: filename,
      type: 'image',
      extractedText: `[Image: ${filename}]\n${imageDescription}`,
      snippet: imageDescription,
      mimeType: mime,
      fileSize,
      contentHash: hash,
      embeddedImages: [standaloneAsset],
      imageDescription,
    };
  }

  // 9. DEFAULT FALLBACK
  const buffer = await file.arrayBuffer();
  const rawText = new TextDecoder('utf-8', { fatal: false }).decode(buffer);
  const printableText = rawText.replace(/[^\x20-\x7E\n\r\t]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 4000);
  const hash = computeContentHash(printableText);

  return {
    title: filename,
    type: 'txt',
    extractedText: printableText || `Reference documentation for ${filename}.`,
    snippet: `Attachment: ${filename} (${fileSize})`,
    mimeType: file.type || 'application/octet-stream',
    fileSize,
    contentHash: hash,
  };
}
