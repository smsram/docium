import {
  PresentationItem,
  SlideAnimationCategory,
  SlideAnimationDirection,
  SlideAnimationEffect,
  SlideElement,
  SlideLayoutType,
  SlidePage,
  SlideShapeKind,
  SlideThemeId,
  SlideTransitionType,
} from '@/lib/types';

export interface SlideAnimationCatalogEntry {
  id: SlideAnimationEffect;
  name: string;
  category: SlideAnimationCategory;
  defaultDurationMs: number;
  supportsDirection?: boolean;
  description: string;
}

export const SLIDE_ANIMATION_CATALOG: SlideAnimationCatalogEntry[] = [
  // Entrance (16)
  { id: 'appear', name: 'Appear', category: 'entrance', defaultDurationMs: 120, description: 'Instant visibility appearance' },
  { id: 'fade', name: 'Fade', category: 'entrance', defaultDurationMs: 500, description: 'Smooth opacity fade in' },
  { id: 'fly_in', name: 'Fly In', category: 'entrance', defaultDurationMs: 550, supportsDirection: true, description: 'Slides in from outside the frame' },
  { id: 'float_in', name: 'Float In', category: 'entrance', defaultDurationMs: 750, supportsDirection: true, description: 'Gently floats upward with fade' },
  { id: 'split', name: 'Split', category: 'entrance', defaultDurationMs: 550, supportsDirection: true, description: 'Reveals from center outward' },
  { id: 'wipe', name: 'Wipe', category: 'entrance', defaultDurationMs: 550, supportsDirection: true, description: 'Wipes linearly across the object' },
  { id: 'shape', name: 'Shape', category: 'entrance', defaultDurationMs: 650, description: 'Iris circular reveal' },
  { id: 'wheel', name: 'Wheel', category: 'entrance', defaultDurationMs: 700, description: 'Radial clock sweep reveal' },
  { id: 'random_bars', name: 'Random Bars', category: 'entrance', defaultDurationMs: 650, description: 'Venetian horizontal reveal' },
  { id: 'grow_turn', name: 'Grow & Turn', category: 'entrance', defaultDurationMs: 650, description: 'Scales up while rotating smoothly' },
  { id: 'zoom', name: 'Zoom', category: 'entrance', defaultDurationMs: 500, description: 'Zooms in from center point' },
  { id: 'swivel', name: 'Swivel', category: 'entrance', defaultDurationMs: 700, description: '3D horizontal Y-axis flip reveal' },
  { id: 'bounce', name: 'Bounce', category: 'entrance', defaultDurationMs: 850, description: 'Drops in with spring bounce' },
  { id: 'expand', name: 'Expand', category: 'entrance', defaultDurationMs: 600, description: 'Expands horizontally with fade' },
  { id: 'rise_up', name: 'Rise Up', category: 'entrance', defaultDurationMs: 700, description: 'Rises crisply into final slot' },
  { id: 'drop', name: 'Drop', category: 'entrance', defaultDurationMs: 650, description: 'Drops smoothly from above' },

  // Emphasis (11)
  { id: 'pulse', name: 'Pulse', category: 'emphasis', defaultDurationMs: 600, description: 'Quick attention scale pulse' },
  { id: 'color_pulse', name: 'Color Pulse', category: 'emphasis', defaultDurationMs: 750, description: 'Brief accent glow highlight' },
  { id: 'teeter', name: 'Teeter', category: 'emphasis', defaultDurationMs: 650, description: 'Playful tilt back and forth' },
  { id: 'spin', name: 'Spin', category: 'emphasis', defaultDurationMs: 800, description: 'Full 360° clockwise rotation' },
  { id: 'grow_shrink', name: 'Grow / Shrink', category: 'emphasis', defaultDurationMs: 700, description: 'Enlarges then settles back' },
  { id: 'desaturate', name: 'Desaturate', category: 'emphasis', defaultDurationMs: 700, description: 'Mutes color vibrancy smoothly' },
  { id: 'darken', name: 'Darken', category: 'emphasis', defaultDurationMs: 700, description: 'Dims brightness for contrast' },
  { id: 'lighten', name: 'Lighten', category: 'emphasis', defaultDurationMs: 700, description: 'Brightens element tone' },
  { id: 'transparency', name: 'Transparency', category: 'emphasis', defaultDurationMs: 650, description: 'Translucent ghost emphasis' },
  { id: 'object_color', name: 'Object Color', category: 'emphasis', defaultDurationMs: 700, description: 'Hue shift accent highlight' },
  { id: 'wave', name: 'Wave', category: 'emphasis', defaultDurationMs: 750, description: 'Ripple bobbing vertical motion' },

  // Exit (12)
  { id: 'disappear', name: 'Disappear', category: 'exit', defaultDurationMs: 120, description: 'Instant hide exit' },
  { id: 'fade_out', name: 'Fade Out', category: 'exit', defaultDurationMs: 500, description: 'Smooth fade to invisible' },
  { id: 'fly_out', name: 'Fly Out', category: 'exit', defaultDurationMs: 550, supportsDirection: true, description: 'Slides off the canvas' },
  { id: 'float_out', name: 'Float Out', category: 'exit', defaultDurationMs: 750, supportsDirection: true, description: 'Floats upward while fading out' },
  { id: 'split_out', name: 'Split Out', category: 'exit', defaultDurationMs: 550, description: 'Collapses toward center line' },
  { id: 'wipe_out', name: 'Wipe Out', category: 'exit', defaultDurationMs: 550, supportsDirection: true, description: 'Wipes away cleanly' },
  { id: 'shape_out', name: 'Shape Out', category: 'exit', defaultDurationMs: 650, description: 'Circular iris collapse' },
  { id: 'wheel_out', name: 'Wheel Out', category: 'exit', defaultDurationMs: 700, description: 'Radial wipe out' },
  { id: 'shrink_turn', name: 'Shrink & Turn', category: 'exit', defaultDurationMs: 650, description: 'Spins down into nothing' },
  { id: 'zoom_out', name: 'Zoom Out', category: 'exit', defaultDurationMs: 500, description: 'Shrinks smoothly to center' },
  { id: 'swivel_out', name: 'Swivel Out', category: 'exit', defaultDurationMs: 700, description: '3D swivel vanish' },
  { id: 'bounce_out', name: 'Bounce Out', category: 'exit', defaultDurationMs: 800, description: 'Bounces out below slide' },

  // Motion Paths (8)
  { id: 'path_right', name: 'Move Right', category: 'motion', defaultDurationMs: 900, description: 'Translates horizontally right' },
  { id: 'path_left', name: 'Move Left', category: 'motion', defaultDurationMs: 900, description: 'Translates horizontally left' },
  { id: 'path_up', name: 'Move Up', category: 'motion', defaultDurationMs: 900, description: 'Translates vertically upward' },
  { id: 'path_down', name: 'Move Down', category: 'motion', defaultDurationMs: 900, description: 'Translates vertically downward' },
  { id: 'path_diagonal', name: 'Diagonal Drift', category: 'motion', defaultDurationMs: 1000, description: 'Moves diagonally across slide' },
  { id: 'path_arc', name: 'Arc Curve', category: 'motion', defaultDurationMs: 1100, description: 'Curved arc path across slide' },
  { id: 'path_loop', name: 'Loop Path', category: 'motion', defaultDurationMs: 1200, description: 'Circular orbital motion' },
  { id: 'path_custom', name: 'Custom Offset', category: 'motion', defaultDurationMs: 1000, description: 'Moves by custom X/Y % delta' },
];

