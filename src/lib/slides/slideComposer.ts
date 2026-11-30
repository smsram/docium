/**
 * Semantic Slide Blueprint Compiler (Gamma / Beautiful.ai Design-System Architecture)
 *
 * Converts high-level semantic slide blueprints (archetype + structured content + media +
 * theme + animation choreography) into mathematically balanced, contrast-safe, theme-cohesive
 * native `SlidePage` / `SlideElement[]` structures that remain 100% editable in the canvas
 * and export cleanly to native `.pptx`, HTML, and PDF.
 */

import type {
  SlideAnimationConfig,
  SlideAnimationEffect,
  SlideChartData,
  SlideClipShape,
  SlideElement,
  SlideMotionStyle,
  SlidePage,
  SlideTableData,
  SlideThemeId,
  SlideTransitionConfig,
  SlideTransitionType,
} from '@/lib/types';
import { getThemeDefinition, SlideThemeDefinition } from './slideCatalog';

export type SlideArchetypeId =
  | 'hero_cinematic'
  | 'hero_split'
  | 'kpi_dashboard'
  | 'timeline_roadmap'
  | 'bento_grid'
  | 'data_table_spotlight'
  | 'comparison_cards'
  | 'image_feature'
  | 'process_steps'
  | 'quote_impact'
  | 'closing_cta';

export const SLIDE_ARCHETYPE_IDS: SlideArchetypeId[] = [
  'hero_cinematic',
  'hero_split',
  'kpi_dashboard',
  'timeline_roadmap',
  'bento_grid',
  'data_table_spotlight',
  'comparison_cards',
  'image_feature',
  'process_steps',
  'quote_impact',
  'closing_cta',
];

export type AnimationChoreographyPreset =
  | 'cinematic_reveal'
  | 'stagger_cards'
  | 'data_build'
  | 'subtle_fade'
  | 'none';

export interface BlueprintMetric {
  value: string;
  label: string;
  detail?: string;
  badge?: string;
  accentColor?: string;
}

export interface BlueprintItem {
  eyebrow?: string;
  title: string;
  body?: string;
  bullets?: string[];
  badge?: string;
  accentColor?: string;
  imageUrl?: string;
  imageSourceId?: string;
  imageAlt?: string;
  imageLayout?: 'top' | 'background';
}

export interface BlueprintWorkflowNode {
  label: string;
  sublabel?: string;
  highlight?: boolean;
}

export interface BlueprintMilestone {
  date: string;
  title: string;
  detail?: string;
  badge?: string;
}

export interface SlideBlueprintInput {
  archetype: SlideArchetypeId;
  deckTitle?: string;
  theme?: SlideThemeId | string;
  eyebrow?: string;
  title: string;
  subtitle?: string;
  body?: string;
  bullets?: string[];
  metrics?: BlueprintMetric[];
  items?: BlueprintItem[];
  milestones?: BlueprintMilestone[];
  transitionBadge?: string;
  workflowNodes?: BlueprintWorkflowNode[];
  morphGroup?: string;
  quote?: string;
  quoteAuthor?: string;
  ctaText?: string;
  metadata?: string;
  table?: {
    rows: string[][];
    headerRow?: boolean;
    accentColor?: string;
  };
  chart?: {
    chartType: 'bar' | 'line' | 'pie' | 'area';
    title?: string;
    categories: string[];
    series: { name: string; values: number[]; color?: string }[];
  };
  imageUrl?: string;
  imageAlt?: string;
  imagePosition?: 'left' | 'right';
  clipShape?: SlideClipShape;
  imageLuminance?: { avg: number; left: number; bottom: number } | null;
  motionStyle?: SlideMotionStyle;
  animationPreset?: AnimationChoreographyPreset;
  transition?: SlideTransitionType | SlideTransitionConfig;
  notes?: string;
  footerText?: string;
  sectionName?: string;
  slideId?: string;
  elementIdPrefix?: string;
}

function buildAdaptiveScrim(
  direction: 'left' | 'bottom' | 'full',
  theme: SlideThemeDefinition,
  lum?: { avg: number; left: number; bottom: number } | null
): string {
  // Base dark navy/charcoal tint harmonized to theme
  const rgb =
    theme.id === 'docium_emerald'
      ? '8, 26, 20'
      : theme.id === 'warm_editorial'
      ? '24, 18, 13'
      : theme.id === 'royal_indigo'
      ? '17, 15, 48'
      : theme.id === 'amber_horizon'
      ? '12, 12, 16'
      : theme.id === 'monochrome_noir'
      ? '6, 6, 8'
      : '8, 13, 26';

  // Boost scrim strength automatically when image region behind text is bright
  const regionLum = direction === 'left' ? lum?.left ?? 0.45 : direction === 'bottom' ? lum?.bottom ?? 0.45 : lum?.avg ?? 0.45;
  const strong = Math.min(0.96, Math.max(0.84, 0.80 + regionLum * 0.20));
  const mid = Math.min(0.84, Math.max(0.56, 0.50 + regionLum * 0.34));
  const far = Math.min(0.52, Math.max(0.18, 0.14 + regionLum * 0.32));

  if (direction === 'left') {
    return `linear-gradient(95deg, rgba(${rgb}, ${strong.toFixed(2)}) 0%, rgba(${rgb}, ${mid.toFixed(2)}) 54%, rgba(${rgb}, ${far.toFixed(2)}) 100%)`;
  }
  if (direction === 'bottom') {
    return `linear-gradient(180deg, rgba(${rgb}, ${far.toFixed(2)}) 0%, rgba(${rgb}, ${mid.toFixed(2)}) 45%, rgba(${rgb}, ${strong.toFixed(2)}) 100%)`;
  }
  return `linear-gradient(135deg, rgba(${rgb}, ${strong.toFixed(2)}) 0%, rgba(${rgb}, ${mid.toFixed(2)}) 100%)`;
}

function clampFontSize(text: string, base: number, min: number, softLimit: number): number {
  const len = (text || '').trim().length;
  if (len <= softLimit) return base;
  const ratio = softLimit / Math.max(softLimit, len);
  return Math.max(min, Math.round(base * Math.pow(ratio, 0.42)));
}

function formatBulletsBlock(bullets?: string[], fallbackBody?: string): string {
  if (Array.isArray(bullets) && bullets.length > 0) {
    return bullets
      .map((b) => String(b).trim().replace(/^[•\-*]\s*/, ''))
      .filter(Boolean)
      .map((b) => `• ${b}`)
      .join('\n');
  }
  return (fallbackBody || '').trim();
}

function buildHeaderElements(
  uid: (tag: string) => string,
  theme: SlideThemeDefinition,
  input: SlideBlueprintInput,
  onDarkPhoto = false
): SlideElement[] {
  const els: SlideElement[] = [];
  const titleClr = onDarkPhoto ? '#FFFFFF' : theme.titleColor;
  const subClr = onDarkPhoto ? '#E2E8F0' : theme.mutedColor;
  const accent = theme.accentColor;

  let yCursor = 4.8;
  if (input.eyebrow?.trim()) {
    els.push({
      id: uid('eyebrow'),
      type: 'text',
      content: input.eyebrow.trim().toUpperCase(),
      x: 6,
      y: yCursor,
      width: 60,
      height: 3.8,
      fontSize: 10.5,
      bold: true,
      letterSpacing: 1.4,
      padding: 0,
      color: accent,
      fontFamily: theme.fontBody,
      verticalAlign: 'middle',
      zIndex: 5,
    });
    yCursor += 4.0;
  }

  const titleSz = clampFontSize(input.title, 28, 21, 46);
  els.push({
    id: uid('title'),
    type: 'title',
    content: input.title || 'Slide Title',
    x: 6,
    y: yCursor,
    width: 88,
    height: 8.2,
    fontSize: titleSz,
    bold: true,
    padding: 0,
    color: titleClr,
    fontFamily: theme.fontTitle,
    verticalAlign: 'middle',
    lineHeight: 1.12,
    zIndex: 5,
  });
  yCursor += 8.2;

  if (input.subtitle?.trim()) {
    els.push({
      id: uid('subtitle'),
      type: 'subtitle',
      content: input.subtitle.trim(),
      x: 6,
      y: yCursor,
      width: 84,
      height: 4.8,
      fontSize: 13.5,
      padding: 0,
      color: subClr,
      fontFamily: theme.fontBody,
      verticalAlign: 'middle',
      lineHeight: 1.28,
      zIndex: 5,
    });
    yCursor += 5.4;
  } else {
    yCursor += 1.4;
  }

  // Subtle accent rule cleanly below subtitle with guaranteed clearance
  els.push({
    id: uid('hdr-rule'),
    type: 'shape',
    shapeKind: 'rounded_rect',
    content: '',
    x: 6,
    y: Math.min(23.4, Math.round((yCursor + 0.5) * 10) / 10),
    width: 6.5,
    height: 0.7,
    bgColor: accent,
    opacity: 0.92,
    zIndex: 4,
  });

  return els;
}

function buildThemedTable(
  id: string,
  table: NonNullable<SlideBlueprintInput['table']>,
  theme: SlideThemeDefinition,
  rect: { x: number; y: number; width: number; height: number }
): SlideElement {
  const tableData: SlideTableData = {
    rows: table.rows,
    headerRow: table.headerRow !== false,
    accentColor: table.accentColor || theme.tableHeaderBg,
    headerTextColor: theme.tableHeaderText,
    rowBg: theme.tableRowBg,
    altRowBg: theme.tableRowAltBg,
    textColor: theme.tableText,
    borderColor: theme.tableBorder,
    themeMode: theme.isDark ? 'dark' : 'light',
    striped: true,
  };
  return {
    id,
    type: 'table',
    content: '',
    ...rect,
    borderRadius: 12,
    shadow: 'md',
    zIndex: 5,
    tableData,
  };
}

function buildThemedChart(
  id: string,
  chart: NonNullable<SlideBlueprintInput['chart']>,
  theme: SlideThemeDefinition,
  rect: { x: number; y: number; width: number; height: number }
): SlideElement {
  const chartData: SlideChartData = {
    chartType: chart.chartType || 'bar',
    title: chart.title || 'Performance Overview',
    categories: chart.categories?.length ? chart.categories : ['Q1', 'Q2', 'Q3', 'Q4'],
    series: chart.series?.length
      ? chart.series.map((s, idx) => ({
          ...s,
          color: s.color || theme.chartPalette[idx % theme.chartPalette.length],
        }))
      : [{ name: 'Metric', values: [24, 48, 72, 96], color: theme.chartPalette[0] }],
    themeMode: theme.isDark ? 'dark' : 'light',
    bgColor: theme.chartBg,
    textColor: theme.chartTextColor,
    gridColor: theme.chartGridColor,
    palette: theme.chartPalette,
  };
  return {
    id,
    type: 'chart',
    content: chartData.title || 'Chart',
    ...rect,
    bgColor: theme.chartBg,
    borderColor: theme.surfaceBorder,
    borderWidth: 1,
    borderRadius: 14,
    backdropBlur: theme.isDark ? 8 : undefined,
    shadow: 'md',
    zIndex: 5,
    chartData,
  };
}

