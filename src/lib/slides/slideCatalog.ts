import {
  PresentationItem,
  SlideAnimationCategory,
  SlideAnimationDirection,
  SlideAnimationEffect,
  SlideElement,
  SlideLayoutType,
  SlideMotionStyle,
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
  { id: 'morph', name: 'Morph', category: 'Dynamic', defaultDurationMs: 800 },
  { id: 'zoom', name: 'Zoom', category: 'Dynamic', defaultDurationMs: 650 },
  { id: 'flip', name: 'Flip 3D', category: 'Dynamic', defaultDurationMs: 700 },
  { id: 'cube', name: 'Cube 3D', category: 'Dynamic', defaultDurationMs: 750 },
  { id: 'circular_reveal', name: 'Circular Reveal', category: 'Dynamic', defaultDurationMs: 750 },
  { id: 'curtain', name: 'Curtain', category: 'Dynamic', defaultDurationMs: 850 },
  { id: 'door', name: 'Doors', category: 'Dynamic', defaultDurationMs: 800 },
];

export interface SlideMotionStyleMeta {
  id: SlideMotionStyle;
  name: string;
  description: string;
  recommendedTransition: SlideTransitionType;
  isMultiSlide?: boolean;
}

export const SLIDE_MOTION_STYLES: SlideMotionStyleMeta[] = [
  { id: 'morph', name: 'Morph Transformation', description: 'Objects move, resize, rotate, recolor or reshape smoothly between slides.', recommendedTransition: 'morph', isMultiSlide: true },
  { id: 'rotating_wheel', name: 'Rotating Wheel', description: 'Concentric rings and orbiting elements rotate smoothly around a focal hub.', recommendedTransition: 'morph', isMultiSlide: true },
  { id: 'image_slider', name: 'Image Slider', description: 'Segmented tall rounded image strips expand/collapse smoothly with circular thumbnails.', recommendedTransition: 'morph', isMultiSlide: true },
  { id: 'zoom', name: 'Zoom Transition', description: 'Camera zooms seamlessly into a hero image, diagram, or focal panel.', recommendedTransition: 'zoom', isMultiSlide: true },
  { id: 'pan_scroll', name: 'Pan / Scrolling', description: 'Visual composition pans horizontally across a continuous storyboard.', recommendedTransition: 'morph', isMultiSlide: true },
  { id: 'parallax', name: 'Parallax Depth', description: 'Background, midground, and foreground layers travel at distinct speeds.', recommendedTransition: 'morph', isMultiSlide: true },
  { id: 'circular_reveal', name: 'Circular Reveal', description: 'An expanding circular iris mask reveals the incoming slide scene.', recommendedTransition: 'circular_reveal' },
  { id: 'door_curtain', name: 'Door / Curtain', description: 'Split theatrical panels separate or swing open to unveil the next slide.', recommendedTransition: 'door' },
  { id: 'flip_3d', name: '3D Flip / Rotation', description: 'Cards and panels rotate through 3D perspective space.', recommendedTransition: 'flip' },
  { id: 'kinetic_typography', name: 'Kinetic Typography', description: 'Headlines, eyebrows, and statements animate in high-energy choreographed cadence.', recommendedTransition: 'morph' },
  { id: 'timeline_sweep', name: 'Timeline Sweep', description: 'Connector track sweeps horizontally while milestone nodes appear progressively.', recommendedTransition: 'wipe' },
  { id: 'progressive_infographic', name: 'Progressive Infographic', description: 'KPI cards, charts, and analytical breakdowns build in structured visual stages.', recommendedTransition: 'morph' },
  { id: 'card_stack', name: 'Card Stack / Fan', description: 'Angled cards fan out, slide, and rotate into focus across steps.', recommendedTransition: 'morph', isMultiSlide: true },
  { id: 'split_merge', name: 'Split / Merge', description: 'Unified panels separate into detailed callouts and merge back cleanly.', recommendedTransition: 'morph', isMultiSlide: true },
  { id: 'photo_crop', name: 'Photo Crop Transformation', description: 'Masked images smoothly uncrop, re-frame, or morph between circle/arch/full frames.', recommendedTransition: 'morph', isMultiSlide: true },
];