export interface SlideTransitionCatalogEntry {
  id: SlideTransitionType;
  name: string;
  category: 'Subtle' | 'Exciting' | 'Dynamic';
  defaultDurationMs: number;
}

export const SLIDE_TRANSITION_CATALOG: SlideTransitionCatalogEntry[] = [
  { id: 'none', name: 'None', category: 'Subtle', defaultDurationMs: 0 },
  { id: 'cut', name: 'Cut', category: 'Subtle', defaultDurationMs: 120 },
  { id: 'fade', name: 'Fade', category: 'Subtle', defaultDurationMs: 500 },
  { id: 'push', name: 'Push', category: 'Subtle', defaultDurationMs: 550 },
  { id: 'wipe', name: 'Wipe', category: 'Subtle', defaultDurationMs: 550 },
  { id: 'split', name: 'Split', category: 'Subtle', defaultDurationMs: 550 },
  { id: 'reveal', name: 'Reveal', category: 'Subtle', defaultDurationMs: 600 },
  { id: 'random_bars', name: 'Random Bars', category: 'Subtle', defaultDurationMs: 650 },
  { id: 'shape', name: 'Shape', category: 'Subtle', defaultDurationMs: 650 },
  { id: 'uncover', name: 'Uncover', category: 'Subtle', defaultDurationMs: 550 },
  { id: 'cover', name: 'Cover', category: 'Subtle', defaultDurationMs: 550 },
  { id: 'flash', name: 'Flash', category: 'Subtle', defaultDurationMs: 450 },
  { id: 'dissolve', name: 'Dissolve', category: 'Exciting', defaultDurationMs: 600 },
  { id: 'blinds', name: 'Blinds', category: 'Exciting', defaultDurationMs: 650 },
  { id: 'clock', name: 'Clock', category: 'Exciting', defaultDurationMs: 700 },
  { id: 'morph', name: 'Morph', category: 'Dynamic', defaultDurationMs: 750 },
  { id: 'zoom', name: 'Zoom', category: 'Dynamic', defaultDurationMs: 600 },
  { id: 'flip', name: 'Flip', category: 'Dynamic', defaultDurationMs: 700 },
  { id: 'cube', name: 'Cube 3D', category: 'Dynamic', defaultDurationMs: 750 },
];