function applyChoreography(
  elements: SlideElement[],
  preset: AnimationChoreographyPreset,
  prefix: string
): SlideElement[] {
  if (preset === 'none') return elements;
  let order = 1;

  return elements.map((el, idx) => {
    // Decorative thin accent bars / tiny connectors don't need animation badges cluttering the slide
    const isTinyDecor =
      el.type === 'shape' && !el.content && (el.height <= 2 || el.width <= 2 || el.shapeKind === 'line' || el.shapeKind === 'line_arrow');
    if (isTinyDecor) return el;

    let effect: SlideAnimationEffect = 'fade';
    let durationMs = 520;
    let delayMs = 0;

    if (preset === 'cinematic_reveal') {
      if (el.type === 'title') {
        effect = 'float_in';
        durationMs = 680;
      } else if (el.type === 'subtitle' || el.type === 'text') {
        effect = 'fade';
        durationMs = 520;
        delayMs = 80;
      } else if (el.type === 'image') {
        effect = 'zoom';
        durationMs = 700;
      } else {
        effect = 'rise_up';
        durationMs = 580;
        delayMs = 90;
      }
    } else if (preset === 'stagger_cards') {
      if (el.type === 'title' || el.type === 'subtitle' || el.type === 'text') {
        effect = 'fade';
        durationMs = 450;
      } else if (el.type === 'card') {
        effect = 'float_in';
        durationMs = 560;
        delayMs = 110;
      } else if (el.type === 'chart' || el.type === 'table') {
        effect = 'wipe';
        durationMs = 620;
        delayMs = 120;
      } else {
        effect = 'fade';
      }
    } else if (preset === 'data_build') {
      if (el.type === 'chart' || el.type === 'table') {
        effect = 'wipe';
        durationMs = 680;
        delayMs = 120;
      } else if (el.type === 'card') {
        effect = 'zoom';
        durationMs = 500;
        delayMs = 100;
      } else {
        effect = 'fade';
        durationMs = 420;
      }
    } else {
      effect = 'fade';
      durationMs = 460;
      delayMs = order === 1 ? 0 : 80;
    }

    const anim: SlideAnimationConfig = {
      id: `${prefix}-anim-${idx}`,
      category: 'entrance',
      effect,
      direction: effect === 'wipe' ? 'from_left' : 'from_bottom',
      trigger: order === 1 ? 'on_click' : 'after_previous',
      durationMs,
      delayMs,
      order: order++,
    };
    return {
      ...el,
      animation: anim,
      animations: [anim],
    };
  });
}

function normalizeTransition(
  raw: SlideBlueprintInput['transition'],
  archetype: SlideArchetypeId,
  motionStyle?: SlideMotionStyle
): SlideTransitionConfig {
  if (raw && typeof raw === 'object' && 'type' in raw) {
    return {
      type: raw.type,
      direction: raw.direction,
      durationMs: raw.durationMs ?? 650,
      advanceOnClick: raw.advanceOnClick ?? true,
      advanceAfterMs: raw.advanceAfterMs,
    };
  }
  const motionFallback: SlideTransitionType | undefined =
    motionStyle === 'circular_reveal'
      ? 'circular_reveal'
      : motionStyle === 'door_curtain'
      ? 'door'
      : motionStyle === 'flip_3d'
      ? 'flip'
      : motionStyle === 'zoom'
      ? 'zoom'
      : motionStyle === 'timeline_sweep'
      ? 'wipe'
      : motionStyle
      ? 'morph'
      : undefined;

  const type: SlideTransitionType =
    typeof raw === 'string' && raw.trim()
      ? (raw as SlideTransitionType)
      : motionFallback ||
        (archetype === 'hero_cinematic' || archetype === 'closing_cta' ? 'fade' : 'morph');
  return {
    type,
    durationMs: type === 'morph' || type === 'circular_reveal' || type === 'door' ? 750 : 600,
    advanceOnClick: true,
  };
}

/**
 * Compiles a semantic `SlideBlueprintInput` into a fully designed, editable `SlidePage`.
 */