export interface SlideThemeDefinition {
  id: SlideThemeId;
  name: string;
  isDark: boolean;
  bgColor: string;
  bgGradient?: string;
  titleColor: string;
  bodyColor: string;
  mutedColor: string;
  accentColor: string;
  accentSoft: string;
  accentText: string;
  cardBg: string;
  surfaceBg: string;
  surfaceBorder: string;
  chartBg: string;
  chartGridColor: string;
  chartTextColor: string;
  chartMutedColor: string;
  chartPalette: string[];
  tableHeaderBg: string;
  tableHeaderText: string;
  tableRowBg: string;
  tableRowAltBg: string;
  tableText: string;
  tableBorder: string;
  scrimLeft: string;
  scrimBottom: string;
  fontTitle: string;
  fontBody: string;
}

export const SLIDE_THEMES: Record<SlideThemeId, SlideThemeDefinition> = {
  docium_emerald: {
    id: 'docium_emerald',
    name: 'Docium Emerald',
    isDark: false,
    bgColor: '#FFFFFF',
    bgGradient: 'linear-gradient(135deg, #FFFFFF 0%, #F2F8F5 100%)',
    titleColor: '#123A2B',
    bodyColor: '#1E2924',
    mutedColor: '#566860',
    accentColor: '#245C45',
    accentSoft: 'rgba(36, 92, 69, 0.11)',
    accentText: '#FFFFFF',
    cardBg: '#EDF5F0',
    surfaceBg: 'rgba(255, 255, 255, 0.92)',
    surfaceBorder: 'rgba(36, 92, 69, 0.16)',
    chartBg: 'rgba(255, 255, 255, 0.94)',
    chartGridColor: 'rgba(36, 92, 69, 0.14)',
    chartTextColor: '#123A2B',
    chartMutedColor: '#566860',
    chartPalette: ['#245C45', '#3B8A68', '#0D9488', '#D97706', '#2563EB', '#6366F1'],
    tableHeaderBg: '#245C45',
    tableHeaderText: '#FFFFFF',
    tableRowBg: '#FFFFFF',
    tableRowAltBg: '#F4F9F6',
    tableText: '#1E2924',
    tableBorder: 'rgba(36, 92, 69, 0.16)',
    scrimLeft: 'linear-gradient(95deg, rgba(10, 28, 21, 0.92) 0%, rgba(10, 28, 21, 0.72) 52%, rgba(10, 28, 21, 0.18) 100%)',
    scrimBottom: 'linear-gradient(180deg, rgba(10, 28, 21, 0.25) 0%, rgba(10, 28, 21, 0.88) 100%)',
    fontTitle: 'Calibri, Aptos, sans-serif',
    fontBody: 'Calibri, Aptos, sans-serif',
  },
  clean_light: {
    id: 'clean_light',
    name: 'Minimal White',
    isDark: false,
    bgColor: '#FFFFFF',
    bgGradient: 'linear-gradient(135deg, #FFFFFF 0%, #F8FAFC 100%)',
    titleColor: '#0F172A',
    bodyColor: '#334155',
    mutedColor: '#64748B',
    accentColor: '#2563EB',
    accentSoft: 'rgba(37, 99, 235, 0.10)',
    accentText: '#FFFFFF',
    cardBg: '#F1F5F9',
    surfaceBg: 'rgba(255, 255, 255, 0.95)',
    surfaceBorder: 'rgba(15, 23, 42, 0.10)',
    chartBg: '#FFFFFF',
    chartGridColor: 'rgba(148, 163, 184, 0.35)',
    chartTextColor: '#0F172A',
    chartMutedColor: '#64748B',
    chartPalette: ['#2563EB', '#0EA5E9', '#6366F1', '#10B981', '#F59E0B', '#EC4899'],
    tableHeaderBg: '#0F172A',
    tableHeaderText: '#FFFFFF',
    tableRowBg: '#FFFFFF',
    tableRowAltBg: '#F8FAFC',
    tableText: '#1E293B',
    tableBorder: 'rgba(148, 163, 184, 0.35)',
    scrimLeft: 'linear-gradient(95deg, rgba(15, 23, 42, 0.92) 0%, rgba(15, 23, 42, 0.68) 52%, rgba(15, 23, 42, 0.15) 100%)',
    scrimBottom: 'linear-gradient(180deg, rgba(15, 23, 42, 0.22) 0%, rgba(15, 23, 42, 0.88) 100%)',
    fontTitle: 'Arial, Helvetica, sans-serif',
    fontBody: 'Arial, Helvetica, sans-serif',
  },
  midnight_slate: {
    id: 'midnight_slate',
    name: 'Midnight Slate',
    isDark: true,
    bgColor: '#0B1120',
    bgGradient: 'linear-gradient(135deg, #0B1120 0%, #162238 55%, #0F172A 100%)',
    titleColor: '#F8FAFC',
    bodyColor: '#E2E8F0',
    mutedColor: '#94A3B8',
    accentColor: '#38BDF8',
    accentSoft: 'rgba(56, 189, 248, 0.16)',
    accentText: '#082F49',
    cardBg: '#162238',
    surfaceBg: 'rgba(22, 34, 56, 0.82)',
    surfaceBorder: 'rgba(148, 163, 184, 0.20)',
    chartBg: 'rgba(15, 23, 42, 0.84)',
    chartGridColor: 'rgba(148, 163, 184, 0.22)',
    chartTextColor: '#F8FAFC',
    chartMutedColor: '#94A3B8',
    chartPalette: ['#38BDF8', '#818CF8', '#34D399', '#FBBF24', '#F472B6', '#A78BFA'],
    tableHeaderBg: '#1E3A5F',
    tableHeaderText: '#F8FAFC',
    tableRowBg: 'rgba(15, 23, 42, 0.86)',
    tableRowAltBg: 'rgba(30, 41, 59, 0.86)',
    tableText: '#E2E8F0',
    tableBorder: 'rgba(148, 163, 184, 0.20)',
    scrimLeft: 'linear-gradient(95deg, rgba(7, 11, 22, 0.94) 0%, rgba(7, 11, 22, 0.72) 52%, rgba(7, 11, 22, 0.18) 100%)',
    scrimBottom: 'linear-gradient(180deg, rgba(7, 11, 22, 0.20) 0%, rgba(7, 11, 22, 0.90) 100%)',
    fontTitle: '"Segoe UI", Inter, sans-serif',
    fontBody: '"Segoe UI", Inter, sans-serif',
  },
  warm_editorial: {
    id: 'warm_editorial',
    name: 'Warm Editorial',
    isDark: false,
    bgColor: '#FAF7F0',
    bgGradient: 'linear-gradient(135deg, #FCFBF7 0%, #F2EBDC 100%)',
    titleColor: '#231B15',
    bodyColor: '#3E332A',
    mutedColor: '#756658',
    accentColor: '#B45309',
    accentSoft: 'rgba(180, 83, 9, 0.12)',
    accentText: '#FFFFFF',
    cardBg: '#EFE7D6',
    surfaceBg: 'rgba(255, 253, 248, 0.92)',
    surfaceBorder: 'rgba(120, 96, 72, 0.18)',
    chartBg: 'rgba(255, 253, 248, 0.95)',
    chartGridColor: 'rgba(120, 96, 72, 0.18)',
    chartTextColor: '#231B15',
    chartMutedColor: '#756658',
    chartPalette: ['#B45309', '#D97706', '#0F766E', '#7C2D12', '#475569', '#CA8A04'],
    tableHeaderBg: '#7C2D12',
    tableHeaderText: '#FFFBEB',
    tableRowBg: '#FFFDF8',
    tableRowAltBg: '#F6F0E4',
    tableText: '#2C241E',
    tableBorder: 'rgba(120, 96, 72, 0.20)',
    scrimLeft: 'linear-gradient(95deg, rgba(28, 20, 14, 0.92) 0%, rgba(28, 20, 14, 0.72) 52%, rgba(28, 20, 14, 0.20) 100%)',
    scrimBottom: 'linear-gradient(180deg, rgba(28, 20, 14, 0.22) 0%, rgba(28, 20, 14, 0.88) 100%)',
    fontTitle: 'Georgia, Cambria, serif',
    fontBody: 'Calibri, sans-serif',
  },
  royal_indigo: {
    id: 'royal_indigo',
    name: 'Royal Indigo',
    isDark: false,
    bgColor: '#FFFFFF',
    bgGradient: 'linear-gradient(135deg, #EEF2FF 0%, #FFFFFF 60%, #F5F3FF 100%)',
    titleColor: '#1E1B4B',
    bodyColor: '#312E81',
    mutedColor: '#6366F1',
    accentColor: '#4F46E5',
    accentSoft: 'rgba(79, 70, 229, 0.11)',
    accentText: '#FFFFFF',
    cardBg: '#E0E7FF',
    surfaceBg: 'rgba(255, 255, 255, 0.92)',
    surfaceBorder: 'rgba(79, 70, 229, 0.16)',
    chartBg: 'rgba(255, 255, 255, 0.95)',
    chartGridColor: 'rgba(99, 102, 241, 0.18)',
    chartTextColor: '#1E1B4B',
    chartMutedColor: '#6366F1',
    chartPalette: ['#4F46E5', '#7C3AED', '#2563EB', '#06B6D4', '#EC4899', '#10B981'],
    tableHeaderBg: '#4F46E5',
    tableHeaderText: '#FFFFFF',
    tableRowBg: '#FFFFFF',
    tableRowAltBg: '#F5F3FF',
    tableText: '#1E1B4B',
    tableBorder: 'rgba(99, 102, 241, 0.18)',
    scrimLeft: 'linear-gradient(95deg, rgba(20, 17, 56, 0.92) 0%, rgba(20, 17, 56, 0.72) 52%, rgba(20, 17, 56, 0.18) 100%)',
    scrimBottom: 'linear-gradient(180deg, rgba(20, 17, 56, 0.22) 0%, rgba(20, 17, 56, 0.88) 100%)',
    fontTitle: 'Aptos, Calibri, sans-serif',
    fontBody: 'Aptos, Calibri, sans-serif',
  },
  amber_horizon: {
    id: 'amber_horizon',
    name: 'Amber Pitch',
    isDark: true,
    bgColor: '#121216',
    bgGradient: 'linear-gradient(135deg, #121216 0%, #1F1F26 60%, #16151C 100%)',
    titleColor: '#FEF3C7',
    bodyColor: '#F4F4F5',
    mutedColor: '#A1A1AA',
    accentColor: '#F59E0B',
    accentSoft: 'rgba(245, 158, 11, 0.16)',
    accentText: '#18181B',
    cardBg: '#1F1F26',
    surfaceBg: 'rgba(28, 28, 36, 0.84)',
    surfaceBorder: 'rgba(245, 158, 11, 0.24)',
    chartBg: 'rgba(24, 24, 30, 0.86)',
    chartGridColor: 'rgba(161, 161, 170, 0.20)',
    chartTextColor: '#FAFAFA',
    chartMutedColor: '#A1A1AA',
    chartPalette: ['#F59E0B', '#38BDF8', '#34D399', '#FB7185', '#A78BFA', '#FBBF24'],
    tableHeaderBg: '#D97706',
    tableHeaderText: '#FFFFFF',
    tableRowBg: 'rgba(24, 24, 30, 0.88)',
    tableRowAltBg: 'rgba(39, 39, 48, 0.88)',
    tableText: '#F4F4F5',
    tableBorder: 'rgba(245, 158, 11, 0.20)',
    scrimLeft: 'linear-gradient(95deg, rgba(12, 12, 16, 0.94) 0%, rgba(12, 12, 16, 0.72) 52%, rgba(12, 12, 16, 0.20) 100%)',
    scrimBottom: 'linear-gradient(180deg, rgba(12, 12, 16, 0.22) 0%, rgba(12, 12, 16, 0.90) 100%)',
    fontTitle: 'Arial, sans-serif',
    fontBody: 'Arial, sans-serif',
  },
  monochrome_noir: {
    id: 'monochrome_noir',
    name: 'Studio Noir',
    isDark: true,
    bgColor: '#09090B',
    bgGradient: 'linear-gradient(135deg, #09090B 0%, #18181B 100%)',
    titleColor: '#FFFFFF',
    bodyColor: '#E4E4E7',
    mutedColor: '#A1A1AA',
    accentColor: '#10B981',
    accentSoft: 'rgba(16, 185, 129, 0.16)',
    accentText: '#022C22',
    cardBg: '#18181B',
    surfaceBg: 'rgba(24, 24, 27, 0.84)',
    surfaceBorder: 'rgba(255, 255, 255, 0.14)',
    chartBg: 'rgba(18, 18, 21, 0.88)',
    chartGridColor: 'rgba(161, 161, 170, 0.20)',
    chartTextColor: '#FFFFFF',
    chartMutedColor: '#A1A1AA',
    chartPalette: ['#10B981', '#38BDF8', '#A78BFA', '#F59E0B', '#F43F5E', '#2DD4BF'],
    tableHeaderBg: '#065F46',
    tableHeaderText: '#FFFFFF',
    tableRowBg: 'rgba(18, 18, 21, 0.88)',
    tableRowAltBg: 'rgba(32, 32, 38, 0.88)',
    tableText: '#E4E4E7',
    tableBorder: 'rgba(255, 255, 255, 0.14)',
    scrimLeft: 'linear-gradient(95deg, rgba(6, 6, 8, 0.95) 0%, rgba(6, 6, 8, 0.74) 52%, rgba(6, 6, 8, 0.18) 100%)',
    scrimBottom: 'linear-gradient(180deg, rgba(6, 6, 8, 0.22) 0%, rgba(6, 6, 8, 0.90) 100%)',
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
    category: 'Perfect Shapes',
    shapes: [
      { kind: 'square', label: 'Perfect Square' },
      { kind: 'circle', label: 'Perfect Circle' },
      { kind: 'equilateral_triangle', label: 'Equilateral Tri' },
      { kind: 'ring', label: 'Hollow Ring' },
      { kind: 'pill', label: 'Capsule / Pill' },
    ],
  },
  {
    category: 'Basic Shapes',
    shapes: [
      { kind: 'rectangle', label: 'Rectangle' },
      { kind: 'rounded_rect', label: 'Rounded Rect' },
      { kind: 'ellipse', label: 'Oval' },
      { kind: 'triangle', label: 'Triangle' },
      { kind: 'right_triangle', label: 'Right Triangle' },
      { kind: 'diamond', label: 'Diamond' },
      { kind: 'parallelogram', label: 'Parallelogram' },
      { kind: 'trapezoid', label: 'Trapezoid' },
      { kind: 'pentagon', label: 'Pentagon' },
      { kind: 'hexagon', label: 'Hexagon' },
      { kind: 'heptagon', label: 'Heptagon' },
      { kind: 'octagon', label: 'Octagon' },
      { kind: 'cross', label: 'Cross / Plus' },
      { kind: 'heart', label: 'Heart' },
      { kind: 'cloud', label: 'Cloud' },
      { kind: 'crescent', label: 'Crescent' },
      { kind: 'bolt', label: 'Lightning Bolt' },
      { kind: 'shield', label: 'Shield' },
      { kind: 'cube', label: '3D Cube' },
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
    category: 'Block Arrows & Chevrons',
    shapes: [
      { kind: 'arrow_right', label: 'Block Right' },
      { kind: 'arrow_left', label: 'Block Left' },
      { kind: 'arrow_up', label: 'Block Up' },
      { kind: 'arrow_down', label: 'Block Down' },
      { kind: 'chevron_right', label: 'Chevron Right' },
      { kind: 'chevron_left', label: 'Chevron Left' },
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
      { kind: 'star_6', label: '6-Point Star' },
      { kind: 'star_8', label: '8-Point Star' },
      { kind: 'burst_12', label: '12-Point Burst' },
      { kind: 'banner', label: 'Ribbon Banner' },
      { kind: 'badge', label: 'Pill Badge' },
      { kind: 'callout', label: 'Speech Callout' },
      { kind: 'oval_callout', label: 'Oval Callout' },
      { kind: 'thought_cloud', label: 'Thought Cloud' },
      { kind: 'folded_note', label: 'Folded Note' },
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
  motionY = 0,
  targetOpacity = 1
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
      '--ppt-end-opacity': String(targetOpacity ?? 1),
      animationDuration: `${Math.max(80, durationMs)}ms`,
      animationDelay: `${Math.max(0, delayMs)}ms`,
      animationFillMode: 'both',
    },
  };
}