export interface SlideThemeDefinition {
  id: SlideThemeId;
  name: string;
  bgColor: string;
  bgGradient?: string;
  titleColor: string;
  bodyColor: string;
  mutedColor: string;
  accentColor: string;
  cardBg: string;
  fontTitle: string;
  fontBody: string;
}

export const SLIDE_THEMES: Record<SlideThemeId, SlideThemeDefinition> = {
  docium_emerald: {
    id: 'docium_emerald',
    name: 'Docium Emerald',
    bgColor: '#FFFFFF',
    bgGradient: 'linear-gradient(135deg, #FFFFFF 0%, #F4F9F6 100%)',
    titleColor: '#1E4D3A',
    bodyColor: '#171C19',
    mutedColor: '#5B6A62',
    accentColor: '#245C45',
    cardBg: '#EAF2ED',
    fontTitle: 'Calibri, Aptos, sans-serif',
    fontBody: 'Calibri, Aptos, sans-serif',
  },
  clean_light: {
    id: 'clean_light',
    name: 'Minimal White',
    bgColor: '#FFFFFF',
    titleColor: '#111827',
    bodyColor: '#374151',
    mutedColor: '#6B7280',
    accentColor: '#2563EB',
    cardBg: '#F3F4F6',
    fontTitle: 'Arial, Helvetica, sans-serif',
    fontBody: 'Arial, Helvetica, sans-serif',
  },
  midnight_slate: {
    id: 'midnight_slate',
    name: 'Midnight Slate',
    bgColor: '#0F172A',
    bgGradient: 'linear-gradient(135deg, #0F172A 0%, #1E293B 100%)',
    titleColor: '#F8FAFC',
    bodyColor: '#CBD5E1',
    mutedColor: '#94A3B8',
    accentColor: '#38BDF8',
    cardBg: '#1E293B',
    fontTitle: '"Segoe UI", Inter, sans-serif',
    fontBody: '"Segoe UI", Inter, sans-serif',
  },
  warm_editorial: {
    id: 'warm_editorial',
    name: 'Warm Editorial',
    bgColor: '#FAF7F0',
    bgGradient: 'linear-gradient(135deg, #FCFBF7 0%, #F3EDE0 100%)',
    titleColor: '#2C241E',
    bodyColor: '#43382E',
    mutedColor: '#7A6B5D',
    accentColor: '#B45309',
    cardBg: '#EFE7D6',
    fontTitle: 'Georgia, Cambria, serif',
    fontBody: 'Calibri, sans-serif',
  },
  royal_indigo: {
    id: 'royal_indigo',
    name: 'Royal Indigo',
    bgColor: '#FFFFFF',
    bgGradient: 'linear-gradient(135deg, #EEF2FF 0%, #FFFFFF 65%, #F5F3FF 100%)',
    titleColor: '#312E81',
    bodyColor: '#1E1B4B',
    mutedColor: '#6366F1',
    accentColor: '#4F46E5',
    cardBg: '#E0E7FF',
    fontTitle: 'Aptos, Calibri, sans-serif',
    fontBody: 'Aptos, Calibri, sans-serif',
  },
  amber_horizon: {
    id: 'amber_horizon',
    name: 'Amber Pitch',
    bgColor: '#18181B',
    bgGradient: 'linear-gradient(135deg, #18181B 0%, #27272A 100%)',
    titleColor: '#FBBF24',
    bodyColor: '#F4F4F5',
    mutedColor: '#A1A1AA',
    accentColor: '#F59E0B',
    cardBg: '#27272A',
    fontTitle: 'Arial, sans-serif',
    fontBody: 'Arial, sans-serif',
  },
  monochrome_noir: {
    id: 'monochrome_noir',
    name: 'Studio Noir',
    bgColor: '#0A0A0A',
    titleColor: '#FFFFFF',
    bodyColor: '#D4D4D8',
    mutedColor: '#71717A',
    accentColor: '#10B981',
    cardBg: '#18181B',
    fontTitle: 'Helvetica, Arial, sans-serif',
    fontBody: 'Helvetica, Arial, sans-serif',
  },
};

