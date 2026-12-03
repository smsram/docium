import { PresentationItem, SlideElement, SlideLayoutType, SlidePage, SlideThemeId } from '@/lib/types';
import { formatSlideNumberLabel, getThemeDefinition, shouldShowSlideNumber, SLIDE_THEMES } from './slideCatalog';
import { resolveFontFamilyValue } from '@/lib/editor/fontCatalog';
import { formatMathExpression } from '@/lib/editor/mathUtils';

function cssSafeFont(font?: string): string {
  return resolveFontFamilyValue(font).replace(/"/g, "'");
}

function getClipShapeCss(clipShape?: SlideElement['clipShape'], borderRadius?: number): string {
  switch (clipShape) {
    case 'circle':
      return 'border-radius:9999px;clip-path:circle(50% at 50% 50%)';
    case 'pill':
      return 'border-radius:9999px';
    case 'arch':
      return 'border-radius:999px 999px 14px 14px';
    case 'diamond':
      return 'clip-path:polygon(50% 0%, 100% 50%, 50% 100%, 0% 50%)';
    case 'hexagon':
      return 'clip-path:polygon(25% 3%, 75% 3%, 100% 50%, 75% 97%, 25% 97%, 0% 50%)';
    case 'strip':
      return `border-radius:${borderRadius ?? 28}px`;
    case 'rounded':
    case 'rounded_frame':
      return `border-radius:${borderRadius ?? 22}px`;
    case 'slant_right':
      return 'clip-path:polygon(10% 0%, 100% 0%, 90% 100%, 0% 100%)';
    case 'slant_left':
      return 'clip-path:polygon(0% 0%, 90% 0%, 100% 100%, 10% 100%)';
    default:
      return borderRadius ? `border-radius:${borderRadius}px` : '';
  }
}

function mapClipShapeToOoxmlGeom(clipShape?: SlideElement['clipShape'], borderRadius?: number): string {
  switch (clipShape) {
    case 'circle':
      return '<a:prstGeom prst="ellipse"><a:avLst/></a:prstGeom>';
    case 'diamond':
      return '<a:prstGeom prst="diamond"><a:avLst/></a:prstGeom>';
    case 'hexagon':
      return '<a:prstGeom prst="hexagon"><a:avLst/></a:prstGeom>';
    case 'pill':
      return '<a:prstGeom prst="roundRect"><a:avLst><a:gd name="adj" fmla="val 50000"/></a:avLst></a:prstGeom>';
    case 'arch':
      return '<a:prstGeom prst="round2SameRect"><a:avLst><a:gd name="adj1" fmla="val 50000"/><a:gd name="adj2" fmla="val 4000"/></a:avLst></a:prstGeom>';
    case 'slant_right':
    case 'slant_left':
      return '<a:prstGeom prst="parallelogram"><a:avLst><a:gd name="adj" fmla="val 12000"/></a:avLst></a:prstGeom>';
    case 'strip':
    case 'rounded':
    case 'rounded_frame':
      return '<a:prstGeom prst="roundRect"><a:avLst><a:gd name="adj" fmla="val 12000"/></a:avLst></a:prstGeom>';
    default:
      return borderRadius && borderRadius > 0
        ? '<a:prstGeom prst="roundRect"><a:avLst><a:gd name="adj" fmla="val 6500"/></a:avLst></a:prstGeom>'
        : '<a:prstGeom prst="rect"><a:avLst/></a:prstGeom>';
  }
}

function mediaMimeForExt(ext: string): string {
  const e = ext.toLowerCase();
  if (e === 'jpg' || e === 'jpeg') return 'image/jpeg';
  if (e === 'png' || e === 'gif' || e === 'webp' || e === 'bmp') return `image/${e}`;
  if (e === 'svg') return 'image/svg+xml';
  if (e === 'mp4' || e === 'm4v') return 'video/mp4';
  if (e === 'webm') return 'video/webm';
  if (e === 'mov') return 'video/quicktime';
  if (e === 'ogv') return 'video/ogg';
  if (e === 'mp3') return 'audio/mpeg';
  if (e === 'wav') return 'audio/wav';
  if (e === 'ogg' || e === 'oga') return 'audio/ogg';
  if (e === 'm4a') return 'audio/mp4';
  return 'application/octet-stream';
}

function extractYouTubeThumb(src?: string): string | null {
  if (!src) return null;
  const m = src.match(/(?:youtube\.com\/(?:watch\?v=|embed\/|shorts\/)|youtu\.be\/)([A-Za-z0-9_-]{11})/i);
  return m ? `https://img.youtube.com/vi/${m[1]}/hqdefault.jpg` : null;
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

function parseColorWithAlpha(
  color?: string,
  fallbackHex = '171C19'
): { hex: string; alphaVal?: number } {
  if (!color) return { hex: fallbackHex };
  const raw = color.trim();
  if (!raw || raw === 'transparent' || raw === 'none') {
    return { hex: fallbackHex, alphaVal: 0 };
  }
  const rgbaMatch = raw.match(
    /^rgba?\(\s*(\d{1,3})\s*,\s*(\d{1,3})\s*,\s*(\d{1,3})(?:\s*,\s*([0-9.]+))?\s*\)$/i
  );
  if (rgbaMatch) {
    const r = Math.min(255, Math.max(0, Number(rgbaMatch[1])));
    const g = Math.min(255, Math.max(0, Number(rgbaMatch[2])));
    const b = Math.min(255, Math.max(0, Number(rgbaMatch[3])));
    const hex = [r, g, b].map((n) => n.toString(16).padStart(2, '0')).join('').toUpperCase();
    const a = rgbaMatch[4] !== undefined ? Math.min(1, Math.max(0, Number(rgbaMatch[4]))) : 1;
    return { hex, alphaVal: a < 0.995 ? Math.round(a * 100000) : undefined };
  }
  const clean = raw.replace('#', '').toUpperCase();
  if (/^[0-9A-F]{8}$/.test(clean)) {
    const a = parseInt(clean.slice(6, 8), 16) / 255;
    return { hex: clean.slice(0, 6), alphaVal: a < 0.995 ? Math.round(a * 100000) : undefined };
  }
  if (/^[0-9A-F]{6}$/.test(clean)) return { hex: clean };
  if (/^[0-9A-F]{3}$/.test(clean)) {
    return { hex: `${clean[0]}${clean[0]}${clean[1]}${clean[1]}${clean[2]}${clean[2]}` };
  }
  return { hex: fallbackHex };
}

function toHex6(color?: string, fallback = '171C19'): string {
  return parseColorWithAlpha(color, fallback).hex;
}

function buildOoxmlSolidFill(color?: string, fallbackHex = '171C19'): string {
  const { hex, alphaVal } = parseColorWithAlpha(color, fallbackHex);
  if (alphaVal === 0) return '<a:noFill/>';
  const alphaTag = alphaVal !== undefined ? `<a:alpha val="${alphaVal}"/>` : '';
  return `<a:solidFill><a:srgbClr val="${hex}">${alphaTag}</a:srgbClr></a:solidFill>`;
}

function buildOoxmlGradFillFromCss(gradientCss?: string): string | null {
  if (!gradientCss || !gradientCss.includes('linear-gradient')) return null;
  const stops = gradientCss.match(/rgba?\([^)]+\)|#[0-9a-fA-F]{3,8}/g);
  if (!stops || stops.length < 2) return null;
  const degMatch = gradientCss.match(/(\d+(?:\.\d+)?)deg/i);
  // CSS 90deg = left->right (OOXML 0), CSS 180deg = top->bottom (OOXML 5400000), CSS 135deg = diag (OOXML 2700000)
  const cssDeg = degMatch ? Number(degMatch[1]) : 135;
  const ooxmlDeg = ((cssDeg - 90 + 360) % 360);
  const ang = Math.round(ooxmlDeg * 60000);
  const gsXml = stops
    .map((clr, idx) => {
      const pos = Math.round((idx / Math.max(1, stops.length - 1)) * 100000);
      const { hex, alphaVal } = parseColorWithAlpha(clr, '0F172A');
      const alphaTag = alphaVal !== undefined ? `<a:alpha val="${alphaVal}"/>` : '';
      return `<a:gs pos="${pos}"><a:srgbClr val="${hex}">${alphaTag}</a:srgbClr></a:gs>`;
    })
    .join('');
  return `<a:gradFill flip="none" rotWithShape="1"><a:gsLst>${gsXml}</a:gsLst><a:lin ang="${ang}" scaled="1"/></a:gradFill>`;
}

function getSlideDimsEmu(aspectRatio?: PresentationItem['aspectRatio']): { cx: number; cy: number; type: string } {
  if (aspectRatio === '4:3') return { cx: 9144000, cy: 6858000, type: 'screen4x3' };
  if (aspectRatio === '16:10') return { cx: 10972800, cy: 6858000, type: 'screen16x10' };
  return { cx: 12192000, cy: 6858000, type: 'screen16x9' };
}

function getSlidePageSizeMm(aspectRatio?: PresentationItem['aspectRatio']): { wMm: number; hMm: number } {
  if (aspectRatio === '4:3') return { wMm: 254, hMm: 190.5 };
  if (aspectRatio === '16:10') return { wMm: 279.4, hMm: 174.6 };
  return { wMm: 297, hMm: 167 }; // crisp 16:9 widescreen printable sheet
}

function mapShapeToOoxmlPreset(kind?: SlideElement['shapeKind']): string {
  switch (kind) {
    case 'rounded_rect': return 'roundRect';
    case 'terminator': return 'flowChartTerminator';
    case 'ellipse': return 'ellipse';
    case 'triangle': return 'triangle';
    case 'right_triangle': return 'rtTriangle';
    case 'diamond': return 'diamond';
    case 'decision': return 'flowChartDecision';
    case 'pentagon': return 'pentagon';
    case 'hexagon': return 'hexagon';
    case 'octagon': return 'octagon';
    case 'cross': return 'plus';
    case 'heart': return 'heart';
    case 'cloud': return 'cloud';
    case 'star': return 'star5';
    case 'star_4': return 'star4';
    case 'banner': return 'ribbon';
    case 'arrow_right': return 'rightArrow';
    case 'arrow_left': return 'leftArrow';
    case 'arrow_up': return 'upArrow';
    case 'arrow_down': return 'downArrow';
    case 'callout': return 'wedgeRoundRectCallout';
    case 'oval_callout': return 'wedgeEllipseCallout';
    case 'process': return 'flowChartProcess';
    case 'document': return 'flowChartDocument';
    case 'data': return 'flowChartInputOutput';
    case 'database': return 'flowChartMagneticDisk';
    case 'badge': return 'round2SameRect';
    case 'line':
    case 'line_arrow':
    case 'line_left_arrow':
    case 'line_double_arrow':
      return 'line';
    case 'connector':
      return 'bentConnector3';
    case 'donut_ring':
      return 'donut';
    case 'dashed_ring':
      return 'ellipse';
    case 'arc_segment':
      return 'blockArc';
    case 'diagonal_band':
      return 'parallelogram';
    case 'gradient_scrim':
      return 'rect';
    default:
      return 'rect';
  }
}

interface SlideAnimBinding {
  spId: number;
  anim: NonNullable<SlideElement['animation']>;
}

function mapAnimationPresetToOoxml(anim: NonNullable<SlideElement['animation']>): {
  presetClass: 'entr' | 'emph' | 'exit' | 'path';
  presetID: number;
  presetSubtype: number;
  filter?: string;
} {
  const dirSub =
    anim.direction === 'from_left' ? 8 : anim.direction === 'from_right' ? 2 : anim.direction === 'from_top' ? 1 : 4;
  if (anim.category === 'emphasis') {
    if (anim.effect === 'spin') return { presetClass: 'emph', presetID: 8, presetSubtype: 0 };
    if (anim.effect === 'grow_shrink') return { presetClass: 'emph', presetID: 6, presetSubtype: 0 };
    return { presetClass: 'emph', presetID: 26, presetSubtype: 0 }; // Pulse
  }
  if (anim.category === 'exit') {
    if (anim.effect === 'fly_out') return { presetClass: 'exit', presetID: 2, presetSubtype: dirSub };
    if (anim.effect === 'zoom_out') return { presetClass: 'exit', presetID: 53, presetSubtype: 16 };
    return { presetClass: 'exit', presetID: 10, presetSubtype: 0, filter: 'fade' };
  }
  if (anim.category === 'motion') {
    return { presetClass: 'path', presetID: 0, presetSubtype: 0 };
  }
  // Entrance presets (native PowerPoint presetIDs)
  switch (anim.effect) {
    case 'appear': return { presetClass: 'entr', presetID: 1, presetSubtype: 0 };
    case 'fly_in':
    case 'float_in':
    case 'rise_up':
      return { presetClass: 'entr', presetID: 2, presetSubtype: dirSub };
    case 'wipe': return { presetClass: 'entr', presetID: 22, presetSubtype: dirSub, filter: 'wipe(right)' };
    case 'zoom':
    case 'expand':
      return { presetClass: 'entr', presetID: 53, presetSubtype: 16 };
    case 'wheel': return { presetClass: 'entr', presetID: 21, presetSubtype: 1, filter: 'wheel(1)' };
    case 'bounce': return { presetClass: 'entr', presetID: 26, presetSubtype: 0 };
    default:
      return { presetClass: 'entr', presetID: 10, presetSubtype: 0, filter: 'fade' };
  }
}

/**
 * Generates native PowerPoint OOXML <p:timing> XML for animated elements on a slide,
 * preserving on_click / with_previous / after_previous triggers, delays, durations,
 * Entrance/Emphasis/Exit presets, and Motion Paths inside exported .pptx files.
 */
function buildOoxmlTimingXml(bindings: SlideAnimBinding[]): string {
  if (!bindings.length) return '';
  const ordered = [...bindings].sort((a, b) => (a.anim.order || 0) - (b.anim.order || 0));
  let tnId = 2;

  const effectPars = ordered.map((b, idx) => {
    const info = mapAnimationPresetToOoxml(b.anim);
    const dur = Math.max(150, Math.round(b.anim.durationMs || 550));
    const delay = Math.max(0, Math.round(b.anim.delayMs || 0));
    const nodeType =
      idx === 0 && b.anim.trigger === 'on_click'
        ? 'clickEffect'
        : b.anim.trigger === 'on_click'
        ? 'clickEffect'
        : b.anim.trigger === 'after_previous'
        ? 'afterEffect'
        : 'withEffect';

    const outerParId = tnId++;
    const innerParId = tnId++;
    const effParId = tnId++;
    const setId = tnId++;
    const animId = tnId++;

    let behaviorXml = '';
    if (info.presetClass === 'path') {
      const dx = ((b.anim.motionX ?? 18) / 100).toFixed(3);
      const dy = ((b.anim.motionY ?? 0) / 100).toFixed(3);
      behaviorXml = `<p:animMotion origin="layout" path="M 0 0 L ${dx} ${dy} " pathEditMode="relative"><p:cBhvr><p:cTn id="${animId}" dur="${dur}" fill="hold"/><p:tgtEl><p:spTgt spid="${b.spId}"/></p:tgtEl></p:cBhvr></p:animMotion>`;
    } else if (info.presetClass === 'entr') {
      behaviorXml = `<p:set><p:cBhvr><p:cTn id="${setId}" dur="1" fill="hold"><p:stCondLst><p:cond delay="0"/></p:stCondLst></p:cTn><p:tgtEl><p:spTgt spid="${b.spId}"/></p:tgtEl><p:attrNameLst><p:attrName>style.visibility</p:attrName></p:attrNameLst></p:cBhvr><p:to><p:strVal val="visible"/></p:to></p:set><p:animEffect transition="in" filter="${info.filter || 'fade'}"><p:cBhvr><p:cTn id="${animId}" dur="${dur}"/><p:tgtEl><p:spTgt spid="${b.spId}"/></p:tgtEl></p:cBhvr></p:animEffect>`;
    } else if (info.presetClass === 'exit') {
      behaviorXml = `<p:animEffect transition="out" filter="${info.filter || 'fade'}"><p:cBhvr><p:cTn id="${animId}" dur="${dur}"/><p:tgtEl><p:spTgt spid="${b.spId}"/></p:tgtEl></p:cBhvr></p:animEffect>`;
    } else {
      behaviorXml = `<p:animScale><p:cBhvr><p:cTn id="${animId}" dur="${dur}" autoRev="1"/><p:tgtEl><p:spTgt spid="${b.spId}"/></p:tgtEl></p:cBhvr><p:by x="106000" y="106000"/></p:animScale>`;
    }

    const stDelay = nodeType === 'clickEffect' ? 'indefinite' : String(delay);
    return `<p:par><p:cTn id="${outerParId}" fill="hold"><p:stCondLst><p:cond delay="${stDelay}"/></p:stCondLst><p:childTnLst><p:par><p:cTn id="${innerParId}" fill="hold"><p:stCondLst><p:cond delay="0"/></p:stCondLst><p:childTnLst><p:par><p:cTn id="${effParId}" presetID="${info.presetID}" presetClass="${info.presetClass}" presetSubtype="${info.presetSubtype}" fill="hold" nodeType="${nodeType}"><p:stCondLst><p:cond delay="${delay}"/></p:stCondLst><p:childTnLst>${behaviorXml}</p:childTnLst></p:cTn></p:par></p:childTnLst></p:cTn></p:par></p:childTnLst></p:cTn></p:par>`;
  });

  const seqId = tnId++;
  return `<p:timing><p:tnLst><p:par><p:cTn id="1" dur="indefinite" restart="never" nodeType="tmRoot"><p:childTnLst><p:seq concurrent="1" nextAc="seek"><p:cTn id="${seqId}" dur="indefinite" nodeType="mainSeq"><p:childTnLst>${effectPars.join('')}</p:childTnLst></p:cTn><p:prevCondLst><p:cond evt="onPrev" delay="0"><p:tgtEl><p:sldTgt/></p:tgtEl></p:cond></p:prevCondLst><p:nextCondLst><p:cond evt="onNext" delay="0"><p:tgtEl><p:sldTgt/></p:tgtEl></p:cond></p:nextCondLst></p:seq></p:childTnLst></p:cTn></p:par></p:tnLst></p:timing>`;
}

function mapTransitionTag(slide: SlidePage): string {
  const tr = slide.transition;
  if (!tr || tr.type === 'none') return '';
  const spd = tr.durationMs <= 300 ? 'fast' : tr.durationMs <= 600 ? 'med' : 'slow';
  // OOXML side direction (ST_TransitionSideDirectionType) is the direction the transition
  // MOVES: dir="u" enters from the bottom edge moving upward (PowerPoint "Push From Bottom"),
  // dir="d" from the top, dir="l" from the right, dir="r" from the left. This matches the app's
  // motion-toward semantics (direction 'top' = content moves up) 1:1.
  const ooxmlDir =
    tr.direction === 'right'
      ? 'r'
      : tr.direction === 'top'
      ? 'u'
      : tr.direction === 'bottom'
      ? 'd'
      : 'l';
  switch (tr.type) {
    case 'cut': return `<p:transition spd="${spd}"><p:cut/></p:transition>`;
    case 'morph':
      return `<mc:AlternateContent xmlns:mc="http://schemas.openxmlformats.org/markup-compatibility/2006"><mc:Choice xmlns:p16="http://schemas.microsoft.com/office/powerpoint/2015/09/main" Requires="p16"><p:transition spd="${spd}"><p16:morph option="byObject"/></p:transition></mc:Choice><mc:Fallback><p:transition spd="${spd}"><p:fade/></p:transition></mc:Fallback></mc:AlternateContent>`;
    case 'fade':
    case 'flash':
      return `<p:transition spd="${spd}"><p:fade/></p:transition>`;
    case 'push': return `<p:transition spd="${spd}"><p:push dir="${ooxmlDir}"/></p:transition>`;
    case 'wipe': return `<p:transition spd="${spd}"><p:wipe dir="${ooxmlDir}"/></p:transition>`;
    case 'split':
    case 'curtain':
    case 'door':
      return `<p:transition spd="${spd}"><p:split/></p:transition>`;
    case 'reveal':
    case 'uncover':
      return `<p:transition spd="${spd}"><p:pull dir="${ooxmlDir}"/></p:transition>`;
    case 'cover': return `<p:transition spd="${spd}"><p:cover dir="${ooxmlDir}"/></p:transition>`;
    case 'random_bars': return `<p:transition spd="${spd}"><p:randomBar/></p:transition>`;
    case 'shape':
    case 'circular_reveal':
      return `<p:transition spd="${spd}"><p:circle/></p:transition>`;
    case 'zoom': return `<p:transition spd="${spd}"><p:zoom/></p:transition>`;
    case 'dissolve': return `<p:transition spd="${spd}"><p:dissolve/></p:transition>`;
    case 'blinds': return `<p:transition spd="${spd}"><p:blinds/></p:transition>`;
    case 'clock':
    case 'flip':
    case 'cube':
      return `<p:transition spd="${spd}"><p:wheel/></p:transition>`;
    default:
      return '';
  }
}

async function resolveLocalImageToDataUri(
  src: string | undefined,
  cache: Map<string, string>
): Promise<string | undefined> {
  if (!src || src.startsWith('data:image/')) return src;
  const isTemplateMedia = src.startsWith('/templates-media/');
  const isStoredAsset = src.startsWith('/api/assets/asset-');
  if (!isTemplateMedia && !isStoredAsset) return src;
  const cached = cache.get(src);
  if (cached) return cached;

  const extRaw = src.split('.').pop()?.toLowerCase() || 'png';
  const mime =
    extRaw === 'jpg' || extRaw === 'jpeg'
      ? 'image/jpeg'
      : extRaw === 'webp'
      ? 'image/webp'
      : extRaw === 'avif'
      ? 'image/avif'
      : extRaw === 'svg'
      ? 'image/svg+xml'
      : 'image/png';

  try {
    if (typeof window !== 'undefined' && typeof fetch !== 'undefined') {
      const res = await fetch(src);
      if (!res.ok) return src;
      const actualMime = res.headers.get('content-type') || mime;
      const ab = await res.arrayBuffer();
      const bytes = new Uint8Array(ab);
      let bin = '';
      for (let i = 0; i < bytes.length; i += 0x8000) {
        bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
      }
      const dataUri = `data:${actualMime};base64,${btoa(bin)}`;
      cache.set(src, dataUri);
      return dataUri;
    }

    // Node/MCP server runtime only: use process.getBuiltinModule so Turbopack never
    // pulls node:fs into browser client bundles.
    const proc = globalThis.process as unknown as {
      cwd: () => string;
      env: Record<string, string | undefined>;
      getBuiltinModule?: (id: string) => unknown;
    };
    const fsMod = proc?.getBuiltinModule?.('node:fs') as
      | {
          existsSync: (p: string) => boolean;
          readFileSync: (p: string) => Buffer;
          readdirSync: (p: string) => string[];
        }
      | undefined;
    const pathMod = proc?.getBuiltinModule?.('node:path') as
      | { join: (...parts: string[]) => string; resolve: (...parts: string[]) => string }
      | undefined;

    if (fsMod && pathMod) {
      if (isStoredAsset) {
        const assetId = src.replace(/^\/api\/assets\//, '').split('?')[0];
        const storageRoot =
          proc.env.DOCIUM_STORAGE_DIR?.trim() || pathMod.resolve(proc.cwd(), '.docium_storage');
        const assetsDir = pathMod.join(storageRoot, 'assets');
        if (fsMod.existsSync(assetsDir)) {
          const match = fsMod.readdirSync(assetsDir).find((f) => f.startsWith(`${assetId}.`));
          if (match) {
            const matchedExt = match.split('.').pop()?.toLowerCase() || 'bin';
            const inferredMime =
              matchedExt === 'jpg'
                ? 'image/jpeg'
                : matchedExt === 'webp'
                ? 'image/webp'
                : matchedExt === 'avif'
                ? 'image/avif'
                : matchedExt === 'svg'
                ? 'image/svg+xml'
                : 'image/png';
            const b64 = fsMod.readFileSync(pathMod.join(assetsDir, match)).toString('base64');
            const dataUri = `data:${inferredMime};base64,${b64}`;
            cache.set(src, dataUri);
            return dataUri;
          }
        }
      } else {
        const diskPath = pathMod.join(proc.cwd(), 'public', src.slice(1));
        if (fsMod.existsSync(diskPath)) {
          const b64 = fsMod.readFileSync(diskPath).toString('base64');
          const dataUri = `data:${mime};base64,${b64}`;
          cache.set(src, dataUri);
          return dataUri;
        }
      }
    }
  } catch {
    // Keep original string if asset cannot be read
  }
  return src;
}

/**
 * Pure-JS PowerPoint (.pptx) Exporter via JSZip.
 * Exports slides, positioned shapes, formatted typography, tables, charts (summary table/box),
 * embedded images, slide backgrounds, speaker notes, and OOXML slide transitions.
 */
export async function exportPresentationToPptx(doc: PresentationItem): Promise<Blob> {
  const JSZip = (await import('jszip')).default;
  const zip = new JSZip();
  const dims = getSlideDimsEmu(doc.aspectRatio);
  const mediaFiles: { path: string; base64: string; ext: string }[] = [];
  const slideRels: string[][] = [];
  const slideMediaCounter = { count: 0 };

  const mediaCache = new Map<string, string>();
  const resolvedSlides = await Promise.all(
    doc.slides.map(async (slide) => {
      const bgImage = await resolveLocalImageToDataUri(slide.bgImage, mediaCache);
      const elements = await Promise.all(
        slide.elements.map(async (el) => {
          const nextContent =
            el.type === 'image' ? await resolveLocalImageToDataUri(el.content, mediaCache) : el.content;
          const nextCardImg = el.cardData?.imageUrl
            ? await resolveLocalImageToDataUri(el.cardData.imageUrl, mediaCache)
            : el.cardData?.imageUrl;
          if (nextContent === el.content && nextCardImg === el.cardData?.imageUrl) return el;
          return {
            ...el,
            content: nextContent ?? el.content,
            cardData: el.cardData ? { ...el.cardData, imageUrl: nextCardImg } : el.cardData,
          };
        })
      );
      return { ...slide, bgImage, elements };
    })
  );

  resolvedSlides.forEach((slide, sIdx) => {
    const theme = getThemeDefinition(slide.theme || doc.theme);
    const bgHex = toHex6(slide.bgColor || theme.bgColor, 'FFFFFF');
    const relsForSlide: string[] = [
      `<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/slideLayout" Target="../slideLayouts/slideLayout1.xml"/>`,
    ];
    let nextRelId = 2;

    if (slide.notes && slide.notes.trim()) {
      const nId = `rId${nextRelId++}`;
      relsForSlide.push(
        `<Relationship Id="${nId}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/notesSlide" Target="../notesSlides/notesSlide${sIdx + 1}.xml"/>`
      );
      const notesXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<p:notes xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main">
  <p:cSld>
    <p:spTree>
      <p:nvGrpSpPr><p:cNvPr id="1" name=""/><p:cNvGrpSpPr/><p:nvPr/></p:nvGrpSpPr>
      <p:grpSpPr/>
      <p:sp>
        <p:nvSpPr><p:cNvPr id="2" name="Notes"/><p:cNvSpPr/><p:nvPr><p:ph type="body" idx="1"/></p:nvPr></p:nvSpPr>
        <p:spPr/>
        <p:txBody><a:bodyPr/><a:lstStyle/><a:p><a:r><a:t>${escapeXml(slide.notes)}</a:t></a:r></a:p></p:txBody>
      </p:sp>
    </p:spTree>
  </p:cSld>
</p:notes>`;
      zip.file(`ppt/notesSlides/notesSlide${sIdx + 1}.xml`, notesXml);
      zip.file(
        `ppt/notesSlides/_rels/notesSlide${sIdx + 1}.xml.rels`,
        `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/slide" Target="../slides/slide${sIdx + 1}.xml"/></Relationships>`
      );
    }

    const shapesXml: string[] = [];
    let nextSpId = 2;

    // Optional full-slide scrim overlay right behind content elements when bgImage has overlay scrim
    if (slide.bgImage && (slide.bgOverlayGradient || slide.bgOverlayColor)) {
      const scrimFill =
        buildOoxmlGradFillFromCss(slide.bgOverlayGradient) ||
        buildOoxmlSolidFill(slide.bgOverlayColor || 'rgba(8,13,26,0.65)', '080D1A');
      const scrimId = nextSpId++;
      shapesXml.push(`<p:sp>
        <p:nvSpPr><p:cNvPr id="${scrimId}" name="Background Scrim"/><p:cNvSpPr/><p:nvPr/></p:nvSpPr>
        <p:spPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="${dims.cx}" cy="${dims.cy}"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom>${scrimFill}<a:ln><a:noFill/></a:ln></p:spPr>
      </p:sp>`);
    }

    const orderedElements = [...slide.elements]
      .filter((e) => !e.hidden)
      .sort((a, b) => (a.zIndex ?? 2) - (b.zIndex ?? 2));
    const animBindings: SlideAnimBinding[] = [];

    orderedElements.forEach((el) => {
      // Preserve off-canvas negative coordinates for Morph slides (Dream Liu / Parallax scenes)
      const x = Math.round((el.x / 100) * dims.cx);
      const y = Math.round((el.y / 100) * dims.cy);
      const cx = Math.max(91440, Math.round((Math.max(1, el.width) / 100) * dims.cx));
      const cy = Math.max(32000, Math.round((Math.max(0.5, el.height) / 100) * dims.cy));
      const spId = nextSpId++;
      if (el.animation && el.opacity !== 0) {
        animBindings.push({ spId, anim: el.animation });
      }
      let jumpLinkXml = '';
      if (typeof el.slideJumpIndex === 'number' && el.slideJumpIndex >= 0 && el.slideJumpIndex < doc.slides.length) {
        const jRelId = `rId${nextRelId++}`;
        relsForSlide.push(
          `<Relationship Id="${jRelId}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/slide" Target="slide${el.slideJumpIndex + 1}.xml"/>`
        );
        jumpLinkXml = `<a:hlinkClick r:id="${jRelId}" action="ppaction://hlinksldjump"/>`;
      }
      const rotAttr = el.rotation ? ` rot="${Math.round(el.rotation * 60000)}"` : '';
      const shapeName = (fallback: string) =>
        el.morphId ? `!!${escapeXml(el.morphId)}` : escapeXml(fallback);

      // Images (data URI) with native OOXML shape masking (`clipShape`) & `!!morphId`
      if (el.type === 'image' && el.content?.startsWith('data:image/')) {
        const mimeMatch = el.content.match(/^data:image\/([a-zA-Z0-9+.-]+);base64,([\s\S]+)$/);
        if (mimeMatch) {
          const ext = mimeMatch[1] === 'jpeg' ? 'jpg' : mimeMatch[1].replace('+xml', '');
          slideMediaCounter.count++;
          const mFile = `media/image${slideMediaCounter.count}.${ext}`;
          mediaFiles.push({ path: `ppt/${mFile}`, base64: mimeMatch[2], ext });
          const rId = `rId${nextRelId++}`;
          relsForSlide.push(
            `<Relationship Id="${rId}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/image" Target="../${mFile}"/>`
          );
          const geom = mapClipShapeToOoxmlGeom(el.clipShape, el.borderRadius);
          shapesXml.push(`<p:pic>
            <p:nvPicPr><p:cNvPr id="${spId}" name="${shapeName(`Picture ${spId}`)}">${jumpLinkXml}</p:cNvPr><p:cNvPicPr/><p:nvPr/></p:nvPicPr>
            <p:blipFill><a:blip r:embed="${rId}"/><a:stretch><a:fillRect/></a:stretch></p:blipFill>
            <p:spPr><a:xfrm${rotAttr}><a:off x="${x}" y="${y}"/><a:ext cx="${cx}" cy="${cy}"/></a:xfrm>${geom}</p:spPr>
          </p:pic>`);
          return;
        }
      }

      // Multimedia (Video & Audio — embedded binary media or clickable online media poster card)
      if (el.type === 'video' || el.type === 'audio') {
        const media = el.mediaData || {
          kind: el.type === 'audio' ? ('audio' as const) : ('video' as const),
          src: el.content || '',
          title: el.type === 'audio' ? 'Audio Track' : 'Video Clip',
        };
        const isAudio = media.kind === 'audio' || el.type === 'audio';
        const dataMatch = media.src?.match(/^data:(video|audio)\/([a-zA-Z0-9+.-]+);base64,([\s\S]+)$/);
        if (dataMatch) {
          const rawSub = dataMatch[2].toLowerCase();
          const ext = rawSub === 'mpeg' ? 'mp3' : rawSub === 'quicktime' ? 'mov' : rawSub === 'x-wav' ? 'wav' : rawSub;
          slideMediaCounter.count++;
          const mFile = `media/media${slideMediaCounter.count}.${ext}`;
          mediaFiles.push({ path: `ppt/${mFile}`, base64: dataMatch[3], ext });
          const mediaRelId = `rId${nextRelId++}`;
          relsForSlide.push(
            `<Relationship Id="${mediaRelId}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/${isAudio ? 'audio' : 'video'}" Target="../${mFile}"/>`
          );
          const mediaTag = isAudio
            ? `<a:audioFile r:link="${mediaRelId}"/>`
            : `<a:videoFile r:link="${mediaRelId}"/>`;
          shapesXml.push(`<p:sp>
            <p:nvSpPr><p:cNvPr id="${spId}" name="${shapeName(media.title || (isAudio ? 'Audio' : 'Video'))}"/><p:cNvSpPr/><p:nvPr>${mediaTag}</p:nvPr></p:nvSpPr>
            <p:spPr><a:xfrm${rotAttr}><a:off x="${x}" y="${y}"/><a:ext cx="${cx}" cy="${cy}"/></a:xfrm><a:prstGeom prst="roundRect"><a:avLst><a:gd name="adj" fmla="val 10000"/></a:avLst></a:prstGeom>${buildOoxmlSolidFill(isAudio ? theme.cardBg : '#0F172A', '0F172A')}<a:ln w="12700">${buildOoxmlSolidFill(theme.accentColor, '38BDF8')}</a:ln></p:spPr>
            <p:txBody><a:bodyPr anchor="ctr" wrap="square"/><a:lstStyle/><a:p><a:pPr algn="ctr"/><a:r><a:rPr lang="en-US" sz="1300" b="1"><a:solidFill><a:srgbClr val="${isAudio ? toHex6(theme.titleColor) : 'FFFFFF'}"/></a:solidFill></a:rPr><a:t>${escapeXml((isAudio ? '🔊 ' : '▶ ') + (media.title || (isAudio ? 'Audio Track' : 'Video Clip')))}</a:t></a:r></a:p></p:txBody>
          </p:sp>`);
          return;
        }
        // Online Video/Audio URL -> Clickable PowerPoint card with native hyperlink
        let linkAttr = '';
        if (media.src && /^https?:\/\//i.test(media.src)) {
          const hRelId = `rId${nextRelId++}`;
          relsForSlide.push(
            `<Relationship Id="${hRelId}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/hyperlink" Target="${escapeXml(media.src)}" TargetMode="External"/>`
          );
          linkAttr = `<a:hlinkClick r:id="${hRelId}"/>`;
        }
        shapesXml.push(`<p:sp>
          <p:nvSpPr><p:cNvPr id="${spId}" name="${shapeName(media.title || (isAudio ? 'Audio Link' : 'Online Video'))}">${linkAttr}</p:cNvPr><p:cNvSpPr/><p:nvPr/></p:nvSpPr>
          <p:spPr><a:xfrm${rotAttr}><a:off x="${x}" y="${y}"/><a:ext cx="${cx}" cy="${cy}"/></a:xfrm><a:prstGeom prst="roundRect"><a:avLst><a:gd name="adj" fmla="val 10000"/></a:avLst></a:prstGeom>${buildOoxmlSolidFill(isAudio ? theme.cardBg : '#0F172A', '0F172A')}<a:ln w="12700">${buildOoxmlSolidFill(theme.accentColor, '38BDF8')}</a:ln></p:spPr>
          <p:txBody><a:bodyPr anchor="ctr" wrap="square"/><a:lstStyle/><a:p><a:pPr algn="ctr"/><a:r><a:rPr lang="en-US" sz="1400" b="1"><a:solidFill><a:srgbClr val="${isAudio ? toHex6(theme.titleColor) : 'FFFFFF'}"/></a:solidFill></a:rPr><a:t>${escapeXml((isAudio ? '🔊 ' : '▶ ') + (media.title || (isAudio ? 'Audio Media' : 'Online Video')))}</a:t></a:r></a:p><a:p><a:pPr algn="ctr"/><a:r><a:rPr lang="en-US" sz="950"><a:solidFill><a:srgbClr val="94A3B8"/></a:solidFill></a:rPr><a:t>${escapeXml(media.src.slice(0, 72))}</a:t></a:r></a:p></p:txBody>
        </p:sp>`);
        return;
      }

      // Native PowerPoint Table (theme-aware dark/light)
      if (el.type === 'table' && el.tableData?.rows?.length) {
        const rows = el.tableData.rows;
        const colsCount = Math.max(1, rows[0]?.length || 1);
        const colW = Math.round(cx / colsCount);
        const rowH = Math.round(cy / Math.max(1, rows.length));
        const gridCols = Array.from({ length: colsCount }, () => `<a:gridCol w="${colW}"/>`).join('');
        const bdrClr = toHex6(el.tableData.borderColor || theme.tableBorder, 'CBD5E1');
        const trs = rows
          .map((row, rIdx) => {
            const isHdr = el.tableData?.headerRow !== false && rIdx === 0;
            const tds = row
              .map((cellTxt) => {
                const fillXmlCell = isHdr
                  ? buildOoxmlSolidFill(el.tableData?.accentColor || theme.tableHeaderBg, '245C45')
                  : rIdx % 2 === 1
                  ? buildOoxmlSolidFill(el.tableData?.altRowBg || theme.tableRowAltBg, 'F8FAF8')
                  : buildOoxmlSolidFill(el.tableData?.rowBg || theme.tableRowBg, 'FFFFFF');
                const txtHex = isHdr
                  ? toHex6(el.tableData?.headerTextColor || theme.tableHeaderText, 'FFFFFF')
                  : toHex6(el.tableData?.textColor || theme.tableText, '171C19');
                const cellBdr = `<a:lnL w="12700"><a:solidFill><a:srgbClr val="${bdrClr}"/></a:solidFill></a:lnL><a:lnR w="12700"><a:solidFill><a:srgbClr val="${bdrClr}"/></a:solidFill></a:lnR><a:lnT w="12700"><a:solidFill><a:srgbClr val="${bdrClr}"/></a:solidFill></a:lnT><a:lnB w="12700"><a:solidFill><a:srgbClr val="${bdrClr}"/></a:solidFill></a:lnB>`;
                return `<a:tc><a:txBody><a:bodyPr lIns="91440" rIns="91440" tIns="54864" bIns="54864" anchor="ctr"/><a:lstStyle/><a:p><a:r><a:rPr sz="1150"${isHdr ? ' b="1"' : ''}><a:solidFill><a:srgbClr val="${txtHex}"/></a:solidFill></a:rPr><a:t>${escapeXml(cellTxt || '')}</a:t></a:r></a:p></a:txBody><a:tcPr>${cellBdr}${fillXmlCell}</a:tcPr></a:tc>`;
              })
              .join('');
            return `<a:tr h="${rowH}">${tds}</a:tr>`;
          })
          .join('');
        shapesXml.push(`<p:graphicFrame>
          <p:nvGraphicFramePr><p:cNvPr id="${spId}" name="Table ${spId}"/><p:cNvGraphicFramePr><a:graphicFrameLocks noGrp="1"/></p:cNvGraphicFramePr><p:nvPr/></p:nvGraphicFramePr>
          <p:xfrm><a:off x="${x}" y="${y}"/><a:ext cx="${cx}" cy="${cy}"/></p:xfrm>
          <a:graphic><a:graphicData uri="http://schemas.openxmlformats.org/drawingml/2006/table"><a:tbl><a:tblPr firstRow="1" bandRow="1"/><a:tblGrid>${gridCols}</a:tblGrid>${trs}</a:tbl></a:graphicData></a:graphic>
        </p:graphicFrame>`);
        return;
      }

      // Unified Designer Card (rounded surface + multi-styled paragraphs + accent bar)
      if (el.type === 'card') {
        const card = el.cardData || {};
        const accent = card.accentColor || theme.accentColor;
        const accentHex = toHex6(accent, toHex6(theme.accentColor));
        const fillXml = buildOoxmlSolidFill(el.bgColor || theme.surfaceBg, toHex6(theme.cardBg));
        const bdrClr = parseColorWithAlpha(el.borderColor || theme.surfaceBorder, toHex6(theme.accentColor));
        const lineXml =
          bdrClr.alphaVal === 0
            ? '<a:ln><a:noFill/></a:ln>'
            : `<a:ln w="12700"><a:solidFill><a:srgbClr val="${bdrClr.hex}">${bdrClr.alphaVal !== undefined ? `<a:alpha val="${bdrClr.alphaVal}"/>` : ''}</a:srgbClr></a:solidFill></a:ln>`;
        const fontTitle = (resolveFontFamilyValue(el.fontFamily || theme.fontTitle).split(',')[0] || 'Calibri').replace(/['"]/g, '').trim();
        const fontBody = (resolveFontFamilyValue(el.fontFamily || theme.fontBody).split(',')[0] || 'Calibri').replace(/['"]/g, '').trim();
        const algn = card.align === 'center' ? 'ctr' : 'l';
        const titleHex = toHex6(el.color || theme.titleColor);
        const bodyHex = toHex6(card.variant === 'kpi' ? theme.mutedColor : theme.bodyColor);
        const isPill = card.variant === 'pill';
        const roundAdj = isPill ? '50000' : '8500';

        const cardParas: string[] = [];
        if (card.eyebrow) {
          cardParas.push(
            `<a:p><a:pPr algn="${algn}"/><a:r><a:rPr lang="en-US" sz="950" b="1"><a:solidFill><a:srgbClr val="${accentHex}"/></a:solidFill><a:latin typeface="${escapeXml(fontBody)}"/></a:rPr><a:t>${escapeXml(card.eyebrow.toUpperCase())}</a:t></a:r></a:p>`
          );
        }
        if (card.badge && !isPill) {
          cardParas.push(
            `<a:p><a:pPr algn="${algn}"/><a:r><a:rPr lang="en-US" sz="900" b="1"><a:solidFill><a:srgbClr val="${accentHex}"/></a:solidFill><a:latin typeface="${escapeXml(fontBody)}"/></a:rPr><a:t>${escapeXml(card.badge)}</a:t></a:r></a:p>`
          );
        }
        if (card.value) {
          const valSz = Math.round((el.fontSize || (card.variant === 'kpi' ? 30 : 24)) * 100);
          cardParas.push(
            `<a:p><a:pPr algn="${algn}"/><a:r><a:rPr lang="en-US" sz="${valSz}" b="1"><a:solidFill><a:srgbClr val="${accentHex}"/></a:solidFill><a:latin typeface="${escapeXml(fontTitle)}"/></a:rPr><a:t>${escapeXml(card.value)}</a:t></a:r></a:p>`
          );
        }
        if (card.title) {
          const tSz = card.variant === 'kpi' ? 1300 : card.variant === 'quote' ? 1800 : 1500;
          cardParas.push(
            `<a:p><a:pPr algn="${algn}"/><a:r><a:rPr lang="en-US" sz="${tSz}" b="1"${card.variant === 'quote' ? ' i="1"' : ''}><a:solidFill><a:srgbClr val="${titleHex}"/></a:solidFill><a:latin typeface="${escapeXml(fontTitle)}"/></a:rPr><a:t>${escapeXml(card.title)}</a:t></a:r></a:p>`
          );
        }
        const bodyTxt = card.body || (!card.value && !card.title && !card.eyebrow ? el.content : '');
        if (bodyTxt) {
          bodyTxt.split(/\r?\n/).forEach((line) => {
            cardParas.push(
              `<a:p><a:pPr algn="${algn}"/><a:r><a:rPr lang="en-US" sz="1150"><a:solidFill><a:srgbClr val="${bodyHex}"/></a:solidFill><a:latin typeface="${escapeXml(fontBody)}"/></a:rPr><a:t>${escapeXml(line)}</a:t></a:r></a:p>`
            );
          });
        }
        if (!cardParas.length) {
          cardParas.push(`<a:p><a:endParaRPr lang="en-US" sz="1200"/></a:p>`);
        }

        const isBgPhoto = Boolean(card.imageUrl && card.imageLayout === 'background');
        const isTopPhoto = Boolean(card.imageUrl && card.imageLayout !== 'background');
        const effectiveTitleHex = isBgPhoto ? 'FFFFFF' : titleHex;
        const effectiveBodyHex = isBgPhoto ? 'E2E8F0' : bodyHex;

        // Re-tint title/body paragraphs for dark-scrimmed background photo cards
        const finalCardParas = isBgPhoto
          ? cardParas.map((p) => p.replaceAll(`val="${titleHex}"`, `val="${effectiveTitleHex}"`).replaceAll(`val="${bodyHex}"`, `val="${effectiveBodyHex}"`))
          : cardParas;

        let cardImgRelId: string | null = null;
        if (card.imageUrl && card.imageUrl.startsWith('data:image/')) {
          const mimeMatch = card.imageUrl.match(/^data:image\/([a-zA-Z0-9+.-]+);base64,([\s\S]+)$/);
          if (mimeMatch) {
            const ext = mimeMatch[1] === 'jpeg' ? 'jpg' : mimeMatch[1].replace('+xml', '');
            slideMediaCounter.count++;
            const mediaName = `card-img-${slideMediaCounter.count}.${ext}`;
            mediaFiles.push({ path: `ppt/media/${mediaName}`, base64: mimeMatch[2], ext });
            cardImgRelId = `rId${nextRelId++}`;
            relsForSlide.push(
              `<Relationship Id="${cardImgRelId}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/image" Target="../media/${mediaName}"/>`
            );
          }
        }

        const accentPos = card.accentPosition ?? (card.variant === 'kpi' ? 'top' : card.variant === 'quote' ? 'left' : 'none');
        const lIns = accentPos === 'left' && !cardImgRelId ? 210000 : 150000;
        const tIns = isTopPhoto && cardImgRelId ? Math.round(cy * 0.48) : accentPos === 'top' ? 140000 : isPill ? 45000 : 110000;

        if (cardImgRelId && isBgPhoto) {
          // Full-bleed background photo + dark scrim + text card
          const picId = nextSpId++;
          shapesXml.push(`<p:pic>
            <p:nvPicPr><p:cNvPr id="${picId}" name="Card Photo ${picId}"/><p:cNvPicPr/><p:nvPr/></p:nvPicPr>
            <p:blipFill><a:blip r:embed="${cardImgRelId}"/><a:stretch><a:fillRect/></a:stretch></p:blipFill>
            <p:spPr><a:xfrm${rotAttr}><a:off x="${x}" y="${y}"/><a:ext cx="${cx}" cy="${cy}"/></a:xfrm><a:prstGeom prst="roundRect"><a:avLst><a:gd name="adj" fmla="val ${roundAdj}"/></a:avLst></a:prstGeom></p:spPr>
          </p:pic>`);
          shapesXml.push(`<p:sp>
            <p:nvSpPr><p:cNvPr id="${spId}" name="${shapeName(`Card ${spId}`)}"/><p:cNvSpPr/><p:nvPr/></p:nvSpPr>
            <p:spPr><a:xfrm${rotAttr}><a:off x="${x}" y="${y}"/><a:ext cx="${cx}" cy="${cy}"/></a:xfrm><a:prstGeom prst="roundRect"><a:avLst><a:gd name="adj" fmla="val ${roundAdj}"/></a:avLst></a:prstGeom><a:gradFill><a:gsLst><a:gs pos="0"><a:srgbClr val="070C18"><a:alpha val="25000"/></a:srgbClr></a:gs><a:gs pos="100000"><a:srgbClr val="070C18"><a:alpha val="92000"/></a:srgbClr></a:gs></a:gsLst><a:lin ang="5400000" scaled="1"/></a:gradFill>${lineXml}</p:spPr>
            <p:txBody><a:bodyPr anchor="b" wrap="square" lIns="${lIns}" rIns="150000" tIns="120000" bIns="130000"/><a:lstStyle/>${finalCardParas.join('')}</p:txBody>
          </p:sp>`);
        } else {
          shapesXml.push(`<p:sp>
            <p:nvSpPr><p:cNvPr id="${spId}" name="${shapeName(`Card ${spId}`)}"/><p:cNvSpPr/><p:nvPr/></p:nvSpPr>
            <p:spPr><a:xfrm${rotAttr}><a:off x="${x}" y="${y}"/><a:ext cx="${cx}" cy="${cy}"/></a:xfrm><a:prstGeom prst="roundRect"><a:avLst><a:gd name="adj" fmla="val ${roundAdj}"/></a:avLst></a:prstGeom>${fillXml}${lineXml}</p:spPr>
            <p:txBody><a:bodyPr anchor="${isTopPhoto && cardImgRelId ? 't' : 'ctr'}" wrap="square" lIns="${lIns}" rIns="150000" tIns="${tIns}" bIns="${isPill ? 45000 : 110000}"/><a:lstStyle/>${finalCardParas.join('')}</p:txBody>
          </p:sp>`);

          if (cardImgRelId && isTopPhoto) {
            const picId = nextSpId++;
            const imgCy = Math.round(cy * 0.45);
            shapesXml.push(`<p:pic>
              <p:nvPicPr><p:cNvPr id="${picId}" name="Card Photo ${picId}"/><p:cNvPicPr/><p:nvPr/></p:nvPicPr>
              <p:blipFill><a:blip r:embed="${cardImgRelId}"/><a:stretch><a:fillRect/></a:stretch></p:blipFill>
              <p:spPr><a:xfrm${rotAttr}><a:off x="${x + 12000}" y="${y + 12000}"/><a:ext cx="${Math.max(45000, cx - 24000)}" cy="${imgCy}"/></a:xfrm><a:prstGeom prst="roundRect"><a:avLst><a:gd name="adj" fmla="val 6000"/></a:avLst></a:prstGeom></p:spPr>
            </p:pic>`);
          }
        }

        if ((accentPos === 'top' || accentPos === 'left') && !cardImgRelId) {
          const cornerR = Math.round(Math.min(cx, cy) * (isPill ? 0.5 : 0.085));
          const safeInsetY = Math.max(cornerR + 18000, 115000);
          const safeInsetX = Math.max(cornerR + 18000, 115000);
          const barId = nextSpId++;
          const barX = accentPos === 'top' ? x + safeInsetX : x + 62000;
          const barY = accentPos === 'top' ? y + 18000 : y + safeInsetY;
          const barCx = accentPos === 'top' ? Math.max(45000, cx - 2 * safeInsetX) : 38000;
          const barCy = accentPos === 'top' ? 36000 : Math.max(45000, cy - 2 * safeInsetY);
          shapesXml.push(`<p:sp>
            <p:nvSpPr><p:cNvPr id="${barId}" name="Card Accent ${barId}"/><p:cNvSpPr/><p:nvPr/></p:nvSpPr>
            <p:spPr><a:xfrm><a:off x="${barX}" y="${barY}"/><a:ext cx="${barCx}" cy="${barCy}"/></a:xfrm><a:prstGeom prst="roundRect"><a:avLst><a:gd name="adj" fmla="val 50000"/></a:avLst></a:prstGeom><a:solidFill><a:srgbClr val="${accentHex}"/></a:solidFill><a:ln><a:noFill/></a:ln></p:spPr>
          </p:sp>`);
        }
        return;
      }

      // Visual Chart Export (themed container card + visual OOXML bars & labels)
      if (el.type === 'chart' && el.chartData) {
        const chart = el.chartData;
        const chartBgXml = buildOoxmlSolidFill(chart.bgColor || el.bgColor || theme.chartBg, toHex6(theme.cardBg));
        const chartBdr = parseColorWithAlpha(el.borderColor || theme.surfaceBorder, toHex6(theme.accentColor));
        const chartLineXml = `<a:ln w="12700"><a:solidFill><a:srgbClr val="${chartBdr.hex}">${chartBdr.alphaVal !== undefined ? `<a:alpha val="${chartBdr.alphaVal}"/>` : ''}</a:srgbClr></a:solidFill></a:ln>`;
        const chartTxtHex = toHex6(chart.textColor || theme.chartTextColor);
        const chartMutedHex = toHex6(theme.chartMutedColor);
        const pal = chart.palette?.length ? chart.palette : theme.chartPalette;
        const vals = chart.series?.[0]?.values || [];
        const cats = chart.categories || [];
        const maxV = Math.max(1, ...vals);

        // Container + title
        shapesXml.push(`<p:sp>
          <p:nvSpPr><p:cNvPr id="${spId}" name="Chart Frame ${spId}"/><p:cNvSpPr/><p:nvPr/></p:nvSpPr>
          <p:spPr><a:xfrm><a:off x="${x}" y="${y}"/><a:ext cx="${cx}" cy="${cy}"/></a:xfrm><a:prstGeom prst="roundRect"><a:avLst><a:gd name="adj" fmla="val 6500"/></a:avLst></a:prstGeom>${chartBgXml}${chartLineXml}</p:spPr>
          <p:txBody><a:bodyPr anchor="t" lIns="140000" tIns="110000"/><a:lstStyle/><a:p><a:r><a:rPr lang="en-US" sz="1200" b="1"><a:solidFill><a:srgbClr val="${chartTxtHex}"/></a:solidFill></a:rPr><a:t>${escapeXml(chart.title || 'Chart')}</a:t></a:r></a:p></p:txBody>
        </p:sp>`);

        // Visual bars & category labels inside chart frame
        const count = Math.max(1, vals.length);
        const plotX = x + Math.round(cx * 0.08);
        const plotW = Math.round(cx * 0.84);
        const plotTop = y + Math.round(cy * 0.26);
        const plotH = Math.round(cy * 0.56);
        const slotW = Math.round(plotW / count);
        const barW = Math.min(Math.round(slotW * 0.58), 550000);

        vals.forEach((v, i) => {
          const bh = Math.max(36000, Math.round((Math.max(0, v) / maxV) * plotH));
          const bx = plotX + i * slotW + Math.round((slotW - barW) / 2);
          const by = plotTop + plotH - bh;
          const barClr = toHex6(pal[i % pal.length], toHex6(theme.accentColor));
          const bId = nextSpId++;
          shapesXml.push(`<p:sp>
            <p:nvSpPr><p:cNvPr id="${bId}" name="Bar ${bId}"/><p:cNvSpPr/><p:nvPr/></p:nvSpPr>
            <p:spPr><a:xfrm><a:off x="${bx}" y="${by}"/><a:ext cx="${barW}" cy="${bh}"/></a:xfrm><a:prstGeom prst="roundRect"><a:avLst><a:gd name="adj" fmla="val 12000"/></a:avLst></a:prstGeom><a:solidFill><a:srgbClr val="${barClr}"/></a:solidFill><a:ln><a:noFill/></a:ln></p:spPr>
          </p:sp>`);
          const lblId = nextSpId++;
          shapesXml.push(`<p:sp>
            <p:nvSpPr><p:cNvPr id="${lblId}" name="Bar Value ${lblId}"/><p:cNvSpPr txBox="1"/><p:nvPr/></p:nvSpPr>
            <p:spPr><a:xfrm><a:off x="${plotX + i * slotW}" y="${Math.max(y + 180000, by - 210000)}"/><a:ext cx="${slotW}" cy="200000"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom><a:noFill/></p:spPr>
            <p:txBody><a:bodyPr anchor="b" lIns="0" rIns="0" tIns="0" bIns="0"/><a:lstStyle/><a:p><a:pPr algn="ctr"/><a:r><a:rPr lang="en-US" sz="900" b="1"><a:solidFill><a:srgbClr val="${chartTxtHex}"/></a:solidFill></a:rPr><a:t>${escapeXml(String(v))}</a:t></a:r></a:p></p:txBody>
          </p:sp>`);
          const catId = nextSpId++;
          shapesXml.push(`<p:sp>
            <p:nvSpPr><p:cNvPr id="${catId}" name="Bar Category ${catId}"/><p:cNvSpPr txBox="1"/><p:nvPr/></p:nvSpPr>
            <p:spPr><a:xfrm><a:off x="${plotX + i * slotW}" y="${plotTop + plotH + 30000}"/><a:ext cx="${slotW}" cy="210000"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom><a:noFill/></p:spPr>
            <p:txBody><a:bodyPr anchor="t" lIns="0" rIns="0" tIns="0" bIns="0"/><a:lstStyle/><a:p><a:pPr algn="ctr"/><a:r><a:rPr lang="en-US" sz="900"><a:solidFill><a:srgbClr val="${chartMutedHex}"/></a:solidFill></a:rPr><a:t>${escapeXml((cats[i] || `C${i + 1}`).slice(0, 12))}</a:t></a:r></a:p></p:txBody>
          </p:sp>`);
        });
        return;
      }

      // Text boxes, Titles, Subtitles, Shapes, Equations, Code
      const isShape = el.type === 'shape';
      const prst = isShape ? mapShapeToOoxmlPreset(el.shapeKind) : 'rect';
      const isHollowRing =
        isShape &&
        (el.shapeKind === 'donut_ring' || el.shapeKind === 'dashed_ring' || el.shapeKind === 'arc_segment');
      const fillXml = isHollowRing
        ? '<a:noFill/>'
        : el.bgColor && el.bgColor !== 'transparent'
        ? buildOoxmlSolidFill(el.bgColor, toHex6(theme.accentColor))
        : '<a:noFill/>';
      const dashTag = el.shapeKind === 'dashed_ring' ? '<a:prstDash val="dash"/>' : '';
      const lineXml =
        (el.borderColor && (el.borderWidth ?? 0) > 0) || isHollowRing
          ? `<a:ln w="${Math.round((el.borderWidth || (isHollowRing ? 3 : 1)) * 12700)}">${buildOoxmlSolidFill(el.borderColor || el.bgColor || theme.accentColor, toHex6(theme.accentColor))}${dashTag}</a:ln>`
          : '<a:ln><a:noFill/></a:ln>';

      const fontName = (resolveFontFamilyValue(el.fontFamily || (el.type === 'title' ? theme.fontTitle : theme.fontBody)).split(',')[0] || 'Calibri').replace(/['"]/g, '').trim();
      const fontSz = Math.round((el.fontSize || (el.type === 'title' ? 32 : 16)) * 100);
      const txtHex = toHex6(el.color || (el.type === 'title' ? theme.titleColor : theme.bodyColor));
      const algn = el.textAlign === 'center' ? 'ctr' : el.textAlign === 'right' ? 'r' : el.textAlign === 'justify' ? 'just' : 'l';
      const vAnch = el.verticalAlign === 'middle' ? 'ctr' : el.verticalAlign === 'bottom' ? 'b' : 't';

      const bodyText =
        el.type === 'equation'
          ? formatMathExpression(el.content || '')
          : el.content || '';

      const paras = bodyText
        .split(/\r?\n/)
        .map(
          (line) =>
            `<a:p><a:pPr algn="${algn}"/><a:r><a:rPr lang="en-US" sz="${fontSz}"${el.bold ? ' b="1"' : ''}${el.italic ? ' i="1"' : ''}${el.underline ? ' u="sng"' : ''}${el.strikethrough ? ' strike="sngStrike"' : ''}><a:solidFill><a:srgbClr val="${txtHex}"/></a:solidFill><a:latin typeface="${escapeXml(fontName)}"/></a:rPr><a:t>${escapeXml(line)}</a:t></a:r></a:p>`
        )
        .join('');

      shapesXml.push(`<p:sp>
        <p:nvSpPr><p:cNvPr id="${spId}" name="${shapeName(`Object ${spId}`)}">${jumpLinkXml}</p:cNvPr><p:cNvSpPr${isShape ? '' : ' txBox="1"'}/><p:nvPr/></p:nvSpPr>
        <p:spPr><a:xfrm${rotAttr}><a:off x="${x}" y="${y}"/><a:ext cx="${cx}" cy="${cy}"/></a:xfrm><a:prstGeom prst="${prst}"><a:avLst/></a:prstGeom>${fillXml}${lineXml}</p:spPr>
        <p:txBody><a:bodyPr anchor="${vAnch}" wrap="square" lIns="${el.padding === 0 ? 0 : 91440}" rIns="${el.padding === 0 ? 0 : 91440}" tIns="45720" bIns="45720"/><a:lstStyle/>${paras}</p:txBody>
      </p:sp>`);
    });

    // Slide Background (image data URI, CSS gradient, or solid theme fill)
    const bgGradXml = buildOoxmlGradFillFromCss(slide.bgGradient || theme.bgGradient);
    let bgXml = bgGradXml
      ? `<p:bg><p:bgPr>${bgGradXml}<a:effectLst/></p:bgPr></p:bg>`
      : `<p:bg><p:bgPr><a:solidFill><a:srgbClr val="${bgHex}"/></a:solidFill><a:effectLst/></p:bgPr></p:bg>`;
    if (slide.bgImage?.startsWith('data:image/')) {
      const m = slide.bgImage.match(/^data:image\/([a-zA-Z0-9+.-]+);base64,([\s\S]+)$/);
      if (m) {
        const ext = m[1] === 'jpeg' ? 'jpg' : m[1].replace('+xml', '');
        slideMediaCounter.count++;
        const mFile = `media/image${slideMediaCounter.count}.${ext}`;
        mediaFiles.push({ path: `ppt/${mFile}`, base64: m[2], ext });
        const bgRelId = `rId${nextRelId++}`;
        relsForSlide.push(
          `<Relationship Id="${bgRelId}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/image" Target="../${mFile}"/>`
        );
        bgXml = `<p:bg><p:bgPr><a:blipFill dpi="0" rotWithShape="1"><a:blip r:embed="${bgRelId}"/><a:stretch><a:fillRect/></a:stretch></a:blipFill><a:effectLst/></p:bgPr></p:bg>`;
      }
    }

    // Optional slide footer textbox when set
    if (slide.footerText?.trim()) {
      const ftrId = nextSpId++;
      const ftrClr = toHex6(doc.slideNumberConfig?.color || theme.mutedColor);
      shapesXml.push(`<p:sp>
        <p:nvSpPr><p:cNvPr id="${ftrId}" name="Footer"/><p:cNvSpPr txBox="1"/><p:nvPr/></p:nvSpPr>
        <p:spPr><a:xfrm><a:off x="${Math.round(0.05 * dims.cx)}" y="${Math.round(0.92 * dims.cy)}"/><a:ext cx="${Math.round(0.55 * dims.cx)}" cy="${Math.round(0.05 * dims.cy)}"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom><a:noFill/></p:spPr>
        <p:txBody><a:bodyPr/><a:lstStyle/><a:p><a:pPr algn="l"/><a:r><a:rPr lang="en-US" sz="950"><a:solidFill><a:srgbClr val="${ftrClr}"/></a:solidFill></a:rPr><a:t>${escapeXml(slide.footerText)}</a:t></a:r></a:p></p:txBody>
      </p:sp>`);
    }

    // Optional slide number textbox when explicitly enabled
    if (shouldShowSlideNumber(doc, slide, sIdx)) {
      const numLabel = formatSlideNumberLabel(doc, sIdx);
      const pos = doc.slideNumberConfig?.position || 'bottom-right';
      const numX = pos.includes('left') ? Math.round(0.03 * dims.cx) : pos.includes('center') ? Math.round(0.42 * dims.cx) : Math.round(0.84 * dims.cx);
      const numY = pos.startsWith('top') ? Math.round(0.03 * dims.cy) : Math.round(0.92 * dims.cy);
      const numClr = toHex6(doc.slideNumberConfig?.color || theme.mutedColor);
      const numSz = Math.round((doc.slideNumberConfig?.fontSize || 11) * 100);
      const numId = nextSpId++;
      shapesXml.push(`<p:sp>
        <p:nvSpPr><p:cNvPr id="${numId}" name="Slide Number"/><p:cNvSpPr txBox="1"/><p:nvPr/></p:nvSpPr>
        <p:spPr><a:xfrm><a:off x="${numX}" y="${numY}"/><a:ext cx="${Math.round(0.13 * dims.cx)}" cy="${Math.round(0.05 * dims.cy)}"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom><a:noFill/></p:spPr>
        <p:txBody><a:bodyPr/><a:lstStyle/><a:p><a:pPr algn="${pos.includes('left') ? 'l' : pos.includes('center') ? 'ctr' : 'r'}"/><a:r><a:rPr lang="en-US" sz="${numSz}"><a:solidFill><a:srgbClr val="${numClr}"/></a:solidFill></a:rPr><a:t>${escapeXml(numLabel)}</a:t></a:r></a:p></p:txBody>
      </p:sp>`);
    }

    slideRels.push(relsForSlide);
    const transXml = mapTransitionTag(slide);
    const timingXml = buildOoxmlTimingXml(animBindings);

    const slideXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<p:sld xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main"${slide.hidden ? ' show="0"' : ''}>
  <p:cSld>
    ${bgXml}
    <p:spTree>
      <p:nvGrpSpPr><p:cNvPr id="1" name=""/><p:cNvGrpSpPr/><p:nvPr/></p:nvGrpSpPr>
      <p:grpSpPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="0" cy="0"/><a:chOff x="0" y="0"/><a:chExt cx="0" cy="0"/></a:xfrm></p:grpSpPr>
      ${shapesXml.join('\n')}
    </p:spTree>
  </p:cSld>
  <p:clrMapOvr><a:masterClrMapping/></p:clrMapOvr>
  ${transXml}
  ${timingXml}
</p:sld>`;

    zip.file(`ppt/slides/slide${sIdx + 1}.xml`, slideXml);
    zip.file(
      `ppt/slides/_rels/slide${sIdx + 1}.xml.rels`,
      `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${relsForSlide.join('')}</Relationships>`
    );
  });

  // Media assets
  for (const mf of mediaFiles) {
    zip.file(mf.path, mf.base64, { base64: true });
  }

  // Master, Layout, Theme
  zip.file(
    'ppt/theme/theme1.xml',
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<a:theme xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" name="Docium Theme">
  <a:themeElements>
    <a:clrScheme name="Docium">
      <a:dk1><a:srgbClr val="171C19"/></a:dk1><a:lt1><a:srgbClr val="FFFFFF"/></a:lt1>
      <a:dk2><a:srgbClr val="245C45"/></a:dk2><a:lt2><a:srgbClr val="EAF2ED"/></a:lt2>
      <a:accent1><a:srgbClr val="245C45"/></a:accent1><a:accent2><a:srgbClr val="398568"/></a:accent2>
      <a:accent3><a:srgbClr val="2563EB"/></a:accent3><a:accent4><a:srgbClr val="D97706"/></a:accent4>
      <a:accent5><a:srgbClr val="7C3AED"/></a:accent5><a:accent6><a:srgbClr val="0D9488"/></a:accent6>
      <a:hlink><a:srgbClr val="2563EB"/></a:hlink><a:folHlink><a:srgbClr val="7C3AED"/></a:folHlink>
    </a:clrScheme>
    <a:fontScheme name="Office"><a:majorFont><a:latin typeface="Calibri"/></a:majorFont><a:minorFont><a:latin typeface="Calibri"/></a:minorFont></a:fontScheme>
    <a:fmtScheme name="Office"><a:fillStyleLst><a:solidFill><a:schemeClr val="phClr"/></a:solidFill></a:fillStyleLst><a:lnStyleLst><a:ln w="9525"><a:solidFill><a:schemeClr val="phClr"/></a:solidFill></a:ln></a:lnStyleLst><a:effectStyleLst><a:effectStyle><a:effectLst/></a:effectStyle></a:effectStyleLst><a:bgFillStyleLst><a:solidFill><a:schemeClr val="phClr"/></a:solidFill></a:bgFillStyleLst></a:fmtScheme>
  </a:themeElements>
</a:theme>`
  );

  zip.file(
    'ppt/slideLayouts/slideLayout1.xml',
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<p:sldLayout xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main" type="blank" preserve="1">
  <p:cSld name="Blank"><p:spTree><p:nvGrpSpPr><p:cNvPr id="1" name=""/><p:cNvGrpSpPr/><p:nvPr/></p:nvGrpSpPr><p:grpSpPr/></p:spTree></p:cSld>
  <p:clrMapOvr><a:masterClrMapping/></p:clrMapOvr>
</p:sldLayout>`
  );
  zip.file(
    'ppt/slideLayouts/_rels/slideLayout1.xml.rels',
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/slideMaster" Target="../slideMasters/slideMaster1.xml"/></Relationships>`
  );

  zip.file(
    'ppt/slideMasters/slideMaster1.xml',
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<p:sldMaster xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main">
  <p:cSld><p:bg><p:bgRef idx="1001"><a:schemeClr val="bg1"/></p:bgRef></p:bg><p:spTree><p:nvGrpSpPr><p:cNvPr id="1" name=""/><p:cNvGrpSpPr/><p:nvPr/></p:nvGrpSpPr><p:grpSpPr/></p:spTree></p:cSld>
  <p:clrMap bg1="lt1" tx1="dk1" bg2="lt2" tx2="dk2" accent1="accent1" accent2="accent2" accent3="accent3" accent4="accent4" accent5="accent5" accent6="accent6" hlink="hlink" folHlink="folHlink"/>
  <p:sldLayoutIdLst><p:sldLayoutId id="2147483649" r:id="rId1"/></p:sldLayoutIdLst>
</p:sldMaster>`
  );
  zip.file(
    'ppt/slideMasters/_rels/slideMaster1.xml.rels',
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/slideLayout" Target="../slideLayouts/slideLayout1.xml"/><Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/theme" Target="../theme/theme1.xml"/></Relationships>`
  );

  // presentation.xml & rels
  const sldIdsXml = doc.slides
    .map((_, idx) => `<p:sldId id="${256 + idx}" r:id="rId${idx + 2}"/>`)
    .join('');
  zip.file(
    'ppt/presentation.xml',
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<p:presentation xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main">
  <p:sldMasterIdLst><p:sldMasterId id="2147483648" r:id="rId1"/></p:sldMasterIdLst>
  <p:sldIdLst>${sldIdsXml}</p:sldIdLst>
  <p:sldSz cx="${dims.cx}" cy="${dims.cy}" type="${dims.type}"/>
  <p:notesSz cx="6858000" cy="9144000"/>
</p:presentation>`
  );

  const presRels = [
    `<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/slideMaster" Target="slideMasters/slideMaster1.xml"/>`,
    ...doc.slides.map(
      (_, idx) =>
        `<Relationship Id="rId${idx + 2}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/slide" Target="slides/slide${idx + 1}.xml"/>`
    ),
  ];
  zip.file(
    'ppt/_rels/presentation.xml.rels',
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${presRels.join('')}</Relationships>`
  );

  const mediaExts = Array.from(new Set(mediaFiles.map((m) => m.ext)));
  const mediaDefaults = mediaExts
    .map((ext) => `<Default Extension="${ext}" ContentType="${mediaMimeForExt(ext)}"/>`)
    .join('');

  zip.file(
    '[Content_Types].xml',
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
  <Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
  <Default Extension="xml" ContentType="application/xml"/>
  ${mediaDefaults}
  <Override PartName="/ppt/presentation.xml" ContentType="application/vnd.openxmlformats-officedocument.presentationml.presentation.main+xml"/>
  <Override PartName="/ppt/slideMasters/slideMaster1.xml" ContentType="application/vnd.openxmlformats-officedocument.presentationml.slideMaster+xml"/>
  <Override PartName="/ppt/slideLayouts/slideLayout1.xml" ContentType="application/vnd.openxmlformats-officedocument.presentationml.slideLayout+xml"/>
  <Override PartName="/ppt/theme/theme1.xml" ContentType="application/vnd.openxmlformats-officedocument.theme+xml"/>
  ${doc.slides
    .map(
      (sl, idx) =>
        `<Override PartName="/ppt/slides/slide${idx + 1}.xml" ContentType="application/vnd.openxmlformats-officedocument.presentationml.slide+xml"/>` +
        (sl.notes?.trim()
          ? `<Override PartName="/ppt/notesSlides/notesSlide${idx + 1}.xml" ContentType="application/vnd.openxmlformats-officedocument.presentationml.notesSlide+xml"/>`
          : '')
    )
    .join('')}
</Types>`
  );

  zip.file(
    '_rels/.rels',
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="ppt/presentation.xml"/></Relationships>`
  );

  return zip.generateAsync({
    type: 'blob',
    mimeType: 'application/vnd.openxmlformats-officedocument.presentationml.presentation',
  });
}

/**
 * Pure-JS PowerPoint (.pptx) Importer via JSZip.
 */
export async function importPptxFile(file: File): Promise<{ slides: SlidePage[]; title?: string }> {
  const ext = file.name.split('.').pop()?.toLowerCase() || '';
  if (ext !== 'pptx' && ext !== 'ppsx') {
    throw new Error(`Unsupported presentation format ".${ext}". Please select a .pptx file.`);
  }

  const JSZip = (await import('jszip')).default;
  const zip = await JSZip.loadAsync(await file.arrayBuffer());
  const baseTitle = file.name.replace(/\.[^.]+$/, '');

  const presXml = (await zip.file('ppt/presentation.xml')?.async('string')) || '';
  const cxMatch = presXml.match(/<p:sldSz[^>]*cx="(\d+)"[^>]*cy="(\d+)"/);
  const presCx = cxMatch ? Number(cxMatch[1]) : 12192000;
  const presCy = cxMatch ? Number(cxMatch[2]) : 6858000;

  const slidePaths = Object.keys(zip.files)
    .filter((p) => /^ppt\/slides\/slide\d+\.xml$/i.test(p))
    .sort((a, b) => {
      const na = parseInt(a.match(/slide(\d+)\.xml/i)?.[1] || '0', 10);
      const nb = parseInt(b.match(/slide(\d+)\.xml/i)?.[1] || '0', 10);
      return na - nb;
    });

  if (slidePaths.length === 0) {
    throw new Error('No readable slides found in this PPTX package.');
  }

  const importedSlides: SlidePage[] = [];
  for (let i = 0; i < slidePaths.length; i++) {
    const sXml = (await zip.file(slidePaths[i])?.async('string')) || '';
    const bgHex = sXml.match(/<p:bg>[\s\S]*?<a:srgbClr\s+val="([0-9A-Fa-f]{6})"/)?.[1];
    const elements: SlideElement[] = [];

    const spMatches = sXml.match(/<p:sp\b[\s\S]*?<\/p:sp>/g) || [];
    spMatches.forEach((sp, spIdx) => {
      const texts = Array.from(sp.matchAll(/<a:p\b[\s\S]*?<\/a:p>/g)).map((pm) => {
        const ts = Array.from(pm[0].matchAll(/<a:t>([\s\S]*?)<\/a:t>/g)).map((m) => unescapeXml(m[1]));
        return ts.join('');
      });
      const content = texts.filter((t) => t !== undefined).join('\n').trim();
      const offM = sp.match(/<a:off\s+x="(-?\d+)"\s+y="(-?\d+)"/);
      const extM = sp.match(/<a:ext\s+cx="(\d+)"\s+cy="(\d+)"/);
      const szM = sp.match(/\bsz="(\d+)"/);
      const clrM = sp.match(/<a:rPr[\s\S]*?<a:srgbClr\s+val="([0-9A-Fa-f]{6})"/);
      const fillM = sp.match(/<p:spPr>[\s\S]*?<a:solidFill>\s*<a:srgbClr\s+val="([0-9A-Fa-f]{6})"/);

      const xPct = offM ? Math.max(0, Math.min(92, Math.round((Number(offM[1]) / presCx) * 100))) : 8;
      const yPct = offM ? Math.max(0, Math.min(90, Math.round((Number(offM[2]) / presCy) * 100))) : spIdx === 0 ? 10 : 28;
      const wPct = extM ? Math.max(10, Math.min(95, Math.round((Number(extM[1]) / presCx) * 100))) : 84;
      const hPct = extM ? Math.max(6, Math.min(85, Math.round((Number(extM[2]) / presCy) * 100))) : spIdx === 0 ? 16 : 45;
      const fontPt = szM ? Math.max(10, Math.min(72, Math.round(Number(szM[1]) / 100))) : spIdx === 0 ? 32 : 16;
      const isTitlePlaceholder = /type="(?:title|ctrTitle)"/i.test(sp) || (spIdx === 0 && fontPt >= 24);

      if (!content && !fillM) return;

      elements.push({
        id: `el-imp-${Date.now()}-${i}-${spIdx}`,
        type: isTitlePlaceholder ? 'title' : !content && fillM ? 'shape' : 'text',
        content,
        x: xPct,
        y: yPct,
        width: wPct,
        height: hPct,
        fontSize: fontPt,
        bold: isTitlePlaceholder || /\bb="1"/.test(sp),
        color: clrM ? `#${clrM[1]}` : '#171C19',
        bgColor: fillM ? `#${fillM[1]}` : undefined,
      });
    });

    const slideTitle =
      elements.find((e) => e.type === 'title')?.content.split('\n')[0]?.slice(0, 48) || `Slide ${i + 1}`;
    const notesPath = slidePaths[i].replace('ppt/slides/slide', 'ppt/notesSlides/notesSlide');
    const notesXml = (await zip.file(notesPath)?.async('string')) || '';
    const notesText = Array.from(notesXml.matchAll(/<a:t>([\s\S]*?)<\/a:t>/g))
      .map((m) => unescapeXml(m[1]))
      .join(' ')
      .trim();

    importedSlides.push({
      id: `slide-imp-${Date.now()}-${i}`,
      title: slideTitle,
      notes: notesText || undefined,
      bgColor: bgHex ? `#${bgHex}` : '#FFFFFF',
      elements,
      transition: { type: 'fade', durationMs: 450, advanceOnClick: true },
    });
  }

  return { slides: importedSlides, title: baseTitle };
}

function renderShapeSvgMarkup(el: SlideElement, accentFallback: string): string {
  const fill = el.bgColor || accentFallback;
  const stroke = el.borderColor || 'transparent';
  const sw = el.borderWidth || 0;
  const kind = el.shapeKind || 'rectangle';
  let inner = `<rect x="2" y="2" width="96" height="96" fill="${escapeXml(fill)}" stroke="${escapeXml(stroke)}" stroke-width="${sw}"/>`;
  if (kind === 'rounded_rect' || kind === 'badge') {
    inner = `<rect x="2" y="2" width="96" height="96" rx="${kind === 'badge' ? 46 : 14}" fill="${escapeXml(fill)}" stroke="${escapeXml(stroke)}" stroke-width="${sw}"/>`;
  } else if (kind === 'ellipse') {
    inner = `<ellipse cx="50" cy="50" rx="48" ry="48" fill="${escapeXml(fill)}" stroke="${escapeXml(stroke)}" stroke-width="${sw}"/>`;
  } else if (kind === 'line') {
    inner = `<line x1="2" y1="50" x2="98" y2="50" stroke="${escapeXml(el.borderColor || fill)}" stroke-width="${Math.max(4, sw * 2)}" stroke-linecap="round"/>`;
  } else if (kind === 'line_arrow') {
    const clr = escapeXml(el.borderColor || fill);
    inner = `<line x1="2" y1="50" x2="84" y2="50" stroke="${clr}" stroke-width="${Math.max(4, sw * 2)}" stroke-linecap="round"/><polygon points="80,35 98,50 80,65" fill="${clr}"/>`;
  } else if (kind === 'arrow_right') {
    inner = `<polygon points="3,30 62,30 62,10 97,50 62,90 62,70 3,70" fill="${escapeXml(fill)}" stroke="${escapeXml(stroke)}" stroke-width="${sw}"/>`;
  } else if (kind === 'triangle') {
    inner = `<polygon points="50,3 97,95 3,95" fill="${escapeXml(fill)}" stroke="${escapeXml(stroke)}" stroke-width="${sw}"/>`;
  } else if (kind === 'diamond' || kind === 'decision') {
    inner = `<polygon points="50,2 98,50 50,98 2,50" fill="${escapeXml(fill)}" stroke="${escapeXml(stroke)}" stroke-width="${sw}"/>`;
  } else if (kind === 'donut_ring') {
    const ringClr = escapeXml(el.borderColor || fill);
    inner = `<circle cx="50" cy="50" r="45" fill="none" stroke="${ringClr}" stroke-width="${Math.min(2.4, Math.max(1.2, sw * 0.7))}"/><circle cx="50" cy="50" r="38.5" fill="none" stroke="${ringClr}" stroke-width="0.65" stroke-opacity="0.4"/>`;
  } else if (kind === 'dashed_ring') {
    const ringClr = escapeXml(el.borderColor || fill);
    inner = `<circle cx="50" cy="50" r="44.5" fill="none" stroke="${ringClr}" stroke-width="${Math.min(2.0, Math.max(1.1, sw * 0.65))}" stroke-dasharray="5.5 4.5" stroke-linecap="round"/>`;
  } else if (kind === 'arc_segment') {
    const ringClr = escapeXml(el.borderColor || fill);
    inner = `<path d="M 50 5 A 45 45 0 0 1 95 50" fill="none" stroke="${ringClr}" stroke-width="${Math.min(3.2, Math.max(1.8, sw * 0.85))}" stroke-linecap="round"/><path d="M 50 95 A 45 45 0 0 1 5 50" fill="none" stroke="${ringClr}" stroke-width="${Math.min(1.8, Math.max(1.0, sw * 0.5))}" stroke-opacity="0.45" stroke-linecap="round"/>`;
  } else if (kind === 'diagonal_band') {
    inner = `<polygon points="14,0 100,0 86,100 0,100" fill="${escapeXml(fill)}" stroke="${escapeXml(stroke)}" stroke-width="${sw}"/>`;
  }
  const keepCirc = kind === 'donut_ring' || kind === 'dashed_ring' || kind === 'arc_segment';
  const textOverlay = el.content
    ? `<div style="position:absolute;inset:8px;display:flex;align-items:center;justify-content:center;color:${escapeXml(el.color || '#FFFFFF')};font-size:${el.fontSize || 15}px;font-weight:${el.bold ? 700 : 500};text-align:${el.textAlign || 'center'};white-space:pre-wrap;line-height:1.3">${escapeXml(el.content)}</div>`
    : '';
  return `<div style="position:relative;width:100%;height:100%"><svg viewBox="0 0 100 100" preserveAspectRatio="${keepCirc ? 'xMidYMid meet' : 'none'}" style="width:100%;height:100%;display:block">${inner}</svg>${textOverlay}</div>`;
}

function renderChartSvgMarkup(el: SlideElement, theme: ReturnType<typeof getThemeDefinition>): string {
  const chart = el.chartData!;
  const pal = chart.palette?.length ? chart.palette : theme.chartPalette;
  const series = chart.series?.[0] || { name: 'Data', values: [25, 50, 75, 100], color: pal[0] };
  const cats = chart.categories || [];
  const vals = series.values || [];
  const maxVal = Math.max(1, ...vals);
  const titleClr = chart.textColor || theme.chartTextColor;
  const mutedClr = theme.chartMutedColor;
  const gridClr = chart.gridColor || theme.chartGridColor;
  const bg = chart.bgColor || el.bgColor || theme.chartBg;
  const accent = series.color || pal[0];

  let svgBody = '';
  if (chart.chartType === 'pie') {
    const total = vals.reduce((a, b) => a + Math.max(0, b), 0) || 1;
    let acc = -Math.PI / 2;
    const slices = vals
      .map((v, i) => {
        const slice = (Math.max(0, v) / total) * Math.PI * 2;
        const x1 = 60 + 44 * Math.cos(acc);
        const y1 = 60 + 44 * Math.sin(acc);
        acc += slice;
        const x2 = 60 + 44 * Math.cos(acc);
        const y2 = 60 + 44 * Math.sin(acc);
        const large = slice > Math.PI ? 1 : 0;
        const c = pal[i % pal.length];
        return `<path d="M60,60 L${x1},${y1} A44,44 0 ${large},1 ${x2},${y2} Z" fill="${c}"/><rect x="118" y="${16 + i * 18}" width="9" height="9" rx="2.5" fill="${c}"/><text x="132" y="${24 + i * 18}" font-size="9.5" fill="${titleClr}">${escapeXml((cats[i] || `S${i + 1}`).slice(0, 12))}: ${v}</text>`;
      })
      .join('');
    svgBody = `<svg viewBox="0 0 230 120" style="width:100%;height:100%">${slices}</svg>`;
  } else if (chart.chartType === 'line' || chart.chartType === 'area') {
    const grids = [25, 52, 79, 105]
      .map((gy) => `<line x1="26" y1="${gy}" x2="248" y2="${gy}" stroke="${gridClr}" stroke-width="0.9"${gy === 105 ? '' : ' stroke-dasharray="3 3"'}/>`)
      .join('');
    const pts = vals.map((v, i) => ({
      x: 36 + (vals.length <= 1 ? 100 : (i / (vals.length - 1)) * 200),
      y: 100 - (Math.max(0, v) / maxVal) * 78,
      v,
      label: cats[i] || `${i + 1}`,
    }));
    const poly = pts.map((p) => `${p.x},${p.y}`).join(' ');
    const area = chart.chartType === 'area' ? `<polygon points="${pts[0]?.x || 36},105 ${poly} ${pts[pts.length - 1]?.x || 236},105" fill="${accent}" fill-opacity="0.20"/>` : '';
    const dots = pts
      .map(
        (p) =>
          `<circle cx="${p.x}" cy="${p.y}" r="3.5" fill="${accent}"/><text x="${p.x}" y="${p.y - 7}" font-size="8.5" font-weight="600" text-anchor="middle" fill="${titleClr}">${p.v}</text><text x="${p.x}" y="121" font-size="8.5" text-anchor="middle" fill="${mutedClr}">${escapeXml(p.label.slice(0, 10))}</text>`
      )
      .join('');
    svgBody = `<svg viewBox="0 0 260 132" style="width:100%;height:100%">${grids}${area}<polyline fill="none" stroke="${accent}" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" points="${poly}"/>${dots}</svg>`;
  } else {
    const grids = [25, 52, 79, 105]
      .map((gy) => `<line x1="22" y1="${gy}" x2="250" y2="${gy}" stroke="${gridClr}" stroke-width="0.9"${gy === 105 ? '' : ' stroke-dasharray="3 3"'}/>`)
      .join('');
    const bars = vals
      .map((v, i) => {
        const slotW = 220 / Math.max(1, vals.length);
        const bw = Math.min(34, slotW * 0.56);
        const bx = 26 + i * slotW + (slotW - bw) / 2;
        const bh = Math.max(4, (Math.max(0, v) / maxVal) * 78);
        const by = 105 - bh;
        return `<rect x="${bx}" y="${by}" width="${bw}" height="${bh}" rx="4" fill="${pal[i % pal.length]}"/><text x="${bx + bw / 2}" y="${by - 5}" font-size="8.5" font-weight="700" text-anchor="middle" fill="${titleClr}">${v}</text><text x="${bx + bw / 2}" y="121" font-size="8.5" text-anchor="middle" fill="${mutedClr}">${escapeXml((cats[i] || `C${i + 1}`).slice(0, 10))}</text>`;
      })
      .join('');
    svgBody = `<svg viewBox="0 0 260 132" style="width:100%;height:100%">${grids}${bars}</svg>`;
  }

  return `<div style="width:100%;height:100%;box-sizing:border-box;background:${bg};border:1px solid ${el.borderColor || theme.surfaceBorder};border-radius:${el.borderRadius ?? 12}px;padding:12px;display:flex;flex-direction:column;overflow:hidden">${
    chart.title ? `<div style="color:${titleClr};font-size:12px;font-weight:700;margin-bottom:6px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis">${escapeXml(chart.title)}</div>` : ''
  }<div style="flex:1;min-height:0">${svgBody}</div></div>`;
}

/**
 * Shared pixel-accurate canonical HTML slide renderer (960x540 for 16:9, 800x600 for 4:3, 960x600 for 16:10).
 * Guarantees identical visual fidelity across HTML export, direct PDF download, and browser Print.
 */
function renderSlideCanvasHtml(doc: PresentationItem, slide: SlidePage, idx: number): {
  html: string;
  widthPx: number;
  heightPx: number;
} {
  const widthPx = doc.aspectRatio === '4:3' ? 800 : 960;
  const heightPx = doc.aspectRatio === '4:3' ? 600 : doc.aspectRatio === '16:10' ? 600 : 540;
  const t = getThemeDefinition(slide.theme || doc.theme);
  const bg = slide.bgGradient || slide.bgColor || t.bgGradient || t.bgColor;

  // Omit hidden elements and invisible opacity-0 Morph staging ghosts from static PDF/Print/HTML output
  const sorted = [...slide.elements]
    .filter((e) => !e.hidden && e.opacity !== 0)
    .sort((a, b) => (a.zIndex ?? 2) - (b.zIndex ?? 2));

  const elsHtml = sorted
    .map((el) => {
      const posStyle = [
        'position:absolute',
        `left:${el.x}%`,
        `top:${el.y}%`,
        `width:${el.width}%`,
        `height:${el.height}%`,
        `z-index:${el.zIndex ?? 2}`,
        el.rotation ? `transform:rotate(${el.rotation}deg)` : '',
        'box-sizing:border-box',
      ]
        .filter(Boolean)
        .join(';');

      if (el.type === 'shape') {
        return `<div style="${posStyle}">${renderShapeSvgMarkup(el, t.accentColor)}</div>`;
      }

      if (el.type === 'image' && el.content) {
        const clipCss = getClipShapeCss(el.clipShape, el.borderRadius);
        const objPos = `${el.imageOffsetX ?? 50}% ${el.imageOffsetY ?? 50}%`;
        const zoomCss = el.imageZoom && el.imageZoom !== 1 ? `transform:scale(${el.imageZoom});` : '';
        return `<div style="${posStyle};${clipCss};overflow:hidden"><img src="${escapeXml(el.content)}" alt="${escapeXml(el.imageAlt || '')}" style="width:100%;height:100%;display:block;object-fit:${el.imageFit || 'cover'};object-position:${objPos};${zoomCss}"/></div>`;
      }

      if (el.type === 'video' || el.type === 'audio') {
        const media = el.mediaData || {
          kind: el.type === 'audio' ? ('audio' as const) : ('video' as const),
          src: el.content || '',
          title: el.type === 'audio' ? 'Audio Track' : 'Video Clip',
        };
        if (media.kind === 'audio' || el.type === 'audio') {
          return `<div style="${posStyle};background:${el.bgColor || t.surfaceBg};border:1px solid ${el.borderColor || t.surfaceBorder};border-radius:${el.borderRadius ?? 14}px;padding:12px 16px;display:flex;align-items:center;gap:12px;overflow:hidden;font-family:${cssSafeFont(t.fontBody)}"><div style="width:40px;height:40px;border-radius:10px;background:${t.accentSoft};display:flex;align-items:center;justify-content:center;flex-shrink:0"><svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="${t.accentColor}" stroke-width="2"><polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"/><path d="M15.54 8.46a5 5 0 0 1 0 7.07"/><path d="M19.07 4.93a10 10 0 0 1 0 14.14"/></svg></div><div style="flex:1;min-width:0"><div style="display:flex;align-items:center;justify-content:space-between;gap:8px"><div style="font-size:13px;font-weight:700;color:${el.color || t.titleColor};white-space:nowrap;overflow:hidden;text-overflow:ellipsis">${escapeXml(media.title || 'Audio Narration')}</div><span style="background:${t.accentSoft};color:${t.accentColor};font-size:9px;font-weight:700;padding:2px 6px;border-radius:4px">AUDIO</span></div><div style="margin-top:6px;height:4px;border-radius:999px;background:${t.surfaceBorder};overflow:hidden"><div style="width:38%;height:100%;background:${t.accentColor}"></div></div></div></div>`;
        }
        const poster = media.posterUrl || extractYouTubeThumb(media.src);
        const clipCss = getClipShapeCss(el.clipShape, el.borderRadius ?? 14);
        const posterImg = poster
          ? `<img src="${escapeXml(poster)}" style="position:absolute;inset:0;width:100%;height:100%;object-fit:cover;opacity:0.78"/>`
          : '';
        const srcHint = media.src && /^https?:\/\//i.test(media.src) ? media.src.slice(0, 62) : 'Embedded Video';
        return `<div style="${posStyle};${clipCss};background:linear-gradient(135deg,#0f172a 0%,#1e293b 100%);border:1px solid ${el.borderColor || t.surfaceBorder};overflow:hidden;display:flex;align-items:center;justify-content:center;font-family:${cssSafeFont(t.fontBody)}">${posterImg}<div style="position:absolute;inset:0;background:linear-gradient(180deg,rgba(9,13,22,0.22) 0%,rgba(9,13,22,0.72) 100%)"></div><div style="position:relative;z-index:2;display:flex;flex-direction:column;align-items:center;gap:8px;padding:12px;text-align:center;color:#FFFFFF"><div style="width:52px;height:52px;border-radius:9999px;background:rgba(0,0,0,0.62);border:2px solid rgba(255,255,255,0.45);display:flex;align-items:center;justify-content:center"><svg width="22" height="22" viewBox="0 0 24 24" fill="#FFFFFF"><polygon points="7 4 20 12 7 20 7 4"/></svg></div><div style="font-size:13px;font-weight:700;max-width:90%;white-space:nowrap;overflow:hidden;text-overflow:ellipsis">${escapeXml(media.title || 'Video Clip')}</div><div style="font-size:10px;color:#CBD5E1;background:rgba(0,0,0,0.45);padding:2px 8px;border-radius:999px">VIDEO • ${escapeXml(srcHint)}</div></div></div>`;
      }

      if (el.type === 'chart' && el.chartData) {
        return `<div style="${posStyle}">${renderChartSvgMarkup(el, t)}</div>`;
      }

      if (el.type === 'table' && el.tableData) {
        const bdr = el.tableData.borderColor || t.tableBorder;
        const rowsHtml = el.tableData.rows
          .map(
            (r, ri) =>
              `<tr>${r
                .map((c) => {
                  const isHdr = ri === 0 && el.tableData?.headerRow !== false;
                  const bgC = isHdr
                    ? el.tableData?.accentColor || t.tableHeaderBg
                    : ri % 2 === 1
                    ? el.tableData?.altRowBg || t.tableRowAltBg
                    : el.tableData?.rowBg || t.tableRowBg;
                  const txtC = isHdr
                    ? el.tableData?.headerTextColor || t.tableHeaderText
                    : el.tableData?.textColor || t.tableText;
                  return `<td style="border:1px solid ${bdr};padding:6px 10px;background:${bgC};color:${txtC};${isHdr ? 'font-weight:700' : ''}">${escapeXml(c)}</td>`;
                })
                .join('')}</tr>`
          )
          .join('');
        return `<div style="${posStyle};border:1px solid ${bdr};border-radius:${el.borderRadius ?? 10}px;overflow:hidden"><table style="width:100%;height:100%;border-collapse:collapse;font-size:12px;font-family:${cssSafeFont(t.fontBody)}">${rowsHtml}</table></div>`;
      }

      if (el.type === 'card') {
        const card = el.cardData || {};
        const accent = card.accentColor || t.accentColor;
        const accentPos = card.accentPosition ?? (card.variant === 'kpi' ? 'top' : card.variant === 'quote' ? 'left' : 'none');
        const isPill = card.variant === 'pill';
        const align = card.align || 'left';
        const hasCardImg = Boolean(card.imageUrl);
        const isBgCardImg = hasCardImg && card.imageLayout === 'background';
        const isTopCardImg = hasCardImg && card.imageLayout !== 'background';
        const hasLeftAccent = accentPos === 'left' && !hasCardImg;
        const basePad = typeof el.padding === 'number' ? el.padding : null;
        const pTop = isPill ? 4 : basePad !== null ? basePad : isBgCardImg ? 16 : hasCardImg ? 13 : 16;
        const pRight = isPill ? 14 : basePad !== null ? Math.max(basePad, 16) : isBgCardImg ? 20 : 18;
        const pBottom = isPill ? 4 : basePad !== null ? basePad : isBgCardImg ? 18 : hasCardImg ? 15 : 16;
        const pLeft = isPill ? 14 : (basePad !== null ? Math.max(basePad, 16) : isBgCardImg ? 20 : 18) + (hasLeftAccent ? 6 : 0);
        const padCss = `${pTop}px ${pRight}px ${pBottom}px ${pLeft}px`;
        const topBar = accentPos === 'top' && !hasCardImg ? `<div style="width:100%;height:3px;background:${accent};flex-shrink:0"></div>` : '';
        const leftBar = accentPos === 'left' && !hasCardImg ? `<div style="position:absolute;left:0;top:0;bottom:0;width:4px;background:${accent}"></div>` : '';
        const bgImgHtml = isBgCardImg
          ? `<img src="${escapeXml(card.imageUrl!)}" alt="${escapeXml(card.imageAlt || card.title || '')}" style="position:absolute;inset:0;width:100%;height:100%;object-fit:cover;z-index:0"/><div style="position:absolute;inset:0;background:linear-gradient(180deg,rgba(7,12,24,0.18) 0%,rgba(7,12,24,0.68) 52%,rgba(7,12,24,0.94) 100%);z-index:0"></div>`
          : '';
        const topImgHtml = isTopCardImg
          ? `<div style="position:relative;width:100%;height:46%;flex-shrink:0;overflow:hidden;background:#0F172A"><img src="${escapeXml(card.imageUrl!)}" alt="${escapeXml(card.imageAlt || card.title || '')}" style="width:100%;height:100%;object-fit:cover"/></div>`
          : '';
        const kpiCornerBadge =
          card.variant === 'kpi' && card.badge && !card.eyebrow
            ? `<div style="position:absolute;top:12px;right:14px;z-index:2;background:${t.accentSoft};color:${accent};border:1px solid ${accent}44;border-radius:999px;padding:2px 8px;font-size:10px;font-weight:600;line-height:1.2">${escapeXml(card.badge)}</div>`
            : '';
        const eyebrowHtml = card.eyebrow
          ? `<div style="font-size:10px;font-weight:700;text-transform:uppercase;letter-spacing:1.2px;color:${accent}">${escapeXml(card.eyebrow)}</div>`
          : '';
        const valHtml = card.value
          ? `<div style="font-size:${el.fontSize || (card.variant === 'kpi' ? 34 : 26)}px;font-weight:800;line-height:1.05;color:${accent};font-family:${cssSafeFont(el.fontFamily || t.fontTitle)}">${escapeXml(card.value)}</div>`
          : '';
        const titleHtml = card.title
          ? `<div style="font-size:${card.variant === 'kpi' ? 13 : card.variant === 'quote' ? 18 : 15}px;font-weight:700;line-height:1.3;color:${isBgCardImg ? '#FFFFFF' : el.color || t.titleColor};${card.variant === 'quote' ? 'font-style:italic;' : ''}font-family:${cssSafeFont(el.fontFamily || t.fontTitle)}">${escapeXml(card.title)}</div>`
          : '';
        const bodyTxt = card.body || (!card.value && !card.title && !card.eyebrow ? el.content : '');
        const bodyHtml = bodyTxt
          ? `<div style="font-size:${card.variant === 'kpi' ? 11.5 : 12.5}px;line-height:1.5;color:${isBgCardImg ? '#E2E8F0' : card.variant === 'kpi' ? t.mutedColor : t.bodyColor};white-space:pre-wrap">${escapeXml(bodyTxt)}</div>`
          : '';

        return `<div style="${posStyle};position:absolute;background:${el.gradient || el.bgColor || t.surfaceBg};border:${el.borderWidth ?? 1}px solid ${el.borderColor || t.surfaceBorder};border-radius:${el.borderRadius ?? 14}px;overflow:hidden;display:flex;flex-direction:column;font-family:${cssSafeFont(el.fontFamily || t.fontBody)};box-shadow:0 6px 20px rgba(0,0,0,0.12)">${bgImgHtml}${topBar}${leftBar}${topImgHtml}${kpiCornerBadge}<div style="position:relative;z-index:1;flex:1;min-height:0;padding:${padCss};display:flex;flex-direction:column;justify-content:${isBgCardImg ? 'flex-end' : 'center'};gap:6px;text-align:${align};align-items:${align === 'center' ? 'center' : 'flex-start'}">${eyebrowHtml}${valHtml}${titleHtml}${bodyHtml}</div></div>`;
      }

      const vJustify = el.verticalAlign === 'middle' ? 'center' : el.verticalAlign === 'bottom' ? 'flex-end' : 'flex-start';
      const pad = typeof el.padding === 'number' ? `${el.padding}px` : '6px 10px';
      const txtStyle = [
        posStyle,
        `font-family:${cssSafeFont(el.fontFamily || (el.type === 'title' ? t.fontTitle : t.fontBody))}`,
        `font-size:${el.fontSize || (el.type === 'title' ? 32 : el.type === 'subtitle' ? 18 : 16)}px`,
        `color:${el.color || (el.type === 'title' ? t.titleColor : el.type === 'subtitle' ? t.mutedColor : t.bodyColor)}`,
        el.gradient || el.bgColor ? `background:${el.gradient || el.bgColor}` : '',
        el.bold || el.type === 'title' ? 'font-weight:700' : '',
        el.italic ? 'font-style:italic' : '',
        el.underline ? 'text-decoration:underline' : '',
        el.strikethrough ? 'text-decoration:line-through' : '',
        `text-align:${el.textAlign || 'left'}`,
        `line-height:${el.lineHeight || 1.35}`,
        el.letterSpacing ? `letter-spacing:${el.letterSpacing}px` : '',
        el.borderRadius ? `border-radius:${el.borderRadius}px` : '',
        el.borderColor && el.borderWidth ? `border:${el.borderWidth}px solid ${el.borderColor}` : '',
        `padding:${pad}`,
        `display:flex;flex-direction:column;justify-content:${vJustify};overflow:hidden`,
      ]
        .filter(Boolean)
        .join(';');

      const listFormatted =
        el.listType && el.listType !== 'none' && el.content
          ? el.content
              .split('\n')
              .map((line, li) => {
                const clean = line.replace(/^\s*(?:•|\d+\.)\s*/, '');
                return el.listType === 'numbered' ? `${li + 1}. ${clean}` : `• ${clean}`;
              })
              .join('\n')
          : el.content || '';

      const txtInner =
        el.type === 'code'
          ? `<pre style="margin:0;width:100%;height:100%;border-radius:8px;background:#111827;color:#6EE7B7;font-family:monospace;font-size:12px;padding:10px;box-sizing:border-box;overflow:hidden">${escapeXml(el.content || '')}</pre>`
          : el.type === 'equation'
          ? `<div style="text-align:center;font-family:Georgia,serif">${escapeXml(formatMathExpression(el.content || ''))}</div>`
          : `<div style="white-space:pre-wrap">${escapeXml(listFormatted)}</div>`;

      return `<div style="${txtStyle}">${txtInner}</div>`;
    })
    .join('');

  const bgLayers = [
    slide.bgImage
      ? `<img src="${escapeXml(slide.bgImage)}" style="position:absolute;inset:0;width:100%;height:100%;object-fit:${slide.bgImageFit || 'cover'};opacity:${slide.bgImageOpacity ?? 1};pointer-events:none;z-index:0"/>`
      : '',
    slide.bgImage && slide.bgOverlayColor
      ? `<div style="position:absolute;inset:0;background:${slide.bgOverlayColor};pointer-events:none;z-index:0"></div>`
      : '',
    slide.bgOverlayGradient
      ? `<div style="position:absolute;inset:0;background:${slide.bgOverlayGradient};pointer-events:none;z-index:0"></div>`
      : '',
  ].join('');

  const numPos = doc.slideNumberConfig?.position || 'bottom-right';
  const numPosCss =
    numPos === 'bottom-left'
      ? 'bottom:10px;left:20px'
      : numPos === 'bottom-center'
      ? 'bottom:10px;left:50%;transform:translateX(-50%)'
      : numPos === 'top-left'
      ? 'top:10px;left:20px'
      : numPos === 'top-right'
      ? 'top:10px;right:20px'
      : 'bottom:10px;right:20px';

  const numHtml = shouldShowSlideNumber(doc, slide, idx)
    ? `<div style="position:absolute;${numPosCss};z-index:20;font-size:${doc.slideNumberConfig?.fontSize || 11}px;color:${doc.slideNumberConfig?.color || t.mutedColor};font-family:monospace">${escapeXml(formatSlideNumberLabel(doc, idx))}</div>`
    : '';
  const ftrHtml = slide.footerText
    ? `<div style="position:absolute;left:20px;bottom:10px;z-index:20;font-size:10px;color:${doc.slideNumberConfig?.color || t.mutedColor};opacity:0.85">${escapeXml(slide.footerText)}</div>`
    : '';

  const html = `<div style="position:relative;width:${widthPx}px;height:${heightPx}px;background:${bg};overflow:hidden;box-sizing:border-box;font-family:${cssSafeFont(t.fontBody)};-webkit-print-color-adjust:exact;print-color-adjust:exact">${bgLayers}${elsHtml}${ftrHtml}${numHtml}</div>`;
  return { html, widthPx, heightPx };
}

async function waitForImagesInContainer(container: HTMLElement): Promise<void> {
  const imgs = Array.from(container.querySelectorAll('img'));
  await Promise.all(
    imgs.map((img) => {
      if (img.complete && img.naturalWidth > 0) return Promise.resolve();
      if (typeof img.decode === 'function') {
        return img.decode().catch(() => undefined);
      }
      return new Promise<void>((resolve) => {
        img.onload = () => resolve();
        img.onerror = () => resolve();
      });
    })
  );
}

/**
 * Generates a self-contained HTML deck export (for Web sharing or offline viewing).
 */
export function exportPresentationToHtml(doc: PresentationItem): string {
  const slideCards = doc.slides.map((slide, idx) => {
    const { html, widthPx, heightPx } = renderSlideCanvasHtml(doc, slide, idx);
    return `<section style="width:${widthPx}px;height:${heightPx}px;margin:24px auto;border-radius:10px;overflow:hidden;box-shadow:0 12px 32px rgba(0,0,0,.18)">${html}</section>`;
  });

  return `<!DOCTYPE html><html><head><meta charset="utf-8"><title>${escapeXml(doc.title)}</title></head><body style="margin:0;padding:24px;background:#0f172a;font-family:Calibri,sans-serif">${slideCards.join('')}</body></html>`;
}

/**
 * Direct downloadable PDF export (matching Document workspace's Export PDF).
 * Renders each slide offscreen smoothly (yielding between slides so the UI never freezes)
 * and compiles a crisp multi-page aspect-matched PDF via jsPDF.
 */
export async function exportPresentationToPdf(
  doc: PresentationItem,
  includeNotes = false,
  onProgress?: (current: number, total: number) => void
): Promise<void> {
  if (typeof document === 'undefined' || typeof window === 'undefined') return;
  const visibleSlides = doc.slides
    .map((slide, idx) => ({ slide, idx }))
    .filter(({ slide }) => !slide.hidden);
  if (visibleSlides.length === 0) return;

  const [{ jsPDF }, html2canvasMod] = await Promise.all([
    import('jspdf'),
    import('html2canvas-pro'),
  ]);
  const html2canvas = html2canvasMod.default || (html2canvasMod as any);

  const { wMm, hMm } = getSlidePageSizeMm(doc.aspectRatio);
  const pageHMm = includeNotes ? hMm + 48 : hMm;
  const pdf = new jsPDF({
    orientation: wMm >= pageHMm ? 'landscape' : 'portrait',
    unit: 'mm',
    format: [wMm, pageHMm],
    compress: true,
  });

  const host = document.createElement('div');
  host.style.cssText =
    'position:fixed;left:-10000px;top:0;pointer-events:none;z-index:-1;opacity:1;background:transparent;';
  document.body.appendChild(host);

  try {
    for (let i = 0; i < visibleSlides.length; i++) {
      onProgress?.(i + 1, visibleSlides.length);
      // Yield a paint frame so UI badges/spinners update cleanly without blocking/lagging
      await new Promise<void>((resolve) => requestAnimationFrame(() => setTimeout(resolve, 0)));

      const { slide, idx } = visibleSlides[i];
      const { html, widthPx, heightPx } = renderSlideCanvasHtml(doc, slide, idx);
      host.innerHTML = html;
      const slideEl = host.firstElementChild as HTMLElement;
      await waitForImagesInContainer(slideEl);

      const canvas = await html2canvas(slideEl, {
        width: widthPx,
        height: heightPx,
        scale: 1.5,
        useCORS: true,
        allowTaint: false,
        backgroundColor: null,
        logging: false,
      });

      const imgData = canvas.toDataURL('image/jpeg', 0.92);
      if (i > 0) {
        pdf.addPage([wMm, pageHMm], wMm >= pageHMm ? 'landscape' : 'portrait');
      }
      pdf.addImage(imgData, 'JPEG', 0, 0, wMm, hMm, undefined, 'FAST');

      if (includeNotes) {
        pdf.setFillColor(248, 250, 252);
        pdf.rect(0, hMm, wMm, 48, 'F');
        pdf.setDrawColor(226, 232, 240);
        pdf.line(0, hMm, wMm, hMm);
        pdf.setTextColor(71, 85, 105);
        pdf.setFont('helvetica', 'bold');
        pdf.setFontSize(9.5);
        pdf.text(`Slide ${idx + 1} — Speaker Notes`, 10, hMm + 8);
        pdf.setFont('helvetica', 'normal');
        pdf.setTextColor(30, 41, 59);
        pdf.setFontSize(10);
        const noteText = (slide.notes || 'No speaker notes for this slide.').trim();
        const wrapped = pdf.splitTextToSize(noteText, wMm - 20);
        pdf.text(wrapped.slice(0, 7), 10, hMm + 15);
      }
    }

    const safeName = (doc.title || 'Presentation').replace(/[^a-zA-Z0-9._-]+/g, '_');
    pdf.save(`${safeName}${includeNotes ? '_Handout' : ''}.pdf`);
  } finally {
    host.remove();
  }
}

/**
 * Prints the entire deck as crisp aspect-matched pages (1 slide per page, zero UI chrome).
 */
export async function printPresentation(doc: PresentationItem, includeNotes = false): Promise<void> {
  if (typeof document === 'undefined' || typeof window === 'undefined') return;
  const { wMm, hMm } = getSlidePageSizeMm(doc.aspectRatio);
  const pageHMm = includeNotes ? hMm + 48 : hMm;
  const mmToPx = 96 / 25.4;

  const styleId = 'docium-slide-print-page-styles';
  let styleEl = document.getElementById(styleId) as HTMLStyleElement | null;
  if (!styleEl) {
    styleEl = document.createElement('style');
    styleEl.id = styleId;
    document.head.appendChild(styleEl);
  }
  styleEl.textContent = `
    @media print {
      @page {
        size: ${wMm}mm ${pageHMm}mm;
        margin: 0 !important;
      }
    }
  `;

  const oldRoot = document.getElementById('docium-slide-print-root');
  if (oldRoot) oldRoot.remove();

  const pagesHtml = doc.slides
    .map((slide, idx) => ({ slide, idx }))
    .filter(({ slide }) => !slide.hidden)
    .map(({ slide, idx }) => {
      const { html, widthPx, heightPx } = renderSlideCanvasHtml(doc, slide, idx);
      const targetWPx = wMm * mmToPx;
      const targetHPx = hMm * mmToPx;
      const scale = Math.min(targetWPx / widthPx, targetHPx / heightPx);

      const notesBlock = includeNotes
        ? `<div style="padding:12px 24px;border-top:1px solid #cbd5e1;background:#f8fafc;font-family:Calibri,sans-serif;font-size:10.5pt;color:#1e293b;height:48mm;box-sizing:border-box;overflow:hidden"><div style="font-weight:700;color:#475569;margin-bottom:4px">Slide ${idx + 1} — Speaker Notes</div><div style="white-space:pre-wrap;line-height:1.45">${escapeXml(slide.notes || 'No speaker notes for this slide.')}</div></div>`
        : '';

      return `<div class="docium-slide-print-page" style="width:${wMm}mm;height:${pageHMm}mm;position:relative;overflow:hidden;background:#ffffff;page-break-after:always;break-after:page;-webkit-print-color-adjust:exact;print-color-adjust:exact">
        <div style="position:relative;width:${wMm}mm;height:${hMm}mm;overflow:hidden">
          <div style="width:${widthPx}px;height:${heightPx}px;transform:scale(${scale.toFixed(5)});transform-origin:top left">
            ${html}
          </div>
        </div>
        ${notesBlock}
      </div>`;
    })
    .join('');

  const root = document.createElement('div');
  root.id = 'docium-slide-print-root';
  root.innerHTML = pagesHtml;
  document.body.appendChild(root);
  await waitForImagesInContainer(root);
  document.body.classList.add('docium-slide-printing');

  let cleaned = false;
  const cleanup = () => {
    if (cleaned) return;
    cleaned = true;
    document.body.classList.remove('docium-slide-printing');
    document.getElementById('docium-slide-print-root')?.remove();
    window.removeEventListener('afterprint', cleanup);
  };
  window.addEventListener('afterprint', cleanup);
  setTimeout(() => window.print(), 120);
}

