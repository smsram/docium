import type { PresentationItem, SlideElement, SlidePage } from '@/lib/types';
import { getThemeDefinition, shouldShowSlideNumber, formatSlideNumberLabel } from './slideCatalog';
import { formatMathExpression } from '@/lib/editor/mathUtils';

function parseHexOrRgba(color: string | undefined, fallback = '#171C19'): string {
  if (!color || typeof color !== 'string') return fallback;
  return color.trim() || fallback;
}

function parseLinearGradientStops(gradient: string): string[] {
  const matches = gradient.match(/#[0-9a-fA-F]{3,8}|rgba?\([^)]+\)/g);
  return matches && matches.length >= 2 ? matches : [];
}

function dataUrlToBuffer(dataUrl: string): Buffer | null {
  const m = dataUrl.match(/^data:image\/[^;]+;base64,([\s\S]+)$/i);
  if (!m) return null;
  try {
    return Buffer.from(m[1], 'base64');
  } catch {
    return null;
  }
}

/**
 * Renders any SlidePage in an active PresentationItem into a crisp JPEG data URI
 * via @napi-rs/canvas so multimodal Vision models can inspect layout, contrast,
 * embedded images, and aesthetics just like a human viewer.
 */
export async function renderActiveSlideToJpeg(
  doc: PresentationItem,
  slideIdx: number
): Promise<{
  ok: true;
  dataUrl: string;
  width: number;
  height: number;
  byteLength: number;
} | { ok: false; error: string }> {
  const slide: SlidePage | undefined = doc.slides[slideIdx];
  if (!slide) {
    return { ok: false, error: `Slide ${slideIdx + 1} not found.` };
  }

  try {
    const { createCanvas, loadImage } = await import('@napi-rs/canvas');
    const width = doc.aspectRatio === '4:3' ? 800 : 960;
    const height = doc.aspectRatio === '4:3' ? 600 : doc.aspectRatio === '16:10' ? 600 : 540;
    const canvas = createCanvas(width, height);
    const ctx = canvas.getContext('2d');
    const theme = getThemeDefinition(slide.theme || doc.theme);

    // 1. Background fill / gradient
    const bgStr = slide.bgGradient || theme.bgGradient;
    if (bgStr && bgStr.includes('gradient')) {
      const stops = parseLinearGradientStops(bgStr);
      if (stops.length >= 2) {
        const grad = ctx.createLinearGradient(0, 0, width, height);
        stops.forEach((clr, idx) => {
          grad.addColorStop(idx / Math.max(1, stops.length - 1), clr);
        });
        ctx.fillStyle = grad;
      } else {
        ctx.fillStyle = parseHexOrRgba(slide.bgColor || theme.bgColor, '#FFFFFF');
      }
    } else {
      ctx.fillStyle = parseHexOrRgba(slide.bgColor || theme.bgColor, '#FFFFFF');
    }
    ctx.fillRect(0, 0, width, height);

    // 2. Background image + optional overlay scrim
    if (slide.bgImage && slide.bgImage.startsWith('data:image/')) {
      const imgBuf = dataUrlToBuffer(slide.bgImage);
      if (imgBuf) {
        try {
          const img = await loadImage(imgBuf);
          ctx.save();
          ctx.globalAlpha = slide.bgImageOpacity ?? 1;
          if (slide.bgImageFit === 'contain') {
            const scale = Math.min(width / img.width, height / img.height);
            const dw = img.width * scale;
            const dh = img.height * scale;
            ctx.drawImage(img, (width - dw) / 2, (height - dh) / 2, dw, dh);
          } else {
            const scale = Math.max(width / img.width, height / img.height);
            const dw = img.width * scale;
            const dh = img.height * scale;
            ctx.drawImage(img, (width - dw) / 2, (height - dh) / 2, dw, dh);
          }
          ctx.restore();
        } catch {
          // ignore unreadable bg image bytes
        }
      }
      if (slide.bgOverlayColor) {
        ctx.fillStyle = slide.bgOverlayColor;
        ctx.fillRect(0, 0, width, height);
      }
    }

    // 3. Elements sorted by zIndex
    const sortedEls = [...slide.elements]
      .filter((e) => !e.hidden)
      .sort((a, b) => (a.zIndex ?? 1) - (b.zIndex ?? 1));

    for (const el of sortedEls) {
      await drawSlideElement(ctx, el, width, height, theme);
    }

    // 4. Optional Footer & Slide Number (when enabled)
    if (slide.footerText) {
      ctx.fillStyle = doc.slideNumberConfig?.color || theme.mutedColor;
      ctx.font = '11px sans-serif';
      ctx.fillText(slide.footerText, 16, height - 14);
    }
    if (shouldShowSlideNumber(doc, slide, slideIdx)) {
      const label = formatSlideNumberLabel(doc, slideIdx);
      const pos = doc.slideNumberConfig?.position || 'bottom-right';
      ctx.fillStyle = doc.slideNumberConfig?.color || theme.mutedColor;
      ctx.font = `${doc.slideNumberConfig?.fontSize || 12}px monospace`;
      const tw = ctx.measureText(label).width;
      const nx = pos.includes('left') ? 16 : pos.includes('center') ? (width - tw) / 2 : width - tw - 16;
      const ny = pos.startsWith('top') ? 22 : height - 14;
      ctx.fillText(label, nx, ny);
    }

    const outBuf = canvas.toBuffer('image/jpeg', 86);
    const dataUrl = `data:image/jpeg;base64,${outBuf.toString('base64')}`;
    return {
      ok: true,
      dataUrl,
      width,
      height,
      byteLength: outBuf.length,
    };
  } catch (err: unknown) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : 'Failed to render slide to image.',
    };
  }
}