export interface SlideLayoutMeta {
  id: SlideLayoutType;
  name: string;
  description: string;
}

export const SLIDE_LAYOUTS: SlideLayoutMeta[] = [
  { id: 'title', name: 'Title Slide', description: 'Centered hero title + subtitle' },
  { id: 'title_content', name: 'Title & Content', description: 'Header bar + full content canvas' },
  { id: 'section_header', name: 'Section Header', description: 'Bold divider title & kicker' },
  { id: 'two_content', name: 'Two Content', description: 'Title + side-by-side columns' },
  { id: 'comparison', name: 'Comparison', description: 'Title + two labeled comparison cards' },
  { id: 'title_only', name: 'Title Only', description: 'Clean header with open canvas' },
  { id: 'blank', name: 'Blank Canvas', description: 'Empty canvas for custom objects' },
  { id: 'caption_picture', name: 'Picture & Caption', description: 'Split narrative + media placeholder' },
  { id: 'big_number', name: 'Big Metric', description: 'Large KPI callout + commentary' },
];

export const SLIDE_SHAPE_CATEGORIES: Array<{
  category: string;
  shapes: Array<{ kind: SlideShapeKind; label: string }>;
}> = [
  {
    category: 'Basic Shapes',
    shapes: [
      { kind: 'rectangle', label: 'Rectangle' },
      { kind: 'rounded_rect', label: 'Rounded Rect' },
      { kind: 'ellipse', label: 'Circle / Oval' },
      { kind: 'triangle', label: 'Triangle' },
      { kind: 'right_triangle', label: 'Right Triangle' },
      { kind: 'diamond', label: 'Diamond' },
      { kind: 'pentagon', label: 'Pentagon' },
      { kind: 'hexagon', label: 'Hexagon' },
      { kind: 'octagon', label: 'Octagon' },
      { kind: 'cross', label: 'Cross / Plus' },
      { kind: 'heart', label: 'Heart' },
      { kind: 'cloud', label: 'Cloud' },
    ],
  },
  {
    category: 'Lines & Connectors',
    shapes: [
      { kind: 'line', label: 'Straight Line' },
      { kind: 'line_arrow', label: 'Line Arrow' },
      { kind: 'line_left_arrow', label: 'Left Line Arrow' },
      { kind: 'line_double_arrow', label: 'Double Arrow' },
      { kind: 'connector', label: 'Elbow Connector' },
    ],
  },
  {
    category: 'Block Arrows',
    shapes: [
      { kind: 'arrow_right', label: 'Block Right' },
      { kind: 'arrow_left', label: 'Block Left' },
      { kind: 'arrow_up', label: 'Block Up' },
      { kind: 'arrow_down', label: 'Block Down' },
    ],
  },
  {
    category: 'Flowchart',
    shapes: [
      { kind: 'process', label: 'Process' },
      { kind: 'decision', label: 'Decision' },
      { kind: 'terminator', label: 'Terminator' },
      { kind: 'document', label: 'Document' },
      { kind: 'data', label: 'Data / I/O' },
      { kind: 'database', label: 'Database' },
    ],
  },
  {
    category: 'Stars, Banners & Callouts',
    shapes: [
      { kind: 'star', label: '5-Point Star' },
      { kind: 'star_4', label: '4-Point Star' },
      { kind: 'banner', label: 'Ribbon Banner' },
      { kind: 'badge', label: 'Pill Badge' },
      { kind: 'callout', label: 'Speech Callout' },
      { kind: 'oval_callout', label: 'Oval Callout' },
    ],
  },
];

