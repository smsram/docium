/**
 * Canvas-based text width measurement for spreadsheet AutoFit.
 * Measures real rendered width instead of a per-character estimate so
 * fitted columns never clip/ellipsis their content unexpectedly.
 */

const PT_TO_PX = 96 / 72;

let ctx: CanvasRenderingContext2D | null | undefined;
const widthCache = new Map<string, number>();
const MAX_CACHE = 8000;

export interface MeasureTextOptions {
  fontFamily?: string;
  /** Font size in points (matches CellData.fontSize). */
  fontSize?: number;
  bold?: boolean;
  italic?: boolean;
}

function getContext(): CanvasRenderingContext2D | null {
  if (ctx !== undefined) return ctx;
  if (typeof document === 'undefined') return null;
  try {
    ctx = document.createElement('canvas').getContext('2d');
  } catch {
    ctx = null;
  }
  return ctx;
}

function getFontContext(opts?: MeasureTextOptions): { context: CanvasRenderingContext2D; font: string } | null {
  const context = getContext();
  if (!context) return null;
  const px = Math.max(1, opts?.fontSize || 10.5) * PT_TO_PX;
  const font = `${opts?.italic ? 'italic ' : ''}${opts?.bold ? '700 ' : '400 '}${px}px ${opts?.fontFamily || 'sans-serif'}`;
  context.font = font;
  return { context, font };
}

/** Widest rendered width (px) across the lines of `text`. Returns 0 for empty text. */
export function measureTextWidth(text: string, opts?: MeasureTextOptions): number {
  if (!text) return 0;

  const fontCtx = getFontContext(opts);
  if (!fontCtx) {
    // No canvas available (SSR) — fall back to a conservative estimate.
    return text.length * 7.8;
  }

  let max = 0;
  const lines = text.split(/\r?\n/);
  const uncached: string[] = [];
  for (const line of lines) {
    const key = `${fontCtx.font}\u0000${line}`;
    const cached = widthCache.get(key);
    if (cached !== undefined) {
      max = Math.max(max, cached);
    } else {
      uncached.push(line);
    }
  }

  for (const line of uncached) {
    const w = fontCtx.context.measureText(line || ' ').width;
    if (widthCache.size >= MAX_CACHE) widthCache.clear();
    widthCache.set(`${fontCtx.font}\u0000${line}`, w);
    max = Math.max(max, w);
  }

  return max;
}

/**
 * Number of visual lines `text` occupies when wrapped at `maxWidthPx`,
 * honoring explicit line breaks and greedy word wrapping (long words that
 * cannot fit on one line are split across lines, matching CSS break-words).
 */
export function countWrappedLines(text: string, maxWidthPx: number, opts?: MeasureTextOptions): number {
  if (!text) return 1;
  const paragraphs = text.split(/\r?\n/);
  const fontCtx = getFontContext(opts);
  if (!fontCtx || maxWidthPx <= 0) {
    const perLine = Math.max(4, Math.floor(maxWidthPx / 7.2));
    return paragraphs.reduce((n, line) => n + Math.max(1, Math.ceil(line.length / perLine)), 0);
  }

  const spaceW = fontCtx.context.measureText(' ').width;
  let total = 0;
  for (const para of paragraphs) {
    const words = para.split(' ');
    let lineCount = 1;
    let lineW = 0;
    for (const word of words) {
      const w = word.length > 0 ? fontCtx.context.measureText(word).width : 0;
      if (lineW > 0 && lineW + spaceW + w > maxWidthPx) {
        // Word starts a new line.
        lineCount += 1;
        lineW = w;
      } else if (lineW === 0 && w > maxWidthPx) {
        // Oversized word alone on a line, split across multiple lines.
        const extraLines = Math.ceil(w / maxWidthPx) - 1;
        lineCount += extraLines;
        lineW = w % maxWidthPx || maxWidthPx;
      } else {
        lineW = lineW === 0 ? w : lineW + spaceW + w;
      }
    }
    total += lineCount;
  }
  return total;
}