async function drawSlideElement(
  ctx: any,
  el: SlideElement,
  canvasW: number,
  canvasH: number,
  theme: ReturnType<typeof getThemeDefinition>
) {
  const { loadImage } = await import('@napi-rs/canvas');
  const x = (el.x / 100) * canvasW;
  const y = (el.y / 100) * canvasH;
  const w = Math.max(4, (el.width / 100) * canvasW);
  const h = Math.max(4, (el.height / 100) * canvasH);

  ctx.save();
  ctx.globalAlpha = el.opacity ?? 1;

  if (el.rotation) {
    ctx.translate(x + w / 2, y + h / 2);
    ctx.rotate((el.rotation * Math.PI) / 180);
    ctx.translate(-(x + w / 2), -(y + h / 2));
  }

  // Image
  if (el.type === 'image') {
    if (el.content?.startsWith('data:image/')) {
      const buf = dataUrlToBuffer(el.content);
      if (buf) {
        try {
          const img = await loadImage(buf);
          if (el.imageFit === 'cover') {
            const scale = Math.max(w / img.width, h / img.height);
            const dw = img.width * scale;
            const dh = img.height * scale;
            ctx.beginPath();
            ctx.rect(x, y, w, h);
            ctx.clip();
            ctx.drawImage(img, x + (w - dw) / 2, y + (h - dh) / 2, dw, dh);
          } else {
            const scale = Math.min(w / img.width, h / img.height);
            const dw = img.width * scale;
            const dh = img.height * scale;
            ctx.drawImage(img, x + (w - dw) / 2, y + (h - dh) / 2, dw, dh);
          }
          ctx.restore();
          return;
        } catch {
          // fall through to placeholder box
        }
      }
    }
    ctx.fillStyle = '#E2E8F0';
    ctx.fillRect(x, y, w, h);
    ctx.fillStyle = '#475569';
    ctx.font = '12px sans-serif';
    ctx.fillText(el.imageAlt || '[Image]', x + 8, y + h / 2);
    ctx.restore();
    return;
  }

  // Shape
  if (el.type === 'shape') {
    const fill = el.bgColor || theme.accentColor;
    ctx.fillStyle = fill;
    ctx.strokeStyle = el.borderColor || 'transparent';
    ctx.lineWidth = el.borderWidth || 0;

    if (el.shapeKind === 'ellipse') {
      ctx.beginPath();
      ctx.ellipse(x + w / 2, y + h / 2, w / 2, h / 2, 0, 0, Math.PI * 2);
      ctx.fill();
      if (el.borderWidth) ctx.stroke();
    } else if (el.shapeKind === 'line' || el.shapeKind === 'line_arrow' || el.shapeKind === 'connector') {
      ctx.strokeStyle = el.borderColor || fill;
      ctx.lineWidth = Math.max(2, el.borderWidth || 3);
      ctx.beginPath();
      ctx.moveTo(x, y + h / 2);
      ctx.lineTo(x + w, y + h / 2);
      ctx.stroke();
    } else {
      const r = el.shapeKind === 'rounded_rect' || el.shapeKind === 'badge' ? Math.min(16, w / 4, h / 4) : 0;
      ctx.beginPath();
      if (ctx.roundRect && r > 0) {
        ctx.roundRect(x, y, w, h, r);
      } else {
        ctx.rect(x, y, w, h);
      }
      ctx.fill();
      if (el.borderWidth) ctx.stroke();
    }

    if (el.content) {
      drawWrappedText(ctx, el.content, x + 8, y + 8, w - 16, h - 16, {
        fontSize: el.fontSize || 15,
        bold: el.bold,
        color: el.color || '#FFFFFF',
        align: el.textAlign || 'center',
      });
    }
    ctx.restore();
    return;
  }

  // Box / Card background if set
  if (el.bgColor) {
    ctx.fillStyle = el.bgColor;
    const r = el.borderRadius || 0;
    ctx.beginPath();
    if (ctx.roundRect && r > 0) ctx.roundRect(x, y, w, h, r);
    else ctx.rect(x, y, w, h);
    ctx.fill();
  }
  if (el.borderColor && el.borderWidth) {
    ctx.strokeStyle = el.borderColor;
    ctx.lineWidth = el.borderWidth;
    ctx.strokeRect(x, y, w, h);
  }

  // Table preview
  if (el.type === 'table' && el.tableData?.rows?.length) {
    const rows = el.tableData.rows.slice(0, 8);
    const cols = Math.max(1, rows[0].length);
    const rh = h / rows.length;
    const cw = w / cols;
    rows.forEach((row, rIdx) => {
      row.forEach((cell, cIdx) => {
        const isHdr = el.tableData?.headerRow !== false && rIdx === 0;
        ctx.fillStyle = isHdr ? el.tableData?.accentColor || theme.accentColor : rIdx % 2 === 1 ? '#F8FAFC' : '#FFFFFF';
        ctx.fillRect(x + cIdx * cw, y + rIdx * rh, cw, rh);
        ctx.strokeStyle = '#CBD5E1';
        ctx.lineWidth = 1;
        ctx.strokeRect(x + cIdx * cw, y + rIdx * rh, cw, rh);
        ctx.fillStyle = isHdr ? '#FFFFFF' : '#171C19';
        ctx.font = `${isHdr ? 'bold ' : ''}11px sans-serif`;
        ctx.fillText(String(cell).slice(0, 18), x + cIdx * cw + 6, y + rIdx * rh + rh / 2 + 4);
      });
    });
    ctx.restore();
    return;
  }

  // Chart preview
  if (el.type === 'chart' && el.chartData) {
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(x, y, w, h);
    ctx.strokeStyle = '#E2E8F0';
    ctx.strokeRect(x, y, w, h);
    ctx.fillStyle = '#171C19';
    ctx.font = 'bold 13px sans-serif';
    ctx.fillText(el.chartData.title || 'Chart', x + 12, y + 20);
    const vals = el.chartData.series?.[0]?.values || [];
    const maxV = Math.max(1, ...vals);
    const bw = Math.max(10, (w - 40) / Math.max(1, vals.length) - 8);
    vals.forEach((v, i) => {
      const bh = Math.max(4, (Math.max(0, v) / maxV) * (h - 55));
      ctx.fillStyle = theme.accentColor;
      ctx.fillRect(x + 20 + i * (bw + 8), y + h - 22 - bh, bw, bh);
    });
    ctx.restore();
    return;
  }

  // Text / Title / Subtitle / Equation / Code / Link
  const txt = el.type === 'equation' ? formatMathExpression(el.content) : el.content || '';
  if (txt) {
    const defaultClr = el.type === 'title' ? theme.titleColor : el.type === 'subtitle' ? theme.mutedColor : theme.bodyColor;
    drawWrappedText(ctx, txt, x + 10, y + 8, w - 20, h - 16, {
      fontSize: el.fontSize || (el.type === 'title' ? 30 : 16),
      bold: el.bold ?? el.type === 'title',
      color: el.color || defaultClr,
      align: el.textAlign || 'left',
    });
  }

  ctx.restore();
}