export const SLIDE_SHAPES: Array<{ kind: SlideShapeKind; label: string }> = SLIDE_SHAPE_CATEGORIES.flatMap(
  (c) => c.shapes
);

export const SLIDE_BG_GRADIENT_PRESETS: Array<{ name: string; gradient: string; baseColor: string }> = [
  { name: 'Mint Mist', gradient: 'linear-gradient(135deg, #FFFFFF 0%, #EAF2ED 100%)', baseColor: '#F4F9F6' },
  { name: 'Midnight Depth', gradient: 'linear-gradient(135deg, #0F172A 0%, #1E293B 60%, #0B3B2C 100%)', baseColor: '#0F172A' },
  { name: 'Royal Dusk', gradient: 'linear-gradient(135deg, #1E1B4B 0%, #312E81 55%, #4338CA 100%)', baseColor: '#1E1B4B' },
  { name: 'Warm Cream', gradient: 'linear-gradient(135deg, #FFFBEB 0%, #FDE68A 100%)', baseColor: '#FEF3C7' },
  { name: 'Executive Slate', gradient: 'linear-gradient(135deg, #F8FAFC 0%, #E2E8F0 100%)', baseColor: '#F1F5F9' },
  { name: 'Sunset Ember', gradient: 'linear-gradient(135deg, #7C2D12 0%, #B45309 60%, #D97706 100%)', baseColor: '#7C2D12' },
];

export function shouldShowSlideNumber(doc: PresentationItem, slide: SlidePage, slideIndex: number): boolean {
  if (typeof slide.showSlideNumber === 'boolean') {
    return slide.showSlideNumber;
  }
  const cfg = doc.slideNumberConfig;
  if (!cfg?.enabled) return false;
  if (cfg.skipTitleSlide && (slideIndex === 0 || slide.layout === 'title')) return false;
  return true;
}

