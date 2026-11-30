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
      if (slide.bgOverlayGradient) {
        const stops = parseLinearGradientStops(slide.bgOverlayGradient);
        if (stops.length >= 2) {
          const isVertical = /180deg|to bottom/i.test(slide.bgOverlayGradient);
          const g = isVertical ? ctx.createLinearGradient(0, 0, 0, height) : ctx.createLinearGradient(0, 0, width, 0);
          stops.forEach((clr, idx) => g.addColorStop(idx / Math.max(1, stops.length - 1), clr));
          ctx.fillStyle = g;
          ctx.fillRect(0, 0, width, height);
        }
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

/**
 * Samples a data-URI image on a tiny 32x18 canvas to estimate average pixel luminance (0 = black, 1 = white)
 * across the whole image, left half (hero text zone), and bottom half (caption/closing zone).
 * Used by compose_slide to calibrate gradient scrim opacity automatically for guaranteed readability.
 */
export async function estimateImageLuminance(dataUrl: string): Promise<{
  avg: number;
  left: number;
  bottom: number;
} | null> {
  const buf = dataUrlToBuffer(dataUrl);
  if (!buf) return null;
  try {
    const { createCanvas, loadImage } = await import('@napi-rs/canvas');
    const img = await loadImage(buf);
    const w = 32;
    const h = 18;
    const canvas = createCanvas(w, h);
    const ctx = canvas.getContext('2d');
    ctx.drawImage(img, 0, 0, w, h);
    const pixels = ctx.getImageData(0, 0, w, h).data;
    let totalSum = 0;
    let leftSum = 0;
    let leftCount = 0;
    let bottomSum = 0;
    let bottomCount = 0;
    for (let py = 0; py < h; py++) {
      for (let px = 0; px < w; px++) {
        const idx = (py * w + px) * 4;
        const lum = (0.2126 * pixels[idx] + 0.7152 * pixels[idx + 1] + 0.0722 * pixels[idx + 2]) / 255;
        totalSum += lum;
        if (px < w * 0.58) {
          leftSum += lum;
          leftCount++;
        }
        if (py >= h * 0.45) {
          bottomSum += lum;
          bottomCount++;
        }
      }
    }
    const n = w * h;
    return {
      avg: Math.round((totalSum / n) * 100) / 100,
      left: Math.round((leftSum / Math.max(1, leftCount)) * 100) / 100,
      bottom: Math.round((bottomSum / Math.max(1, bottomCount)) * 100) / 100,
    };
  } catch {
    return null;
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
    } else if (el.shapeKind === 'donut_ring' || el.shapeKind === 'dashed_ring' || el.shapeKind === 'arc_segment') {
      const r = Math.min(w, h) * 0.44;
      ctx.strokeStyle = el.borderColor || fill;
      ctx.lineWidth = Math.max(3, el.borderWidth || 4);
      if (el.shapeKind === 'dashed_ring' && ctx.setLineDash) {
        ctx.setLineDash([12, 8]);
      }
      ctx.beginPath();
      if (el.shapeKind === 'arc_segment') {
        ctx.arc(x + w / 2, y + h / 2, r, -Math.PI / 2, 0);
      } else {
        ctx.arc(x + w / 2, y + h / 2, r, 0, Math.PI * 2);
      }
      ctx.stroke();
      if (ctx.setLineDash) ctx.setLineDash([]);
    } else if (el.shapeKind === 'diagonal_band') {
      ctx.beginPath();
      ctx.moveTo(x + w * 0.14, y);
      ctx.lineTo(x + w, y);
      ctx.lineTo(x + w * 0.86, y + h);
      ctx.lineTo(x, y + h);
      ctx.closePath();
      ctx.fill();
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

  // Video / Audio Media placeholder card for Vision inspection
  if (el.type === 'video' || el.type === 'audio') {
    const isAudio = el.type === 'audio' || el.mediaData?.kind === 'audio';
    const r = el.borderRadius ?? 14;
    ctx.fillStyle = isAudio ? parseHexOrRgba(el.bgColor || theme.surfaceBg, theme.cardBg) : '#0F172A';
    ctx.beginPath();
    if (ctx.roundRect && r > 0) ctx.roundRect(x, y, w, h, r);
    else ctx.rect(x, y, w, h);
    ctx.fill();
    ctx.strokeStyle = theme.accentColor;
    ctx.lineWidth = 1.5;
    ctx.stroke();
    ctx.fillStyle = isAudio ? theme.titleColor : '#FFFFFF';
    ctx.font = 'bold 14px sans-serif';
    ctx.fillText(
      `${isAudio ? '[AUDIO]' : '[VIDEO]'} ${el.mediaData?.title || el.content || 'Media'}`.slice(0, 42),
      x + 14,
      y + h / 2 + 5
    );
    ctx.restore();
    return;
  }

  // Unified Card visual
  if (el.type === 'card') {
    const card = el.cardData || {};
    const accent = card.accentColor || theme.accentColor;
    const r = el.borderRadius ?? 14;
    ctx.fillStyle = parseHexOrRgba(el.bgColor || theme.surfaceBg, theme.cardBg);
    ctx.beginPath();
    if (ctx.roundRect && r > 0) ctx.roundRect(x, y, w, h, r);
    else ctx.rect(x, y, w, h);
    ctx.fill();
    ctx.strokeStyle = parseHexOrRgba(el.borderColor || theme.surfaceBorder, 'rgba(148,163,184,0.22)');
    ctx.lineWidth = el.borderWidth ?? 1;
    ctx.stroke();

    const accentPos = card.accentPosition ?? (card.variant === 'kpi' ? 'top' : card.variant === 'quote' ? 'left' : 'none');
    if (accentPos === 'top') {
      ctx.fillStyle = accent;
      ctx.fillRect(x + 2, y + 1, Math.max(0, w - 4), 3);
    } else if (accentPos === 'left') {
      ctx.fillStyle = accent;
      ctx.fillRect(x + 1, y + 2, 4, Math.max(0, h - 4));
    }

    let cy = y + 16;
    const hasCardPhoto = Boolean(card.imageUrl && card.imageUrl.startsWith('data:image/'));
    if (hasCardPhoto) {
      const buf = dataUrlToBuffer(card.imageUrl!);
      if (buf) {
        try {
          const cardImg = await loadImage(buf);
          ctx.save();
          ctx.beginPath();
          if (ctx.roundRect) ctx.roundRect(x, y, w, h, el.borderRadius ?? 14);
          else ctx.rect(x, y, w, h);
          ctx.clip();
          if (card.imageLayout === 'background') {
            const sc = Math.max(w / cardImg.width, h / cardImg.height);
            const dw = cardImg.width * sc;
            const dh = cardImg.height * sc;
            ctx.drawImage(cardImg, x + (w - dw) / 2, y + (h - dh) / 2, dw, dh);
            const g = ctx.createLinearGradient(0, y, 0, y + h);
            g.addColorStop(0, 'rgba(7,12,24,0.2)');
            g.addColorStop(0.55, 'rgba(7,12,24,0.72)');
            g.addColorStop(1, 'rgba(7,12,24,0.95)');
            ctx.fillStyle = g;
            ctx.fillRect(x, y, w, h);
            cy = y + Math.round(h * 0.52);
          } else {
            const imgH = Math.round(h * 0.46);
            const sc = Math.max(w / cardImg.width, imgH / cardImg.height);
            const dw = cardImg.width * sc;
            const dh = cardImg.height * sc;
            ctx.drawImage(cardImg, x + (w - dw) / 2, y + (imgH - dh) / 2, dw, dh);
            cy = y + imgH + 16;
          }
          ctx.restore();
        } catch {
          // ignore invalid image buffer
        }
      }
    }

    const padX = accentPos === 'left' && !hasCardPhoto ? x + 18 : x + 14;
    const innerW = Math.max(20, w - (accentPos === 'left' && !hasCardPhoto ? 30 : 28));
    if (card.eyebrow) {
      ctx.fillStyle = accent;
      ctx.font = 'bold 10px sans-serif';
      ctx.fillText(card.eyebrow.toUpperCase().slice(0, 32), padX, cy);
      cy += 16;
    }
    if (card.value) {
      ctx.fillStyle = accent;
      ctx.font = `bold ${el.fontSize || 32}px sans-serif`;
      ctx.fillText(card.value.slice(0, 20), padX, cy + 16);
      cy += (el.fontSize || 32) + 8;
    }
    if (card.title) {
      drawWrappedText(ctx, card.title, padX, cy, innerW, Math.max(24, h - (cy - y) - 10), {
        fontSize: card.variant === 'kpi' ? 13 : 15,
        bold: true,
        color: el.color || theme.titleColor,
        align: card.align || 'left',
      });
      cy += 24;
    }
    const bodyTxt = card.body || (!card.value && !card.title && !card.eyebrow ? el.content : '');
    if (bodyTxt && cy < y + h - 10) {
      drawWrappedText(ctx, bodyTxt, padX, cy, innerW, Math.max(16, y + h - cy - 10), {
        fontSize: 12,
        bold: false,
        color: card.variant === 'kpi' ? theme.mutedColor : theme.bodyColor,
        align: card.align || 'left',
      });
    }
    ctx.restore();
    return;
  }

  // Table preview (theme-aware)
  if (el.type === 'table' && el.tableData?.rows?.length) {
    const rows = el.tableData.rows.slice(0, 8);
    const cols = Math.max(1, rows[0].length);
    const rh = h / rows.length;
    const cw = w / cols;
    const hdrBg = el.tableData.accentColor || theme.tableHeaderBg;
    const hdrTxt = el.tableData.headerTextColor || theme.tableHeaderText;
    const rowBg = el.tableData.rowBg || theme.tableRowBg;
    const altBg = el.tableData.altRowBg || theme.tableRowAltBg;
    const txtClr = el.tableData.textColor || theme.tableText;
    const bdrClr = el.tableData.borderColor || theme.tableBorder;
    rows.forEach((row, rIdx) => {
      row.forEach((cell, cIdx) => {
        const isHdr = el.tableData?.headerRow !== false && rIdx === 0;
        ctx.fillStyle = isHdr ? hdrBg : rIdx % 2 === 1 ? altBg : rowBg;
        ctx.fillRect(x + cIdx * cw, y + rIdx * rh, cw, rh);
        ctx.strokeStyle = bdrClr;
        ctx.lineWidth = 1;
        ctx.strokeRect(x + cIdx * cw, y + rIdx * rh, cw, rh);
        ctx.fillStyle = isHdr ? hdrTxt : txtClr;
        ctx.font = `${isHdr ? 'bold ' : ''}11px sans-serif`;
        ctx.fillText(String(cell).slice(0, 22), x + cIdx * cw + 6, y + rIdx * rh + rh / 2 + 4);
      });
    });
    ctx.restore();
    return;
  }

  // Chart preview (theme-aware)
  if (el.type === 'chart' && el.chartData) {
    const bgC = el.chartData.bgColor || el.bgColor || theme.chartBg;
    const txtC = el.chartData.textColor || theme.chartTextColor;
    const pal = el.chartData.palette?.length ? el.chartData.palette : theme.chartPalette;
    ctx.fillStyle = bgC;
    ctx.beginPath();
    if (ctx.roundRect) ctx.roundRect(x, y, w, h, el.borderRadius ?? 12);
    else ctx.rect(x, y, w, h);
    ctx.fill();
    ctx.strokeStyle = theme.surfaceBorder;
    ctx.stroke();
    ctx.fillStyle = txtC;
    ctx.font = 'bold 13px sans-serif';
    ctx.fillText(el.chartData.title || 'Chart', x + 14, y + 22);
    const vals = el.chartData.series?.[0]?.values || [];
    const maxV = Math.max(1, ...vals);
    const bw = Math.max(10, (w - 40) / Math.max(1, vals.length) - 8);
    vals.forEach((v, i) => {
      const bh = Math.max(4, (Math.max(0, v) / maxV) * (h - 58));
      ctx.fillStyle = pal[i % pal.length] || theme.accentColor;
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