function drawWrappedText(
  ctx: any,
  text: string,
  x: number,
  y: number,
  maxW: number,
  maxH: number,
  opts: { fontSize: number; bold?: boolean; color: string; align?: string }
) {
  const fSize = Math.max(10, Math.min(64, opts.fontSize));
  const lineH = Math.round(fSize * 1.32);
  ctx.fillStyle = opts.color;
  ctx.font = `${opts.bold ? 'bold ' : ''}${fSize}px sans-serif`;

  const lines: string[] = [];
  for (const rawLine of text.split(/\r?\n/)) {
    const words = rawLine.split(/\s+/);
    let cur = '';
    for (const w of words) {
      const test = cur ? `${cur} ${w}` : w;
      if (ctx.measureText(test).width > maxW && cur) {
        lines.push(cur);
        cur = w;
      } else {
        cur = test;
      }
    }
    lines.push(cur);
  }

  let cy = y + fSize;
  for (const line of lines) {
    if (cy > y + maxH) break;
    const tw = ctx.measureText(line).width;
    let tx = x;
    if (opts.align === 'center') tx = x + Math.max(0, (maxW - tw) / 2);
    else if (opts.align === 'right') tx = x + Math.max(0, maxW - tw);
    ctx.fillText(line, tx, cy);
    cy += lineH;
  }
}