export function formatSlideNumberLabel(doc: PresentationItem, slideIndex: number): string {
  const cfg = doc.slideNumberConfig;
  const start = typeof cfg?.startFrom === 'number' ? cfg.startFrom : 1;
  const n = start + slideIndex;
  const total = start + Math.max(0, doc.slides.length - 1);
  switch (cfg?.format || 'number') {
    case 'number_of_total':
      return `${n} / ${total}`;
    case 'slide_n':
      return `Slide ${n}`;
    case 'slide_n_of_total':
      return `Slide ${n} of ${total}`;
    case 'custom': {
      const tpl = cfg?.customTemplate?.trim() || '{n} / {total}';
      return tpl.replace(/\{n\}/g, String(n)).replace(/\{total\}/g, String(total));
    }
    case 'number':
    default:
      return String(n);
  }
}

export function getThemeDefinition(themeId?: string): SlideThemeDefinition {
  if (themeId && themeId in SLIDE_THEMES) {
    return SLIDE_THEMES[themeId as SlideThemeId];
  }
  return SLIDE_THEMES.docium_emerald;
}

export function createElementsForLayout(
  layout: SlideLayoutType,
  themeId: SlideThemeId = 'docium_emerald',
  slideIndex = 0
): SlideElement[] {
  const t = getThemeDefinition(themeId);
  const uid = () => `el-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;

  switch (layout) {
    case 'blank':
      return [];
    case 'title':
      return [
        {
          id: uid(),
          type: 'title',
          content: slideIndex === 0 ? 'Presentation Title' : `Topic Title ${slideIndex + 1}`,
          x: 8,
          y: 28,
          width: 84,
          height: 22,
          fontSize: 42,
          bold: true,
          textAlign: 'center',
          verticalAlign: 'middle',
          color: t.titleColor,
          fontFamily: t.fontTitle,
        },
        {
          id: uid(),
          type: 'subtitle',
          content: 'Add presenter subtitle, date, or executive summary',
          x: 14,
          y: 54,
          width: 72,
          height: 14,
          fontSize: 18,
          textAlign: 'center',
          verticalAlign: 'middle',
          color: t.mutedColor,
          fontFamily: t.fontBody,
        },
      ];
    case 'section_header':
      return [
        {
          id: uid(),
          type: 'shape',
          shapeKind: 'rectangle',
          content: '',
          x: 8,
          y: 36,
          width: 8,
          height: 2,
          bgColor: t.accentColor,
        },
        {
          id: uid(),
          type: 'title',
          content: `Section ${slideIndex + 1}: Key Pillar`,
          x: 8,
          y: 41,
          width: 84,
          height: 18,
          fontSize: 36,
          bold: true,
          color: t.titleColor,
          fontFamily: t.fontTitle,
        },
        {
          id: uid(),
          type: 'subtitle',
          content: 'Brief context transitioning into the next chapter',
          x: 8,
          y: 61,
          width: 76,
          height: 12,
          fontSize: 17,
          color: t.mutedColor,
          fontFamily: t.fontBody,
        },
      ];
    case 'two_content':
      return [
        {
          id: uid(),
          type: 'title',
          content: 'Two-Column Overview',
          x: 6,
          y: 7,
          width: 88,
          height: 14,
          fontSize: 30,
          bold: true,
          color: t.titleColor,
          fontFamily: t.fontTitle,
        },
        {
          id: uid(),
          type: 'text',
          content: '• Primary highlight or metric\n• Supporting evidence and milestone\n• Key operational outcome',
          x: 6,
          y: 25,
          width: 42,
          height: 62,
          fontSize: 17,
          color: t.bodyColor,
          bgColor: t.cardBg,
          borderRadius: 8,
          fontFamily: t.fontBody,
          listType: 'bullet',
        },
        {
          id: uid(),
          type: 'text',
          content: '• Secondary perspective\n• Timeline and execution dependencies\n• Next quarter targets',
          x: 52,
          y: 25,
          width: 42,
          height: 62,
          fontSize: 17,
          color: t.bodyColor,
          bgColor: t.cardBg,
          borderRadius: 8,
          fontFamily: t.fontBody,
          listType: 'bullet',
        },
      ];
    case 'comparison':
      return [
        {
          id: uid(),
          type: 'title',
          content: 'Strategic Comparison',
          x: 6,
          y: 7,
          width: 88,
          height: 14,
          fontSize: 30,
          bold: true,
          color: t.titleColor,
          fontFamily: t.fontTitle,
        },
        {
          id: uid(),
          type: 'shape',
          shapeKind: 'rounded_rect',
          content: 'Option A — Current State',
          x: 6,
          y: 24,
          width: 42,
          height: 10,
          bgColor: t.accentColor,
          color: '#FFFFFF',
          fontSize: 15,
          bold: true,
          textAlign: 'center',
          verticalAlign: 'middle',
        },
        {
          id: uid(),
          type: 'shape',
          shapeKind: 'rounded_rect',
          content: 'Option B — Future State',
          x: 52,
          y: 24,
          width: 42,
          height: 10,
          bgColor: t.titleColor,
          color: '#FFFFFF',
          fontSize: 15,
          bold: true,
          textAlign: 'center',
          verticalAlign: 'middle',
        },
        {
          id: uid(),
          type: 'text',
          content: '• Baseline workflow and constraints\n• Higher manual overhead\n• Limited scalability',
          x: 6,
          y: 37,
          width: 42,
          height: 50,
          fontSize: 16,
          color: t.bodyColor,
          bgColor: t.cardBg,
          borderRadius: 8,
          fontFamily: t.fontBody,
        },
        {
          id: uid(),
          type: 'text',
          content: '• Automated AI-first execution\n• Lower latency & cost\n• Unified governance',
          x: 52,
          y: 37,
          width: 42,
          height: 50,
          fontSize: 16,
          color: t.bodyColor,
          bgColor: t.cardBg,
          borderRadius: 8,
          fontFamily: t.fontBody,
        },
      ];
    case 'title_only':
      return [
        {
          id: uid(),
          type: 'title',
          content: `Slide ${slideIndex + 1} Heading`,
          x: 6,
          y: 7,
          width: 88,
          height: 14,
          fontSize: 30,
          bold: true,
          color: t.titleColor,
          fontFamily: t.fontTitle,
        },
      ];
    case 'caption_picture':
      return [
        {
          id: uid(),
          type: 'title',
          content: 'Visual Spotlight',
          x: 6,
          y: 10,
          width: 38,
          height: 16,
          fontSize: 28,
          bold: true,
          color: t.titleColor,
          fontFamily: t.fontTitle,
        },
        {
          id: uid(),
          type: 'text',
          content: 'Describe key takeaways illustrated on the right, citing metrics or product highlights.',
          x: 6,
          y: 30,
          width: 38,
          height: 55,
          fontSize: 16,
          color: t.bodyColor,
          fontFamily: t.fontBody,
        },
        {
          id: uid(),
          type: 'shape',
          shapeKind: 'rounded_rect',
          content: 'Insert Image, Chart, or Diagram Here',
          x: 48,
          y: 10,
          width: 46,
          height: 78,
          bgColor: t.cardBg,
          color: t.mutedColor,
          borderColor: t.accentColor,
          borderWidth: 2,
          borderStyle: 'dashed',
          fontSize: 14,
          textAlign: 'center',
          verticalAlign: 'middle',
        },
      ];
    case 'big_number':
      return [
        {
          id: uid(),
          type: 'title',
          content: '94.8%',
          x: 8,
          y: 22,
          width: 84,
          height: 28,
          fontSize: 64,
          bold: true,
          textAlign: 'center',
          verticalAlign: 'middle',
          color: t.accentColor,
          fontFamily: t.fontTitle,
        },
        {
          id: uid(),
          type: 'subtitle',
          content: 'Key Performance Metric — Year-over-Year Improvement',
          x: 12,
          y: 54,
          width: 76,
          height: 14,
          fontSize: 20,
          bold: true,
          textAlign: 'center',
          color: t.titleColor,
          fontFamily: t.fontBody,
        },
        {
          id: uid(),
          type: 'text',
          content: 'Add supporting attribution, benchmark period, or methodology note.',
          x: 18,
          y: 70,
          width: 64,
          height: 14,
          fontSize: 14,
          textAlign: 'center',
          color: t.mutedColor,
          fontFamily: t.fontBody,
        },
      ];
    case 'title_content':
    default:
      return [
        {
          id: uid(),
          type: 'title',
          content: `Slide ${slideIndex + 1} Title`,
          x: 6,
          y: 7,
          width: 88,
          height: 14,
          fontSize: 30,
          bold: true,
          color: t.titleColor,
          fontFamily: t.fontTitle,
        },
        {
          id: uid(),
          type: 'text',
          content: '• Core point or strategic thesis\n• Quantified supporting evidence\n• Recommended action or decision',
          x: 6,
          y: 25,
          width: 88,
          height: 62,
          fontSize: 18,
          color: t.bodyColor,
          fontFamily: t.fontBody,
          listType: 'bullet',
        },
      ];
  }
}

export function createBlankSlidePage(
  layout: SlideLayoutType = 'title_content',
  themeId: SlideThemeId = 'docium_emerald',
  slideIndex = 0
): SlidePage {
  const t = getThemeDefinition(themeId);
  return {
    id: `slide-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    title: layout === 'title' ? 'Title Slide' : `Slide ${slideIndex + 1}`,
    layout,
    theme: themeId,
    bgColor: t.bgColor,
    bgGradient: t.bgGradient,
    elements: createElementsForLayout(layout, themeId, slideIndex),
    transition: { type: 'fade', durationMs: 450, advanceOnClick: true },
  };
}