export function compileSlideBlueprint(input: SlideBlueprintInput): SlidePage {
  const theme = getThemeDefinition(input.theme);
  const archetype: SlideArchetypeId = SLIDE_ARCHETYPE_IDS.includes(input.archetype)
    ? input.archetype
    : 'kpi_dashboard';
  const prefix = input.elementIdPrefix?.trim() || `el-cmp-${Date.now()}`;
  let seq = 1;
  const uid = (tag: string) => `${prefix}-${tag}-${seq++}`;

  const elements: SlideElement[] = [];
  let bgImage: string | undefined;
  let bgOverlayGradient: string | undefined;
  let bgGradient: string | undefined = theme.bgGradient;
  const bgColor = theme.bgColor;
  let layoutTag = 'blank';

  const hasValidImage = Boolean(input.imageUrl && input.imageUrl.trim().length > 0);
  // Subtle Keynote/Gamma ambient radial glow on non-photo slides for visual depth
  if (!hasValidImage && theme.isDark) {
    bgOverlayGradient = `radial-gradient(circle at 86% 14%, ${theme.accentColor}1E 0%, transparent 46%), radial-gradient(circle at 12% 88%, ${theme.chartPalette[1] || theme.accentColor}14 0%, transparent 44%)`;
  } else if (!hasValidImage && !theme.isDark) {
    bgOverlayGradient = `radial-gradient(circle at 92% 8%, ${theme.accentColor}10 0%, transparent 42%)`;
  }

  switch (archetype) {
    // ── 1. HERO CINEMATIC (Full-Bleed Image + Directional Scrim + Left Editorial Stack) ──
    case 'hero_cinematic': {
      layoutTag = 'title';
      const hasPhoto = hasValidImage;
      if (hasPhoto) {
        bgImage = input.imageUrl!.trim();
        bgOverlayGradient = buildAdaptiveScrim('left', theme, input.imageLuminance);
      }

      const titleColor = hasPhoto ? '#FFFFFF' : theme.titleColor;
      const subColor = hasPhoto ? '#E2E8F0' : theme.bodyColor;
      const metaColor = hasPhoto ? '#CBD5E1' : theme.mutedColor;
      const accent = theme.accentColor;

      if (input.eyebrow?.trim()) {
        const cleanEyebrow = input.eyebrow.trim().toUpperCase();
        const snugWidth = Math.min(34, Math.max(12, Math.round((cleanEyebrow.length * 0.85 + 5.2) * 10) / 10));
        elements.push({
          id: uid('eyebrow-pill'),
          type: 'card',
          content: cleanEyebrow,
          x: 7,
          y: 16.5,
          width: snugWidth,
          height: 5.8,
          bgColor: hasPhoto ? 'rgba(15, 23, 42, 0.68)' : theme.accentSoft,
          borderColor: `${accent}88`,
          borderWidth: 1,
          borderRadius: 999,
          backdropBlur: 8,
          shadow: 'none',
          zIndex: 5,
          cardData: {
            variant: 'pill',
            eyebrow: cleanEyebrow,
            accentColor: accent,
            accentPosition: 'none',
            align: 'center',
          },
        });
      }

      elements.push({
        id: uid('hero-bar'),
        type: 'shape',
        shapeKind: 'rounded_rect',
        content: '',
        x: 7,
        y: input.eyebrow?.trim() ? 25.8 : 23,
        width: 7.2,
        height: 0.9,
        bgColor: accent,
        zIndex: 5,
      });

      const titleSize = clampFontSize(input.title, 44, 30, 34);
      elements.push({
        id: uid('title'),
        type: 'title',
        content: input.title || 'Presentation Title',
        x: 7,
        y: input.eyebrow?.trim() ? 29 : 26,
        width: hasPhoto ? 60 : 78,
        height: 27,
        fontSize: titleSize,
        bold: true,
        padding: 0,
        color: titleColor,
        fontFamily: theme.fontTitle,
        textAlign: 'left',
        verticalAlign: 'middle',
        lineHeight: 1.12,
        zIndex: 6,
      });

      if (input.subtitle?.trim()) {
        elements.push({
          id: uid('subtitle'),
          type: 'subtitle',
          content: input.subtitle.trim(),
          x: 7,
          y: 58,
          width: hasPhoto ? 54 : 68,
          height: 15,
          fontSize: 18,
          padding: 0,
          color: subColor,
          fontFamily: theme.fontBody,
          textAlign: 'left',
          verticalAlign: 'top',
          lineHeight: 1.4,
          zIndex: 6,
        });
      }

      if (input.metadata?.trim() || input.ctaText?.trim()) {
        elements.push({
          id: uid('meta'),
          type: 'text',
          content: input.metadata?.trim() || input.ctaText!.trim(),
          x: 7,
          y: 78,
          width: 55,
          height: 7,
          fontSize: 12.5,
          bold: true,
          padding: 0,
          letterSpacing: 0.5,
          color: metaColor,
          fontFamily: theme.fontBody,
          zIndex: 6,
        });
      }
      break;
    }

    // ── 2. HERO SPLIT (55% Editorial Panel + 45% Cropped Photo Panel — Zero Text-Over-Photo) ──
    case 'hero_split': {
      layoutTag = 'caption_picture';
      const imgOnLeft = input.imagePosition === 'left';
      const textX = imgOnLeft ? 50 : 6;
      const imgX = imgOnLeft ? 0 : 56;

      if (hasValidImage) {
        elements.push({
          id: uid('hero-img'),
          type: 'image',
          content: input.imageUrl!.trim(),
          imageAlt: input.imageAlt || input.title,
          imageFit: 'cover',
          x: imgX,
          y: 0,
          width: 44,
          height: 100,
          borderRadius: 0,
          zIndex: 2,
        });
      } else {
        // Sleek geometric accent panel fallback when no image is supplied
        elements.push({
          id: uid('hero-panel'),
          type: 'card',
          content: input.ctaText || input.eyebrow || '',
          x: imgOnLeft ? 4 : 58,
          y: 12,
          width: 38,
          height: 76,
          bgColor: theme.cardBg,
          borderColor: theme.surfaceBorder,
          borderRadius: 20,
          zIndex: 2,
          cardData: {
            variant: 'feature',
            eyebrow: input.eyebrow || 'HIGHLIGHTS',
            title: input.items?.[0]?.title || input.title,
            body: formatBulletsBlock(input.bullets, input.body),
            accentColor: theme.accentColor,
            accentPosition: 'top',
          },
        });
      }

      if (input.eyebrow?.trim()) {
        elements.push({
          id: uid('eyebrow'),
          type: 'text',
          content: input.eyebrow.trim().toUpperCase(),
          x: textX,
          y: 17,
          width: 44,
          height: 5,
          fontSize: 11,
          bold: true,
          letterSpacing: 1.5,
          color: theme.accentColor,
          zIndex: 5,
        });
      }

      elements.push({
        id: uid('title'),
        type: 'title',
        content: input.title,
        x: textX,
        y: 23,
        width: 46,
        height: 28,
        fontSize: clampFontSize(input.title, 38, 26, 30),
        bold: true,
        color: theme.titleColor,
        fontFamily: theme.fontTitle,
        lineHeight: 1.14,
        verticalAlign: 'middle',
        zIndex: 5,
      });

      if (input.subtitle?.trim()) {
        elements.push({
          id: uid('subtitle'),
          type: 'subtitle',
          content: input.subtitle.trim(),
          x: textX,
          y: 53,
          width: 45,
          height: 16,
          fontSize: 16,
          color: theme.bodyColor,
          lineHeight: 1.45,
          zIndex: 5,
        });
      }

      if (input.metrics?.length) {
        const mList = input.metrics.slice(0, 3);
        const mGap = 1.6;
        const mW = (45 - mGap * (mList.length - 1)) / mList.length;
        mList.forEach((m, i) => {
          elements.push({
            id: uid(`split-kpi-${i + 1}`),
            type: 'card',
            content: `${m.value} ${m.label}`,
            x: Math.round((textX + i * (mW + mGap)) * 10) / 10,
            y: 71,
            width: Math.round(mW * 10) / 10,
            height: 17,
            bgColor: theme.surfaceBg,
            borderColor: theme.surfaceBorder,
            borderRadius: 12,
            fontSize: 20,
            padding: 10,
            zIndex: 5,
            cardData: {
              variant: 'kpi',
              value: m.value,
              title: m.label,
              accentColor: m.accentColor || theme.chartPalette[i % theme.chartPalette.length],
              accentPosition: 'top',
            },
          });
        });
      } else if (input.metadata?.trim() || input.ctaText?.trim()) {
        elements.push({
          id: uid('cta-pill'),
          type: 'card',
          content: input.ctaText || input.metadata || '',
          x: textX,
          y: 74,
          width: 32,
          height: 9,
          bgColor: theme.accentSoft,
          borderColor: `${theme.accentColor}55`,
          borderRadius: 10,
          padding: 8,
          zIndex: 5,
          cardData: {
            variant: 'pill',
            title: input.ctaText || input.metadata,
            accentColor: theme.accentColor,
            accentPosition: 'left',
          },
        });
      }
      break;
    }

    // ── 3. KPI DASHBOARD (Header + Unified KPI Cards + Theme-Matched Chart / Insights) ──
    case 'kpi_dashboard': {
      layoutTag = 'big_number';
      elements.push(...buildHeaderElements(uid, theme, input));

      const metrics = (input.metrics || []).slice(0, 4);
      const hasBottomChart = Boolean(input.chart);
      const hasBottomTable = Boolean(input.table?.rows?.length);
      const hasBottomNotes = Boolean(input.items?.length || input.bullets?.length || input.body?.trim());
      const hasBottomRow = hasBottomChart || hasBottomTable || hasBottomNotes;

      const kpiY = 26;
      const kpiH = hasBottomRow ? 26 : 54;

      if (metrics.length > 0) {
        const count = metrics.length;
        const gap = 2.4;
        const cardW = (88 - gap * (count - 1)) / count;
        metrics.forEach((m, i) => {
          const accent = m.accentColor || theme.chartPalette[i % theme.chartPalette.length];
          elements.push({
            id: uid(`kpi-${i + 1}`),
            type: 'card',
            content: `${m.value} — ${m.label}`,
            x: Math.round((6 + i * (cardW + gap)) * 10) / 10,
            y: kpiY,
            width: Math.round(cardW * 10) / 10,
            height: kpiH,
            bgColor: theme.surfaceBg,
            borderColor: theme.surfaceBorder,
            borderWidth: 1,
            borderRadius: 14,
            backdropBlur: theme.isDark ? 8 : undefined,
            fontSize: count >= 4 ? 28 : 34,
            shadow: 'md',
            zIndex: 5,
            cardData: {
              variant: 'kpi',
              value: m.value,
              title: m.label,
              body: m.detail,
              badge: m.badge,
              accentColor: accent,
              accentPosition: 'top',
              align: 'left',
            },
          });
        });
      }

      if (hasBottomRow) {
        const botY = metrics.length > 0 ? 55.2 : 26;
        const botH = metrics.length > 0 ? 34.5 : 63;

        if (hasBottomChart && hasBottomNotes) {
          // Left insights card + right theme-matched chart
          const insightBody = input.items?.length
            ? input.items.map((it) => `• ${it.title}${it.body ? ` — ${it.body}` : ''}`).join('\n')
            : formatBulletsBlock(input.bullets, input.body);
          elements.push({
            id: uid('insights'),
            type: 'card',
            content: insightBody,
            x: 6,
            y: botY,
            width: 41.5,
            height: botH,
            bgColor: theme.surfaceBg,
            borderColor: theme.surfaceBorder,
            borderWidth: 1,
            borderRadius: 14,
            backdropBlur: theme.isDark ? 8 : undefined,
            shadow: 'md',
            zIndex: 5,
            cardData: {
              variant: 'callout',
              eyebrow: input.items?.[0]?.eyebrow || 'KEY MILESTONES',
              title: input.items?.length === 1 ? input.items[0].title : undefined,
              body: input.items?.length === 1 ? (input.items[0].body || formatBulletsBlock(input.items[0].bullets)) : insightBody,
              accentColor: theme.accentColor,
              accentPosition: 'left',
            },
          });
          elements.push(
            buildThemedChart(uid('chart'), input.chart!, theme, {
              x: 49.5,
              y: botY,
              width: 44.5,
              height: botH,
            })
          );
        } else if (hasBottomChart) {
          elements.push(
            buildThemedChart(uid('chart'), input.chart!, theme, {
              x: 6,
              y: botY,
              width: 88,
              height: botH,
            })
          );
        } else if (hasBottomTable) {
          elements.push(
            buildThemedTable(uid('table'), input.table!, theme, {
              x: 6,
              y: botY,
              width: 88,
              height: botH,
            })
          );
        } else if (hasBottomNotes) {
          const items = input.items?.slice(0, 3) || [];
          if (items.length >= 2) {
            const gap = 2.4;
            const w = (88 - gap * (items.length - 1)) / items.length;
            items.forEach((it, idx) => {
              elements.push({
                id: uid(`note-${idx + 1}`),
                type: 'card',
                content: `${it.title}\n${it.body || ''}`,
                x: Math.round((6 + idx * (w + gap)) * 10) / 10,
                y: botY,
                width: Math.round(w * 10) / 10,
                height: botH,
                bgColor: theme.surfaceBg,
                borderColor: theme.surfaceBorder,
                borderRadius: 14,
                zIndex: 5,
                cardData: {
                  variant: 'feature',
                  eyebrow: it.eyebrow,
                  title: it.title,
                  body: formatBulletsBlock(it.bullets, it.body),
                  badge: it.badge,
                  accentColor: it.accentColor || theme.chartPalette[idx % theme.chartPalette.length],
                  accentPosition: 'left',
                },
              });
            });
          } else {
            elements.push({
              id: uid('summary'),
              type: 'card',
              content: formatBulletsBlock(input.bullets, input.body),
              x: 6,
              y: botY,
              width: 88,
              height: botH,
              bgColor: theme.surfaceBg,
              borderColor: theme.surfaceBorder,
              borderRadius: 14,
              zIndex: 5,
              cardData: {
                variant: 'callout',
                eyebrow: 'KEY TAKEAWAYS',
                title: items[0]?.title,
                body: formatBulletsBlock(items[0]?.bullets || input.bullets, items[0]?.body || input.body),
                accentColor: theme.accentColor,
                accentPosition: 'left',
              },
            });
          }
        }
      }
      break;
    }

    // ── 4. TIMELINE ROADMAP (Connected Milestone Track + Date Badges + Cards) ──
    case 'timeline_roadmap': {
      layoutTag = 'title_content';
      elements.push(...buildHeaderElements(uid, theme, input));

      const rawMilestones: BlueprintMilestone[] =
        input.milestones?.length
          ? input.milestones.slice(0, 5)
          : (input.items || []).slice(0, 5).map((it, idx) => ({
              date: it.eyebrow || `Phase ${idx + 1}`,
              title: it.title,
              detail: it.body || formatBulletsBlock(it.bullets),
              badge: it.badge,
            }));

      const count = Math.max(1, rawMilestones.length);
      const gap = 2.0;
      const colW = (88 - gap * (count - 1)) / count;

      // Sleek horizontal track line
      elements.push({
        id: uid('track'),
        type: 'shape',
        shapeKind: 'rounded_rect',
        content: '',
        x: 6,
        y: 38.2,
        width: 88,
        height: 0.9,
        bgColor: theme.surfaceBorder,
        zIndex: 3,
      });

      rawMilestones.forEach((ms, i) => {
        const cx = Math.round((6 + i * (colW + gap)) * 10) / 10;
        const accent = theme.chartPalette[i % theme.chartPalette.length];

        // Date pill above track
        elements.push({
          id: uid(`ms-date-${i + 1}`),
          type: 'card',
          content: ms.date,
          x: cx,
          y: 26,
          width: Math.round(colW * 10) / 10,
          height: 8.5,
          bgColor: theme.accentSoft,
          borderColor: `${accent}66`,
          borderWidth: 1,
          borderRadius: 10,
          padding: 6,
          shadow: 'none',
          zIndex: 5,
          cardData: {
            variant: 'pill',
            title: ms.date,
            badge: ms.badge,
            accentColor: accent,
            accentPosition: 'none',
            align: 'center',
          },
        });

        // Milestone node dot on track
        elements.push({
          id: uid(`ms-dot-${i + 1}`),
          type: 'shape',
          shapeKind: 'ellipse',
          content: '',
          x: Math.round((cx + colW / 2 - 1.1) * 10) / 10,
          y: 36.8,
          width: 2.2,
          height: 3.8,
          bgColor: accent,
          zIndex: 6,
        });

        // Milestone detail card below track
        elements.push({
          id: uid(`ms-card-${i + 1}`),
          type: 'card',
          content: `${ms.title}\n${ms.detail || ''}`,
          x: cx,
          y: 44,
          width: Math.round(colW * 10) / 10,
          height: input.metrics?.length ? 29 : 43,
          bgColor: theme.surfaceBg,
          borderColor: theme.surfaceBorder,
          borderWidth: 1,
          borderRadius: 14,
          shadow: 'md',
          zIndex: 5,
          cardData: {
            variant: 'milestone',
            title: ms.title,
            body: ms.detail,
            accentColor: accent,
            accentPosition: 'top',
            align: 'left',
          },
        });
      });

      // Optional bottom summary metrics strip
      if (input.metrics?.length) {
        const mList = input.metrics.slice(0, 3);
        const mGap = 2.4;
        const mW = (88 - mGap * (mList.length - 1)) / mList.length;
        mList.forEach((m, i) => {
          elements.push({
            id: uid(`ms-metric-${i + 1}`),
            type: 'card',
            content: `${m.value} — ${m.label}`,
            x: Math.round((6 + i * (mW + mGap)) * 10) / 10,
            y: 76,
            width: Math.round(mW * 10) / 10,
            height: 13.5,
            bgColor: theme.surfaceBg,
            borderColor: theme.surfaceBorder,
            borderRadius: 12,
            fontSize: 20,
            padding: 10,
            zIndex: 5,
            cardData: {
              variant: 'callout',
              value: m.value,
              title: m.label,
              accentColor: m.accentColor || theme.chartPalette[i % theme.chartPalette.length],
              accentPosition: 'left',
            },
          });
        });
      }
      break;
    }

    // ── 5. DATA TABLE SPOTLIGHT (Theme-Cohesive Table + Metric Callout Strip) ──
    case 'data_table_spotlight': {
      layoutTag = 'title_content';
      elements.push(...buildHeaderElements(uid, theme, input));

      const hasMetrics = Boolean(input.metrics?.length);
      const hasItems = Boolean(input.items?.length);
      const hasCallouts = hasMetrics || hasItems;

      if (input.table?.rows?.length) {
        elements.push(
          buildThemedTable(uid('table'), input.table, theme, {
            x: 6,
            y: 25,
            width: 88,
            height: hasCallouts ? 43 : 63,
          })
        );
      } else if (input.chart) {
        elements.push(
          buildThemedChart(uid('chart'), input.chart, theme, {
            x: 6,
            y: 25,
            width: hasCallouts ? 56 : 88,
            height: 63,
          })
        );
      }

      if (hasCallouts) {
        const isSideStack = !input.table?.rows?.length && Boolean(input.chart);
        const cards = hasMetrics
          ? input.metrics!.slice(0, 3).map((m, i) => ({
              value: m.value,
              title: m.label,
              body: m.detail,
              badge: m.badge,
              accent: m.accentColor || theme.chartPalette[i % theme.chartPalette.length],
            }))
          : input.items!.slice(0, 3).map((it, i) => ({
              value: it.eyebrow,
              title: it.title,
              body: it.body || formatBulletsBlock(it.bullets),
              badge: it.badge,
              accent: it.accentColor || theme.chartPalette[i % theme.chartPalette.length],
            }));

        if (isSideStack) {
          const gap = 2.4;
          const h = (63 - gap * (cards.length - 1)) / cards.length;
          cards.forEach((c, i) => {
            elements.push({
              id: uid(`takeaway-${i + 1}`),
              type: 'card',
              content: `${c.value || ''} ${c.title}`,
              x: 64.5,
              y: Math.round((25 + i * (h + gap)) * 10) / 10,
              width: 29.5,
              height: Math.round(h * 10) / 10,
              bgColor: theme.surfaceBg,
              borderColor: theme.surfaceBorder,
              borderRadius: 14,
              fontSize: 22,
              zIndex: 5,
              cardData: {
                variant: 'callout',
                value: c.value,
                title: c.title,
                body: c.body,
                badge: c.badge,
                accentColor: c.accent,
                accentPosition: 'left',
              },
            });
          });
        } else {
          const gap = 2.4;
          const w = (88 - gap * (cards.length - 1)) / cards.length;
          cards.forEach((c, i) => {
            elements.push({
              id: uid(`callout-${i + 1}`),
              type: 'card',
              content: `${c.value || ''} ${c.title}`,
              x: Math.round((6 + i * (w + gap)) * 10) / 10,
              y: 71.5,
              width: Math.round(w * 10) / 10,
              height: 18,
              bgColor: theme.surfaceBg,
              borderColor: theme.surfaceBorder,
              borderRadius: 14,
              fontSize: 22,
              padding: 12,
              zIndex: 5,
              cardData: {
                variant: 'callout',
                value: c.value,
                title: c.title,
                body: c.body,
                badge: c.badge,
                accentColor: c.accent,
                accentPosition: 'left',
              },
            });
          });
        }
      }
      break;
    }

    // ── 6. BENTO GRID (Asymmetric Modern Bento Tiles — supports per-tile images!) ──
    case 'bento_grid': {
      layoutTag = 'two_content';
      elements.push(...buildHeaderElements(uid, theme, input));

      const items = (input.items || []).slice(0, 4);
      const photoItemCount = items.filter((it) => typeof it.imageUrl === 'string' && it.imageUrl.trim().length > 0).length;

      // Dedicated asymmetric 2×2 Photo Bento Grid when 2+ items carry their own imagery (e.g. 4 visual panels)
      if (!hasValidImage && !input.chart && items.length === 4 && photoItemCount >= 2) {
        const rects = [
          { x: 6, y: 24.5, w: 44.5, h: 31.5 },
          { x: 52.5, y: 24.5, w: 41.5, h: 31.5 },
          { x: 6, y: 58.2, w: 41.5, h: 31.5 },
          { x: 49.5, y: 58.2, w: 44.5, h: 31.5 },
        ];
        items.forEach((it, idx) => {
          const r = rects[idx];
          const hasPhoto = Boolean(it.imageUrl?.trim());
          elements.push({
            id: uid(`bento-tile-${idx + 1}`),
            type: 'card',
            content: `${it.title}\n${formatBulletsBlock(it.bullets, it.body)}`,
            x: r.x,
            y: r.y,
            width: r.w,
            height: r.h,
            bgColor: theme.surfaceBg,
            borderColor: hasPhoto ? `${it.accentColor || theme.accentColor}55` : theme.surfaceBorder,
            borderRadius: 16,
            shadow: 'lg',
            zIndex: 5,
            cardData: {
              variant: 'feature',
              eyebrow: it.eyebrow || `0${idx + 1}`,
              title: it.title,
              body: formatBulletsBlock(it.bullets, it.body),
              badge: it.badge,
              accentColor: it.accentColor || theme.chartPalette[idx % theme.chartPalette.length],
              accentPosition: hasPhoto ? 'none' : 'left',
              imageUrl: hasPhoto ? it.imageUrl!.trim() : undefined,
              imageAlt: it.imageAlt || it.title,
              imageLayout: it.imageLayout || (hasPhoto ? 'background' : undefined),
            },
          });
        });
        break;
      }

      // Left Tall Feature Tile (image, live chart, or primary card)
      if (hasValidImage) {
        elements.push({
          id: uid('bento-img'),
          type: 'image',
          content: input.imageUrl!.trim(),
          imageAlt: input.imageAlt || input.title,
          imageFit: 'cover',
          x: 6,
          y: 25,
          width: 42,
          height: 64,
          borderRadius: 16,
          shadow: 'lg',
          zIndex: 5,
        });
      } else if (input.chart) {
        elements.push(
          buildThemedChart(uid('bento-chart'), input.chart, theme, {
            x: 6,
            y: 25,
            width: 42,
            height: 64,
          })
        );
      } else {
        const primary = items[0] || { title: input.title, body: formatBulletsBlock(input.bullets, input.body) };
        const pImg = primary.imageUrl?.trim() || undefined;
        elements.push({
          id: uid('bento-primary'),
          type: 'card',
          content: `${primary.title}\n${primary.body || ''}`,
          x: 6,
          y: 25,
          width: 42,
          height: 64,
          bgColor: theme.cardBg,
          borderColor: `${theme.accentColor}44`,
          borderRadius: 16,
          shadow: 'md',
          zIndex: 5,
          cardData: {
            variant: 'feature',
            eyebrow: primary.eyebrow || 'FEATURED',
            title: primary.title,
            body: formatBulletsBlock(primary.bullets, primary.body),
            badge: primary.badge,
            accentColor: primary.accentColor || theme.accentColor,
            accentPosition: 'top',
            imageUrl: pImg,
            imageAlt: primary.imageAlt || primary.title,
            imageLayout: primary.imageLayout || (pImg ? 'top' : undefined),
          },
        });
      }

      const rightItems = hasValidImage ? items.slice(0, 3) : items.slice(1, 4);
      if (rightItems.length >= 3) {
        // 1 wide top tile + 2 bottom tiles
        const topItem = rightItems[0];
        const tImg = topItem.imageUrl?.trim() || undefined;
        elements.push({
          id: uid('bento-r1'),
          type: 'card',
          content: topItem.title,
          x: 50.5,
          y: 25,
          width: 43.5,
          height: 30.5,
          bgColor: theme.surfaceBg,
          borderColor: theme.surfaceBorder,
          borderRadius: 16,
          shadow: 'md',
          zIndex: 5,
          cardData: {
            variant: 'feature',
            eyebrow: topItem.eyebrow,
            title: topItem.title,
            body: formatBulletsBlock(topItem.bullets, topItem.body),
            badge: topItem.badge,
            accentColor: topItem.accentColor || theme.chartPalette[1],
            accentPosition: tImg ? 'none' : 'left',
            imageUrl: tImg,
            imageAlt: topItem.imageAlt || topItem.title,
            imageLayout: topItem.imageLayout || (tImg ? 'background' : undefined),
          },
        });
        [rightItems[1], rightItems[2]].forEach((it, idx) => {
          const iImg = it.imageUrl?.trim() || undefined;
          elements.push({
            id: uid(`bento-r${idx + 2}`),
            type: 'card',
            content: it.title,
            x: idx === 0 ? 50.5 : 73.2,
            y: 58,
            width: 20.8,
            height: 31,
            bgColor: theme.surfaceBg,
            borderColor: theme.surfaceBorder,
            borderRadius: 16,
            shadow: 'md',
            zIndex: 5,
            cardData: {
              variant: 'feature',
              eyebrow: it.eyebrow,
              title: it.title,
              body: formatBulletsBlock(it.bullets, it.body),
              badge: it.badge,
              accentColor: it.accentColor || theme.chartPalette[(idx + 2) % theme.chartPalette.length],
              accentPosition: iImg ? 'none' : 'top',
              imageUrl: iImg,
              imageAlt: it.imageAlt || it.title,
              imageLayout: it.imageLayout || (iImg ? 'background' : undefined),
            },
          });
        });
      } else {
        const list = rightItems.length ? rightItems : [{ title: 'Key Insight', body: formatBulletsBlock(input.bullets, input.body) }];
        const gap = 2.6;
        const h = (64 - gap * (list.length - 1)) / list.length;
        list.forEach((it, idx) => {
          const iImg = it.imageUrl?.trim() || undefined;
          elements.push({
            id: uid(`bento-r${idx + 1}`),
            type: 'card',
            content: it.title,
            x: 50.5,
            y: Math.round((25 + idx * (h + gap)) * 10) / 10,
            width: 43.5,
            height: Math.round(h * 10) / 10,
            bgColor: theme.surfaceBg,
            borderColor: theme.surfaceBorder,
            borderRadius: 16,
            shadow: 'md',
            zIndex: 5,
            cardData: {
              variant: 'feature',
              eyebrow: it.eyebrow,
              title: it.title,
              body: formatBulletsBlock(it.bullets, it.body),
              badge: it.badge,
              accentColor: it.accentColor || theme.chartPalette[(idx + 1) % theme.chartPalette.length],
              accentPosition: iImg ? 'none' : 'left',
              imageUrl: iImg,
              imageAlt: it.imageAlt || it.title,
              imageLayout: it.imageLayout || (iImg ? 'background' : undefined),
            },
          });
        });
      }
      break;
    }

    // ── 7. COMPARISON CARDS (2 or 3 Balanced Columns + Optional Central Transition Badge & Workflow Diagram) ──
    case 'comparison_cards': {
      layoutTag = 'comparison';
      elements.push(...buildHeaderElements(uid, theme, input));

      const cols = (input.items || []).slice(0, 3);
      const list = cols.length >= 2
        ? cols
        : [
            { eyebrow: 'OPTION A', title: 'Current State', body: formatBulletsBlock(input.bullets, input.body) },
            { eyebrow: 'OPTION B', title: 'Future State', body: 'Streamlined architecture with higher efficiency and scalability.' },
          ];
      const wfNodes = (input.workflowNodes || []).slice(0, 5);
      const hasWorkflow = wfNodes.length >= 2;
      const showCenterOrb = list.length === 2 && Boolean(input.transitionBadge?.trim() || hasWorkflow);
      const gap = showCenterOrb ? 8.4 : 2.6;
      const colW = (88 - gap * (list.length - 1)) / list.length;
      const cardY = 24.5;
      const cardH = hasWorkflow ? 46 : 64;

      list.forEach((col, i) => {
        const accent = col.accentColor || theme.chartPalette[i % theme.chartPalette.length];
        const colImg = col.imageUrl?.trim() || undefined;
        elements.push({
          id: uid(`cmp-${i + 1}`),
          type: 'card',
          content: `${col.title}\n${formatBulletsBlock(col.bullets, col.body)}`,
          x: Math.round((6 + i * (colW + gap)) * 10) / 10,
          y: cardY,
          width: Math.round(colW * 10) / 10,
          height: cardH,
          bgColor: theme.surfaceBg,
          borderColor: i === list.length - 1 ? `${accent}66` : theme.surfaceBorder,
          borderRadius: 16,
          padding: 22,
          shadow: 'md',
          zIndex: 5,
          cardData: {
            variant: 'feature',
            eyebrow: col.eyebrow || `COLUMN ${i + 1}`,
            title: col.title,
            body: formatBulletsBlock(col.bullets, col.body),
            badge: col.badge,
            accentColor: accent,
            accentPosition: colImg ? 'none' : 'top',
            imageUrl: colImg,
            imageAlt: col.imageAlt || col.title,
            imageLayout: col.imageLayout || (colImg ? 'top' : undefined),
          },
        });
      });

      if (showCenterOrb) {
        elements.push({
          id: uid('cmp-transition-orb'),
          type: 'shape',
          shapeKind: 'ellipse',
          content: input.transitionBadge?.trim() || '→',
          x: 47.2,
          y: Math.round((cardY + cardH / 2 - 5) * 10) / 10,
          width: 5.6,
          height: 10,
          bgColor: theme.accentColor,
          borderColor: theme.bgColor,
          borderWidth: 3,
          color: '#FFFFFF',
          fontSize: 16,
          bold: true,
          textAlign: 'center',
          verticalAlign: 'middle',
          shadow: 'glow',
          zIndex: 8,
        });
      }

      if (hasWorkflow) {
        const nCount = wfNodes.length;
        const nGap = 3.2;
        const nW = (88 - nGap * (nCount - 1)) / nCount;
        wfNodes.forEach((node, idx) => {
          const nx = Math.round((6 + idx * (nW + nGap)) * 10) / 10;
          const isHi = node.highlight || idx === Math.floor(nCount / 2);
          elements.push({
            id: uid(`wf-node-${idx + 1}`),
            type: 'card',
            content: `${node.label}${node.sublabel ? `\n${node.sublabel}` : ''}`,
            x: nx,
            y: 74,
            width: Math.round(nW * 10) / 10,
            height: 15.5,
            bgColor: isHi ? `${theme.accentColor}22` : theme.surfaceBg,
            borderColor: isHi ? theme.accentColor : theme.surfaceBorder,
            borderWidth: isHi ? 1.5 : 1,
            borderRadius: 12,
            padding: 10,
            shadow: isHi ? 'glow' : 'sm',
            zIndex: 6,
            cardData: {
              variant: 'callout',
              eyebrow: `0${idx + 1}`,
              title: node.label,
              body: node.sublabel,
              accentColor: isHi ? theme.accentColor : theme.chartPalette[idx % theme.chartPalette.length],
              accentPosition: 'left',
            },
          });
          if (idx < nCount - 1) {
            elements.push({
              id: uid(`wf-arrow-${idx + 1}`),
              type: 'shape',
              shapeKind: 'line_arrow',
              content: '',
              x: Math.round((nx + nW + 0.3) * 10) / 10,
              y: 80.5,
              width: Math.max(1.8, nGap - 0.6),
              height: 3,
              bgColor: theme.accentColor,
              zIndex: 5,
            });
          }
        });
      }
      break;
    }

    // ── 8. IMAGE FEATURE (Framed Rounded Image Beside Structured Cards) ──
    case 'image_feature': {
      layoutTag = 'caption_picture';
      elements.push(...buildHeaderElements(uid, theme, input));

      const imgLeft = input.imagePosition === 'left';
      const imgX = imgLeft ? 6 : 52;
      const contentX = imgLeft ? 50.5 : 6;

      if (hasValidImage) {
        elements.push({
          id: uid('feature-img'),
          morphId: 'feature-hero-img',
          type: 'image',
          content: input.imageUrl!.trim(),
          imageAlt: input.imageAlt || input.title,
          imageFit: 'cover',
          clipShape: input.clipShape && input.clipShape !== 'none' ? input.clipShape : 'rounded_frame',
          x: imgX,
          y: 25,
          width: 42,
          height: 64,
          borderRadius: 18,
          shadow: 'lg',
          zIndex: 5,
        });
      }

      const featureItems = (input.items || []).slice(0, 3);
      if (featureItems.length > 0) {
        const gap = 2.4;
        const h = (64 - gap * (featureItems.length - 1)) / featureItems.length;
        featureItems.forEach((it, idx) => {
          elements.push({
            id: uid(`feat-${idx + 1}`),
            type: 'card',
            content: `${it.title}\n${it.body || ''}`,
            x: contentX,
            y: Math.round((25 + idx * (h + gap)) * 10) / 10,
            width: hasValidImage ? 43.5 : 88,
            height: Math.round(h * 10) / 10,
            bgColor: theme.surfaceBg,
            borderColor: theme.surfaceBorder,
            borderRadius: 14,
            shadow: 'sm',
            zIndex: 5,
            cardData: {
              variant: 'feature',
              eyebrow: it.eyebrow,
              title: it.title,
              body: formatBulletsBlock(it.bullets, it.body),
              badge: it.badge,
              accentColor: it.accentColor || theme.chartPalette[idx % theme.chartPalette.length],
              accentPosition: 'left',
            },
          });
        });
      } else {
        elements.push({
          id: uid('narrative'),
          type: 'card',
          content: formatBulletsBlock(input.bullets, input.body),
          x: contentX,
          y: 25,
          width: hasValidImage ? 43.5 : 88,
          height: 64,
          bgColor: theme.surfaceBg,
          borderColor: theme.surfaceBorder,
          borderRadius: 16,
          padding: 18,
          zIndex: 5,
          cardData: {
            variant: 'callout',
            eyebrow: 'OVERVIEW',
            body: formatBulletsBlock(input.bullets, input.body),
            accentColor: theme.accentColor,
            accentPosition: 'left',
          },
        });
      }
      break;
    }

    // ── 9. PROCESS STEPS (3–4 Numbered Steps With Connectors) ──
    case 'process_steps': {
      layoutTag = 'title_content';
      elements.push(...buildHeaderElements(uid, theme, input));

      const steps = (input.items || []).slice(0, 4);
      const list = steps.length
        ? steps
        : [
            { title: 'Discover', body: 'Define goals, constraints, and baseline metrics.' },
            { title: 'Design', body: 'Architect the solution and align key stakeholders.' },
            { title: 'Deliver', body: 'Execute iteratively and measure impact.' },
          ];
      const count = list.length;
      const gap = 3.2;
      const cardW = (88 - gap * (count - 1)) / count;

      list.forEach((st, i) => {
        const cx = Math.round((6 + i * (cardW + gap)) * 10) / 10;
        const accent = st.accentColor || theme.chartPalette[i % theme.chartPalette.length];

        elements.push({
          id: uid(`step-${i + 1}`),
          type: 'card',
          content: `${st.title}\n${formatBulletsBlock(st.bullets, st.body)}`,
          x: cx,
          y: 28,
          width: Math.round(cardW * 10) / 10,
          height: 58,
          bgColor: theme.surfaceBg,
          borderColor: theme.surfaceBorder,
          borderRadius: 16,
          padding: 16,
          shadow: 'md',
          zIndex: 5,
          cardData: {
            variant: 'feature',
            eyebrow: st.eyebrow || `STEP 0${i + 1}`,
            title: st.title,
            body: formatBulletsBlock(st.bullets, st.body),
            badge: st.badge,
            accentColor: accent,
            accentPosition: 'top',
          },
        });

        if (i < count - 1) {
          elements.push({
            id: uid(`arrow-${i + 1}`),
            type: 'shape',
            shapeKind: 'line_arrow',
            content: '',
            x: Math.round((cx + cardW + 0.3) * 10) / 10,
            y: 55,
            width: Math.max(1.8, gap - 0.6),
            height: 4,
            bgColor: theme.mutedColor,
            zIndex: 4,
          });
        }
      });
      break;
    }

    // ── 10. QUOTE IMPACT (Editorial Pull-Quote With Optional Scrimmed Photo) ──
    case 'quote_impact': {
      layoutTag = 'section_header';
      if (hasValidImage) {
        bgImage = input.imageUrl!.trim();
        bgOverlayGradient = buildAdaptiveScrim('full', theme, input.imageLuminance);
      }
      const quoteText = input.quote?.trim() || input.title;
      elements.push({
        id: uid('quote-card'),
        type: 'card',
        content: quoteText,
        x: 11,
        y: 20,
        width: 78,
        height: 60,
        bgColor: hasValidImage ? 'rgba(15, 23, 42, 0.72)' : theme.surfaceBg,
        borderColor: hasValidImage ? 'rgba(255, 255, 255, 0.18)' : theme.surfaceBorder,
        borderRadius: 20,
        backdropBlur: 10,
        padding: 28,
        color: hasValidImage ? '#FFFFFF' : theme.titleColor,
        shadow: 'lg',
        zIndex: 6,
        cardData: {
          variant: 'quote',
          eyebrow: input.eyebrow || 'KEY INSIGHT',
          title: `“${quoteText.replace(/^[“"]|[”"]$/g, '')}”`,
          body: input.quoteAuthor ? `— ${input.quoteAuthor}` : input.subtitle,
          accentColor: theme.accentColor,
          accentPosition: 'left',
          align: 'left',
        },
      });
      break;
    }

    // ── 11. CLOSING CTA (Impactful Summary / Takeaway Cards / Next Steps Closing Slide) ──
    case 'closing_cta': {
      layoutTag = 'section_header';
      const hasPhoto = hasValidImage;
      if (hasPhoto) {
        bgImage = input.imageUrl!.trim();
        bgOverlayGradient = buildAdaptiveScrim('full', theme, input.imageLuminance);
      }
      const titleClr = hasPhoto ? '#FFFFFF' : theme.titleColor;
      const subClr = hasPhoto ? '#E2E8F0' : theme.bodyColor;
      const takeaways: BlueprintItem[] =
        input.items && input.items.length > 0
          ? input.items.slice(0, 3)
          : input.bullets && input.bullets.length > 0
          ? input.bullets.slice(0, 3).map((b, i) => ({ eyebrow: `0${i + 1}`, title: b }))
          : [];
      const hasTakeaways = takeaways.length > 0;

      if (input.eyebrow?.trim()) {
        elements.push({
          id: uid('eyebrow'),
          type: 'text',
          content: input.eyebrow.trim().toUpperCase(),
          x: 15,
          y: hasTakeaways ? 9 : 20,
          width: 70,
          height: 5,
          fontSize: 11.5,
          bold: true,
          letterSpacing: 1.8,
          color: theme.accentColor,
          textAlign: 'center',
          zIndex: 6,
        });
      }

      elements.push({
        id: uid('title'),
        type: 'title',
        content: input.title || 'Thank You',
        x: 10,
        y: hasTakeaways ? 15 : 28,
        width: 80,
        height: hasTakeaways ? 16 : 24,
        fontSize: clampFontSize(input.title, hasTakeaways ? 38 : 44, 28, 32),
        bold: true,
        color: titleClr,
        fontFamily: theme.fontTitle,
        textAlign: 'center',
        verticalAlign: 'middle',
        lineHeight: 1.12,
        zIndex: 6,
      });

      const supportingCopy = input.subtitle?.trim() || input.body?.trim();
      if (supportingCopy) {
        elements.push({
          id: uid('subtitle'),
          type: 'subtitle',
          content: supportingCopy,
          x: 16,
          y: hasTakeaways ? 32.5 : 54,
          width: 68,
          height: hasTakeaways ? 11 : 14,
          fontSize: hasTakeaways ? 15 : 17,
          color: subClr,
          textAlign: 'center',
          lineHeight: 1.4,
          zIndex: 6,
        });
      }

      if (hasTakeaways) {
        const tGap = 2.4;
        const tW = (88 - tGap * (takeaways.length - 1)) / takeaways.length;
        takeaways.forEach((tk, i) => {
          elements.push({
            id: uid(`takeaway-${i + 1}`),
            type: 'card',
            content: `${tk.title}${tk.body ? `\n${tk.body}` : ''}`,
            x: Math.round((6 + i * (tW + tGap)) * 10) / 10,
            y: 47,
            width: Math.round(tW * 10) / 10,
            height: 25,
            bgColor: hasPhoto ? 'rgba(15, 23, 42, 0.72)' : theme.surfaceBg,
            borderColor: hasPhoto ? 'rgba(255, 255, 255, 0.22)' : theme.surfaceBorder,
            borderRadius: 14,
            backdropBlur: hasPhoto ? 10 : undefined,
            padding: 14,
            color: hasPhoto ? '#FFFFFF' : theme.titleColor,
            shadow: 'md',
            zIndex: 6,
            cardData: {
              variant: 'feature',
              eyebrow: tk.eyebrow || `TAKEAWAY 0${i + 1}`,
              title: tk.title,
              body: formatBulletsBlock(tk.bullets, tk.body),
              badge: tk.badge,
              accentColor: tk.accentColor || theme.chartPalette[i % theme.chartPalette.length],
              accentPosition: 'top',
            },
          });
        });
      }

      if (input.ctaText?.trim() || input.metadata?.trim()) {
        elements.push({
          id: uid('cta-badge'),
          type: 'card',
          content: input.ctaText || input.metadata || '',
          x: 29,
          y: hasTakeaways ? 77 : 72,
          width: 42,
          height: 11,
          bgColor: hasPhoto ? 'rgba(15, 23, 42, 0.82)' : theme.accentSoft,
          borderColor: `${theme.accentColor}AA`,
          borderWidth: 1,
          borderRadius: 999,
          backdropBlur: 8,
          padding: 8,
          color: hasPhoto ? '#FFFFFF' : theme.titleColor,
          zIndex: 6,
          cardData: {
            variant: 'pill',
            title: input.ctaText || input.metadata,
            accentColor: theme.accentColor,
            accentPosition: 'none',
            align: 'center',
          },
        });
      }
      break;
    }
  }

  const effectivePreset: AnimationChoreographyPreset =
    input.animationPreset ||
    (input.motionStyle === 'kinetic_typography'
      ? 'cinematic_reveal'
      : input.motionStyle === 'progressive_infographic' || input.motionStyle === 'timeline_sweep'
      ? 'data_build'
      : 'stagger_cards');

  const resolvedTransition = normalizeTransition(input.transition, archetype, input.motionStyle);
  const shouldTagMorph =
    Boolean(input.morphGroup?.trim()) ||
    resolvedTransition.type === 'morph' ||
    input.motionStyle === 'morph';
  const morphPrefix = input.morphGroup?.trim() || 'deck';

  let cardMorphIdx = 0;
  let imgMorphTagged = false;
  const styledElements = elements.map((el, i) => {
    let next = el;
    if (input.motionStyle === 'card_stack' && next.type === 'card') {
      next = { ...next, rotation: i % 3 === 0 ? -2.2 : i % 3 === 1 ? 0 : 2.2 };
    }
    if (shouldTagMorph && !next.morphId) {
      if (next.type === 'title') {
        next = { ...next, morphId: `${morphPrefix}-title` };
      } else if (next.type === 'subtitle') {
        next = { ...next, morphId: `${morphPrefix}-subtitle` };
      } else if (next.id.includes('eyebrow')) {
        next = { ...next, morphId: `${morphPrefix}-eyebrow` };
      } else if (next.id.includes('accent-bar')) {
        next = { ...next, morphId: `${morphPrefix}-accent` };
      } else if (next.type === 'image' && !imgMorphTagged) {
        imgMorphTagged = true;
        next = { ...next, morphId: `${morphPrefix}-hero-img` };
      } else if (next.type === 'card') {
        next = { ...next, morphId: `${morphPrefix}-card-${cardMorphIdx++}` };
      }
    }
    return next;
  });

  const choreographed = applyChoreography(styledElements, effectivePreset, prefix);

  return {
    id: input.slideId || `sp-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    title: input.title || 'Slide',
    layout: layoutTag,
    theme: theme.id,
    motionStyle: input.motionStyle,
    bgColor,
    bgGradient,
    bgImage,
    bgImageFit: bgImage ? 'cover' : undefined,
    bgImageOpacity: bgImage ? 1 : undefined,
    bgOverlayGradient,
    elements: choreographed,
    transition: resolvedTransition,
    notes: input.notes || '',
    footerText: input.footerText,
    sectionName: input.sectionName,
  };
}

// ============================================================================
// Multi-Slide Morph Animated Sequence Compiler
// (Rotating Wheel, Image Slider, Parallax Pan, Photo Crop Zoom, Card Stack, Split/Merge)
// ============================================================================

export type AnimatedSequenceKind =
  | 'rotating_wheel'
  | 'image_slider'
  | 'parallax_pan'
  | 'zoom_photo_crop'
  | 'card_stack'
  | 'split_merge';

export const ANIMATED_SEQUENCE_KINDS: AnimatedSequenceKind[] = [
  'rotating_wheel',
  'image_slider',
  'parallax_pan',
  'zoom_photo_crop',
  'card_stack',
  'split_merge',
];

export interface AnimatedSequenceStep {
  eyebrow?: string;
  title: string;
  subtitle?: string;
  body?: string;
  badge?: string;
  imageUrl?: string;
  notes?: string;
}

export interface AnimatedSequenceInput {
  sequenceType?: AnimatedSequenceKind;
  sequenceKind?: AnimatedSequenceKind;
  theme?: SlideThemeId | string;
  sectionName?: string;
  bgImage?: string;
  durationMs?: number;
  steps: AnimatedSequenceStep[];
  slideIdPrefix?: string;
  elementIdPrefix?: string;
}

/**
 * Generates 2–5 linked SlidePages sharing stable `morphId` keys so both Docium Presenter
 * (WAAPI FLIP interpolation) and exported Microsoft PowerPoint (.pptx `!!morphId` + `<p16:morph>`)
 * execute smooth, continuous cinematic transformations across slides.
 */
export function compileAnimatedSequence(input: AnimatedSequenceInput): SlidePage[] {
  const seqType: AnimatedSequenceKind = input.sequenceType || input.sequenceKind || 'rotating_wheel';
  const theme = getThemeDefinition(input.theme);
  const steps = (input.steps || []).slice(0, 5);
  if (steps.length < 2) {
    steps.push(
      steps[0] || { title: 'Scene 1', subtitle: 'Opening focal state', body: 'Introductory frame.' },
      { title: 'Scene 2', subtitle: 'Transformed focal state', body: 'Next phase revealed via Morph.' }
    );
  }
  const dur = Math.max(500, input.durationMs ?? 850);
  const sPrefix = input.slideIdPrefix?.trim() || `sp-seq-${Date.now()}`;
  const ePrefix = input.elementIdPrefix?.trim() || `el-seq-${Date.now()}`;
  const ambientGlow = theme.isDark
    ? `radial-gradient(circle at 82% 18%, ${theme.accentColor}22 0%, transparent 48%), radial-gradient(circle at 12% 88%, ${theme.chartPalette[1] || theme.accentColor}16 0%, transparent 44%)`
    : `radial-gradient(circle at 88% 12%, ${theme.accentColor}14 0%, transparent 45%)`;

  const motionMap: Record<AnimatedSequenceKind, SlideMotionStyle> = {
    rotating_wheel: 'rotating_wheel',
    image_slider: 'image_slider',
    parallax_pan: 'parallax',
    zoom_photo_crop: 'photo_crop',
    card_stack: 'card_stack',
    split_merge: 'split_merge',
  };

  return steps.map((step, sIdx) => {
    const els: SlideElement[] = [];
    const eid = (tag: string) => `${ePrefix}-s${sIdx + 1}-${tag}`;
    const hasBgPhoto = Boolean(input.bgImage);
    const titleClr = hasBgPhoto ? '#FFFFFF' : theme.titleColor;
    const bodyClr = hasBgPhoto ? '#E2E8F0' : theme.bodyColor;

    if (seqType === 'rotating_wheel') {
      // Concentric counter-rotating rings anchored on right side (Dream Liu rotating hub pattern)
      els.push(
        {
          id: eid('wheel-outer'),
          morphId: `${ePrefix}-wheel-outer`,
          type: 'shape',
          shapeKind: 'ellipse',
          content: '',
          x: 57,
          y: -4,
          width: 60,
          height: 108,
          rotation: sIdx * 72,
          bgColor: 'transparent',
          borderColor: `${theme.accentColor}55`,
          borderWidth: 2,
          zIndex: 2,
        },
        {
          id: eid('wheel-inner'),
          morphId: `${ePrefix}-wheel-inner`,
          type: 'shape',
          shapeKind: 'ellipse',
          content: '',
          x: 68,
          y: 16,
          width: 38,
          height: 68,
          rotation: -sIdx * 110,
          bgColor: theme.surfaceBg,
          borderColor: theme.accentColor,
          borderWidth: 2,
          zIndex: 3,
        }
      );

      // Orbiting step nodes around hub perimeter (active node rotates to focal 9-o'clock position)
      steps.forEach((st, nIdx) => {
        const rel = nIdx - sIdx;
        const angleRad = Math.PI + rel * 0.72; // PI = 9 o'clock focal point
        const isActive = nIdx === sIdx;
        const rx = 28;
        const ry = 42;
        const cx = 86 + rx * Math.cos(angleRad);
        const cy = 50 + ry * Math.sin(angleRad);
        const w = isActive ? 14 : 9;
        const h = isActive ? 24 : 15;
        if (st.imageUrl) {
          els.push({
            id: eid(`node-img-${nIdx}`),
            morphId: `${ePrefix}-node-${nIdx}`,
            type: 'image',
            content: st.imageUrl,
            imageAlt: st.title,
            imageFit: 'cover',
            clipShape: 'circle',
            x: Math.round((cx - w / 2) * 10) / 10,
            y: Math.round((cy - h / 2) * 10) / 10,
            width: w,
            height: h,
            borderRadius: 999,
            shadow: isActive ? 'lg' : 'sm',
            opacity: isActive ? 1 : 0.65,
            zIndex: isActive ? 8 : 5,
          });
        } else {
          els.push({
            id: eid(`node-${nIdx}`),
            morphId: `${ePrefix}-node-${nIdx}`,
            type: 'card',
            content: `0${nIdx + 1}`,
            x: Math.round((cx - w / 2) * 10) / 10,
            y: Math.round((cy - h / 2) * 10) / 10,
            width: w,
            height: h,
            bgColor: isActive ? theme.accentColor : theme.surfaceBg,
            borderColor: theme.accentColor,
            borderWidth: isActive ? 2 : 1,
            borderRadius: 999,
            color: isActive ? theme.accentText : theme.titleColor,
            opacity: isActive ? 1 : 0.7,
            zIndex: isActive ? 8 : 5,
            cardData: {
              variant: 'pill',
              title: `0${nIdx + 1}`,
              accentColor: isActive ? theme.accentText : theme.accentColor,
              accentPosition: 'none',
              align: 'center',
            },
          });
        }
      });

      // Left editorial focal typography
      els.push(
        {
          id: eid('eyebrow'),
          morphId: `${ePrefix}-eyebrow`,
          type: 'text',
          content: (step.eyebrow || `PHASE 0${sIdx + 1} / 0${steps.length}`).toUpperCase(),
          x: 7,
          y: 18,
          width: 44,
          height: 5,
          fontSize: 11,
          bold: true,
          letterSpacing: 1.5,
          padding: 0,
          color: theme.accentColor,
          zIndex: 7,
        },
        {
          id: eid('title'),
          type: 'title',
          content: step.title,
          x: 7,
          y: 25,
          width: 45,
          height: 22,
          fontSize: clampFontSize(step.title, 34, 24, 30),
          bold: true,
          padding: 0,
          color: titleClr,
          fontFamily: theme.fontTitle,
          lineHeight: 1.15,
          zIndex: 7,
        },
        {
          id: eid('body-card'),
          morphId: `${ePrefix}-body-card`,
          type: 'card',
          content: step.body || step.subtitle || '',
          x: 7,
          y: 50,
          width: 44,
          height: 32,
          bgColor: theme.surfaceBg,
          borderColor: theme.surfaceBorder,
          borderRadius: 16,
          zIndex: 7,
          cardData: {
            variant: 'feature',
            title: step.subtitle,
            body: step.body,
            badge: step.badge || `0${sIdx + 1}`,
            accentColor: theme.chartPalette[sIdx % theme.chartPalette.length],
            accentPosition: 'left',
          },
        }
      );
    } else if (seqType === 'image_slider') {
      // Knowledge for Future segmented tall rounded vertical image strips + left circular thumbnails
      const count = steps.length;
      const activeStripW = 40;
      const collapsedW = Math.max(6.2, Math.round(((56 - activeStripW - (count - 1) * 1.4) / Math.max(1, count - 1)) * 10) / 10);
      let sx = 39;

      steps.forEach((st, idx) => {
        const isActive = idx === sIdx;
        const sw = isActive ? activeStripW : collapsedW;
        const sh = isActive ? 78 : 66;
        const sy = isActive ? 11 : 17;

        // Left circular thumbnail indicator
        els.push(
          st.imageUrl
            ? {
                id: eid(`thumb-${idx}`),
                morphId: `${ePrefix}-thumb-${idx}`,
                type: 'image',
                content: st.imageUrl,
                imageAlt: st.title,
                imageFit: 'cover',
                clipShape: 'circle',
                x: 4.5,
                y: 18 + idx * 14.5,
                width: isActive ? 6.4 : 5,
                height: isActive ? 11.4 : 9,
                opacity: isActive ? 1 : 0.45,
                shadow: isActive ? 'md' : 'none',
                zIndex: 7,
              }
            : {
                id: eid(`thumb-${idx}`),
                morphId: `${ePrefix}-thumb-${idx}`,
                type: 'shape',
                shapeKind: 'ellipse',
                content: String(idx + 1),
                x: 4.5,
                y: 18 + idx * 14.5,
                width: isActive ? 6 : 4.8,
                height: isActive ? 10.6 : 8.5,
                bgColor: isActive ? theme.accentColor : theme.surfaceBg,
                borderColor: theme.accentColor,
                borderWidth: 1,
                color: isActive ? theme.accentText : theme.titleColor,
                fontSize: 12,
                bold: true,
                opacity: isActive ? 1 : 0.55,
                zIndex: 7,
              }
        );

        // Tall rounded vertical strip panel (expands/collapses smoothly via Morph)
        if (st.imageUrl) {
          els.push({
            id: eid(`strip-${idx}`),
            morphId: `${ePrefix}-strip-${idx}`,
            type: 'image',
            content: st.imageUrl,
            imageAlt: st.title,
            imageFit: 'cover',
            clipShape: 'strip',
            imageOffsetX: isActive ? 50 : 35,
            x: Math.round(sx * 10) / 10,
            y: sy,
            width: sw,
            height: sh,
            borderRadius: 24,
            opacity: isActive ? 1 : 0.62,
            shadow: isActive ? 'lg' : 'sm',
            zIndex: isActive ? 7 : 4,
          });
        } else {
          els.push({
            id: eid(`strip-${idx}`),
            morphId: `${ePrefix}-strip-${idx}`,
            type: 'card',
            content: st.title,
            x: Math.round(sx * 10) / 10,
            y: sy,
            width: sw,
            height: sh,
            bgColor: isActive ? theme.cardBg : theme.surfaceBg,
            borderColor: isActive ? theme.accentColor : theme.surfaceBorder,
            borderRadius: 24,
            opacity: isActive ? 1 : 0.6,
            zIndex: isActive ? 7 : 4,
            cardData: {
              variant: 'feature',
              eyebrow: isActive ? `0${idx + 1}` : undefined,
              title: isActive ? st.title : '',
              body: isActive ? st.body : '',
              accentColor: theme.chartPalette[idx % theme.chartPalette.length],
              accentPosition: 'top',
            },
          });
        }
        sx += sw + 1.4;
      });

      // Left narrative copy column
      els.push(
        {
          id: eid('eyebrow'),
          morphId: `${ePrefix}-slider-eyebrow`,
          type: 'text',
          content: (step.eyebrow || `GALLERY 0${sIdx + 1}`).toUpperCase(),
          x: 13.5,
          y: 20,
          width: 23,
          height: 4.5,
          fontSize: 10.5,
          bold: true,
          letterSpacing: 1.4,
          padding: 0,
          color: theme.accentColor,
          zIndex: 8,
        },
        {
          id: eid('title'),
          type: 'title',
          content: step.title,
          x: 13.5,
          y: 26,
          width: 23.5,
          height: 22,
          fontSize: clampFontSize(step.title, 28, 20, 22),
          bold: true,
          padding: 0,
          color: titleClr,
          fontFamily: theme.fontTitle,
          lineHeight: 1.15,
          zIndex: 8,
        },
        {
          id: eid('body'),
          type: 'text',
          content: step.body || step.subtitle || '',
          x: 13.5,
          y: 50,
          width: 23.5,
          height: 34,
          fontSize: 13.5,
          padding: 0,
          color: bodyClr,
          lineHeight: 1.5,
          zIndex: 8,
        }
      );
    } else if (seqType === 'zoom_photo_crop') {
      // Masked shape image morphing smoothly between Arch/Circle frame -> Full-bleed -> Split Crop
      const heroImg = step.imageUrl || steps[0]?.imageUrl || input.bgImage;
      const mode = sIdx % 3;
      if (heroImg) {
        els.push({
          id: eid('crop-hero'),
          morphId: `${ePrefix}-crop-hero`,
          type: 'image',
          content: heroImg,
          imageAlt: step.title,
          imageFit: 'cover',
          clipShape: mode === 0 ? 'arch' : mode === 1 ? 'none' : 'rounded_frame',
          imageZoom: mode === 0 ? 1.14 : mode === 1 ? 1.0 : 1.08,
          x: mode === 0 ? 54 : mode === 1 ? 0 : 6,
          y: mode === 0 ? 11 : mode === 1 ? 0 : 14,
          width: mode === 0 ? 39 : mode === 1 ? 100 : 42,
          height: mode === 0 ? 78 : mode === 1 ? 100 : 72,
          borderRadius: mode === 1 ? 0 : 20,
          shadow: mode === 1 ? 'none' : 'lg',
          zIndex: mode === 1 ? 2 : 6,
        });
      }
      els.push({
        id: eid('crop-card'),
        morphId: `${ePrefix}-crop-card`,
        type: 'card',
        content: step.title,
        x: mode === 0 ? 6 : mode === 1 ? 7 : 52,
        y: mode === 0 ? 22 : mode === 1 ? 58 : 22,
        width: mode === 0 ? 44 : mode === 1 ? 58 : 42,
        height: mode === 0 ? 56 : mode === 1 ? 32 : 56,
        bgColor: mode === 1 ? 'rgba(10, 15, 28, 0.80)' : theme.surfaceBg,
        borderColor: mode === 1 ? 'rgba(255,255,255,0.18)' : theme.surfaceBorder,
        borderRadius: 18,
        backdropBlur: 10,
        color: mode === 1 ? '#FFFFFF' : theme.titleColor,
        zIndex: 8,
        cardData: {
          variant: 'feature',
          eyebrow: step.eyebrow || `FOCUS 0${sIdx + 1}`,
          title: step.title,
          body: step.body || step.subtitle,
          badge: step.badge,
          accentColor: theme.accentColor,
          accentPosition: 'left',
        },
      });
    } else if (seqType === 'card_stack') {
      // Left headline + right fanned stack dealing the active card to the front via Morph
      els.push(
        {
          id: eid('eyebrow'),
          morphId: `${ePrefix}-stack-eyebrow`,
          type: 'text',
          content: (step.eyebrow || `CARD 0${sIdx + 1} OF 0${steps.length}`).toUpperCase(),
          x: 6,
          y: 20,
          width: 34,
          height: 5,
          fontSize: 11,
          bold: true,
          letterSpacing: 1.4,
          padding: 0,
          color: theme.accentColor,
          zIndex: 6,
        },
        {
          id: eid('title'),
          type: 'title',
          content: step.title,
          x: 6,
          y: 27,
          width: 34,
          height: 24,
          fontSize: clampFontSize(step.title, 32, 22, 24),
          bold: true,
          padding: 0,
          color: titleClr,
          fontFamily: theme.fontTitle,
          lineHeight: 1.15,
          zIndex: 6,
        },
        {
          id: eid('sub'),
          type: 'subtitle',
          content: step.subtitle || '',
          x: 6,
          y: 53,
          width: 34,
          height: 24,
          fontSize: 15,
          padding: 0,
          color: bodyClr,
          zIndex: 6,
        }
      );

      steps.forEach((st, cIdx) => {
        const delta = cIdx - sIdx;
        const isActive = delta === 0;
        els.push({
          id: eid(`stack-${cIdx}`),
          morphId: `${ePrefix}-stack-${cIdx}`,
          type: 'card',
          content: st.title,
          x: isActive ? 45 : 49 + delta * 3.5,
          y: isActive ? 17 : 20 + Math.abs(delta) * 2.5,
          width: isActive ? 46 : 42,
          height: isActive ? 66 : 60,
          rotation: isActive ? 0 : delta * 6.5,
          opacity: isActive ? 1 : Math.max(0.28, 0.72 - Math.abs(delta) * 0.18),
          bgColor: isActive ? theme.cardBg : theme.surfaceBg,
          borderColor: isActive ? theme.accentColor : theme.surfaceBorder,
          borderRadius: 18,
          shadow: isActive ? 'lg' : 'sm',
          zIndex: isActive ? 12 : Math.max(3, 10 - Math.abs(delta)),
          cardData: {
            variant: 'feature',
            eyebrow: st.eyebrow || `0${cIdx + 1}`,
            title: st.title,
            body: st.body || st.subtitle,
            badge: st.badge,
            accentColor: theme.chartPalette[cIdx % theme.chartPalette.length],
            accentPosition: 'top',
          },
        });
      });
    } else if (seqType === 'split_merge') {
      // Step 0 = unified center monolith, middle steps = split multi-column detail, final = merged synthesis
      const isMerged = sIdx === 0 || (steps.length >= 3 && sIdx === steps.length - 1);
      els.push({
        id: eid('sm-core'),
        morphId: `${ePrefix}-sm-core`,
        type: 'card',
        content: step.title,
        x: isMerged ? 18 : 6,
        y: isMerged ? 22 : 7,
        width: isMerged ? 64 : 88,
        height: isMerged ? 56 : 16,
        bgColor: theme.cardBg,
        borderColor: theme.accentColor,
        borderRadius: 18,
        shadow: 'lg',
        zIndex: 8,
        cardData: {
          variant: 'feature',
          eyebrow: step.eyebrow || (sIdx === 0 ? 'UNIFIED OVERVIEW' : isMerged ? 'SYNTHESIS' : 'BREAKDOWN'),
          title: step.title,
          body: step.subtitle || (isMerged ? step.body : undefined),
          accentColor: theme.accentColor,
          accentPosition: isMerged ? 'top' : 'left',
          align: isMerged ? 'center' : 'left',
        },
      });

      const parts = steps.slice(0, 3);
      const gap = 2.4;
      const cw = (88 - gap * (parts.length - 1)) / parts.length;
      parts.forEach((p, pi) => {
        els.push({
          id: eid(`sm-part-${pi}`),
          morphId: `${ePrefix}-sm-part-${pi}`,
          type: 'card',
          content: p.title,
          x: isMerged ? 38 : Math.round((6 + pi * (cw + gap)) * 10) / 10,
          y: isMerged ? 38 : 28,
          width: isMerged ? 24 : Math.round(cw * 10) / 10,
          height: isMerged ? 22 : 58,
          opacity: isMerged ? 0.04 : pi === sIdx - 1 || !isMerged ? 1 : 0.85,
          bgColor: theme.surfaceBg,
          borderColor: pi === sIdx - 1 ? theme.accentColor : theme.surfaceBorder,
          borderRadius: 16,
          zIndex: isMerged ? 2 : 7,
          cardData: {
            variant: 'feature',
            eyebrow: `PILLAR 0${pi + 1}`,
            title: p.title,
            body: p.body || p.subtitle,
            accentColor: theme.chartPalette[pi % theme.chartPalette.length],
            accentPosition: 'top',
          },
        });
      });
    } else {
      // parallax_pan: midground orbs move at 45% speed, foreground cards pan across at 100% speed
      els.push(
        {
          id: eid('para-orb-1'),
          morphId: `${ePrefix}-para-orb-1`,
          type: 'shape',
          shapeKind: 'ellipse',
          content: '',
          x: 72 - sIdx * 18,
          y: -10,
          width: 34,
          height: 58,
          bgColor: theme.accentColor,
          opacity: 0.14,
          zIndex: 1,
        },
        {
          id: eid('para-orb-2'),
          morphId: `${ePrefix}-para-orb-2`,
          type: 'shape',
          shapeKind: 'ellipse',
          content: '',
          x: 16 - sIdx * 14,
          y: 66,
          width: 28,
          height: 48,
          bgColor: theme.chartPalette[1] || theme.accentColor,
          opacity: 0.12,
          zIndex: 1,
        }
      );

      steps.forEach((st, pIdx) => {
        const offsetX = 7 + (pIdx - sIdx) * 96;
        els.push({
          id: eid(`para-card-${pIdx}`),
          morphId: `${ePrefix}-para-card-${pIdx}`,
          type: 'card',
          content: st.title,
          x: offsetX,
          y: 16,
          width: 86,
          height: 68,
          opacity: pIdx === sIdx ? 1 : 0.35,
          bgColor: theme.surfaceBg,
          borderColor: theme.surfaceBorder,
          borderRadius: 20,
          padding: 26,
          shadow: 'lg',
          zIndex: pIdx === sIdx ? 8 : 4,
          cardData: {
            variant: 'feature',
            eyebrow: st.eyebrow || `CHAPTER 0${pIdx + 1}`,
            title: st.title,
            body: [st.subtitle, st.body].filter(Boolean).join('\n\n'),
            badge: st.badge,
            accentColor: theme.chartPalette[pIdx % theme.chartPalette.length],
            accentPosition: 'left',
          },
        });
      });
    }

    return {
      id: `${sPrefix}-${sIdx + 1}`,
      title: step.title || `Scene ${sIdx + 1}`,
      layout: 'blank',
      theme: theme.id,
      motionStyle: motionMap[seqType],
      bgColor: theme.bgColor,
      bgGradient: theme.bgGradient,
      bgImage: input.bgImage,
      bgImageFit: input.bgImage ? 'cover' : undefined,
      bgImageOpacity: input.bgImage ? 1 : undefined,
      bgOverlayGradient: input.bgImage ? theme.scrimLeft : ambientGlow,
      elements: els,
      transition: {
        type: 'morph',
        durationMs: dur,
        advanceOnClick: true,
      },
      notes: step.notes || '',
      sectionName: sIdx === 0 ? input.sectionName : undefined,
    };
  });
}