/**
 * Maps an element's PowerPoint AnimationConfig into CSS animation class & inline keyframe parameters.
 */
export function getAnimationCssProps(
  effect: SlideAnimationEffect,
  direction: SlideAnimationDirection = 'from_bottom',
  durationMs = 500,
  delayMs = 0,
  motionX = 20,
  motionY = 0
): { className: string; style: Record<string, string> } {
  let tx = '0px';
  let ty = '0px';
  if (direction === 'from_left') tx = '-80px';
  else if (direction === 'from_right') tx = '80px';
  else if (direction === 'from_top') ty = '-60px';
  else if (direction === 'from_bottom') ty = '60px';
  else if (direction === 'from_bottom_left') {
    tx = '-60px';
    ty = '60px';
  } else if (direction === 'from_bottom_right') {
    tx = '60px';
    ty = '60px';
  }

  let mDx = `${motionX}%`;
  let mDy = `${motionY}%`;
  if (effect === 'path_right') {
    mDx = '24%';
    mDy = '0%';
  } else if (effect === 'path_left') {
    mDx = '-24%';
    mDy = '0%';
  } else if (effect === 'path_up') {
    mDx = '0%';
    mDy = '-22%';
  } else if (effect === 'path_down') {
    mDx = '0%';
    mDy = '22%';
  } else if (effect === 'path_diagonal') {
    mDx = '20%';
    mDy = '-16%';
  }

  return {
    className: `ppt-anim-${effect}`,
    style: {
      '--ppt-tx': tx,
      '--ppt-ty': ty,
      '--ppt-mdx': mDx,
      '--ppt-mdy': mDy,
      animationDuration: `${Math.max(80, durationMs)}ms`,
      animationDelay: `${Math.max(0, delayMs)}ms`,
      animationFillMode: 'both',
    },
  };
}

