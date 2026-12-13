/**
 * DOCIUM Professional Motion-Design Scene Engine
 *
 * Compiles mixed-archetype, agency-grade animated presentations (inspired by
 * PowerPoint Morph rotating wheels, vertical image sliders, custom shape-masked
 * magazine spreads, layer reveals, parallax depth stages, and crop zoom transitions)
 * as a connected cross-slide scene graph using 100% native editable SlideElements.
 */

import type {
  SlideAnimationConfig,
  SlideClipShape,
  SlideElement,
  SlideMotionStyle,
  SlidePage,
  SlideThemeId,
  SlideTransitionConfig,
  SlideTransitionType,
} from '@/lib/types';
import { getThemeDefinition, SlideThemeDefinition } from './slideCatalog';

export type MotionSceneArchetype =
  | 'cinematic_opener'
  | 'vertical_image_slider'
  | 'rotating_wheel_scene'
  | 'shape_mask_editorial'
  | 'layer_reveal_scene'
  | 'parallax_showcase'
  | 'photo_crop_zoom'
  | 'split_merge_diagram'
  | 'cinematic_closing'
  | 'horizontal_timeline_pan'
  | 'vertical_scroll_canvas'
  | 'split_object_pan'
  | 'winding_roadmap_path';

export const MOTION_SCENE_ARCHETYPES: MotionSceneArchetype[] = [
  'cinematic_opener',
  'vertical_image_slider',
  'rotating_wheel_scene',
  'shape_mask_editorial',
  'layer_reveal_scene',
  'parallax_showcase',
  'photo_crop_zoom',
  'split_merge_diagram',
  'cinematic_closing',
  'horizontal_timeline_pan',
  'vertical_scroll_canvas',
  'split_object_pan',
  'winding_roadmap_path',
];

export interface MotionScenePanelItem {
  eyebrow?: string;
  label: string;
  sublabel?: string;
  body?: string;
  badge?: string;
  imageUrl?: string;
  imageSourceId?: string;
  clipShape?: SlideClipShape;
  accentColor?: string;
  active?: boolean;
  jumpToSlideNumber?: number;
}

export interface MotionSceneSlideInput {
  sceneType: MotionSceneArchetype;
  eyebrow?: string;
  title: string;
  subtitle?: string;
  body?: string;
  ctaText?: string;
  metadata?: string;
  bgImage?: string;
  bgImageSourceId?: string;
  heroImage?: string;
  heroImageSourceId?: string;
  clipShape?: SlideClipShape;
  imageZoom?: number;
  imageOffsetX?: number;
  imageOffsetY?: number;
  wheelAngleOffset?: number;
  activePanelIndex?: number;
  activeNodeIndex?: number;
  expandStates?: boolean;
  /** Internal/optional metadata for continuous-canvas Push scenes */
  splitSide?: 'left_pros' | 'right_cons';
  pathTurnMode?: 'opener_down' | 'top_to_right' | 'left_to_down' | 'top_to_finish';
  peekNextHeading?: string;
  timelineOffset?: number;
  panels?: MotionScenePanelItem[];
  transition?: SlideTransitionType;
  transitionDirection?: 'left' | 'right' | 'top' | 'bottom';
  durationMs?: number;
  notes?: string;
  sectionName?: string;
  footerText?: string;
}

export interface MotionDeckInput {
  deckTitle?: string;
  theme?: SlideThemeId | string;
  slides: MotionSceneSlideInput[];
  slideIdPrefix?: string;
  elementIdPrefix?: string;
  enableMorphContinuity?: boolean;
}

function clampFont(text: string | undefined, base: number, min: number, threshold = 34): number {
  const len = (text || '').trim().length;
  if (len <= threshold) return base;
  const excess = len - threshold;
  return Math.max(min, Math.round(base - excess * 0.36));
}

function makeAnim(
  id: string,
  effect: SlideAnimationConfig['effect'],
  category: SlideAnimationConfig['category'],
  trigger: SlideAnimationConfig['trigger'],
  durationMs: number,
  delayMs: number,
  order: number,
  direction?: SlideAnimationConfig['direction']
): SlideAnimationConfig {
  return { id, effect, category, trigger, durationMs, delayMs, order, direction };
}

function mapSceneToMotionStyle(sceneType: MotionSceneArchetype): SlideMotionStyle {
  switch (sceneType) {
    case 'vertical_image_slider':
      return 'image_slider';
    case 'rotating_wheel_scene':
      return 'rotating_wheel';
    case 'layer_reveal_scene':
      return 'door_curtain';
    case 'parallax_showcase':
      return 'parallax';
    case 'photo_crop_zoom':
      return 'photo_crop';
    case 'split_merge_diagram':
      return 'split_merge';
    case 'cinematic_closing':
      return 'circular_reveal';
    case 'shape_mask_editorial':
      return 'morph';
    case 'horizontal_timeline_pan':
    case 'winding_roadmap_path':
      return 'timeline_sweep';
    case 'vertical_scroll_canvas':
    case 'split_object_pan':
      return 'pan_scroll';
    case 'cinematic_opener':
    default:
      return 'kinetic_typography';
  }
}

function defaultTransitionForScene(
  scene: MotionSceneSlideInput,
  slideIdx: number
): SlideTransitionConfig {
  const durationMs = Math.max(450, Math.min(1800, scene.durationMs ?? 900));
  if (scene.transition) {
    return {
      type: scene.transition,
      direction: scene.transitionDirection,
      durationMs,
      advanceOnClick: true,
    };
  }
  if (slideIdx === 0) {
    return { type: 'fade', durationMs: 650, advanceOnClick: true };
  }
  switch (scene.sceneType) {
    case 'horizontal_timeline_pan':
    case 'split_object_pan':
      return { type: 'push', direction: scene.transitionDirection || 'left', durationMs: Math.min(850, durationMs), advanceOnClick: true };
    case 'vertical_scroll_canvas':
      return { type: 'push', direction: scene.transitionDirection || 'top', durationMs: Math.min(900, durationMs), advanceOnClick: true };
    case 'winding_roadmap_path':
      return {
        type: 'push',
        direction:
          scene.transitionDirection ||
          (scene.pathTurnMode === 'left_to_down' ? 'left' : 'top'),
        durationMs: Math.min(850, durationMs),
        advanceOnClick: true,
      };
    case 'vertical_image_slider':
    case 'rotating_wheel_scene':
    case 'parallax_showcase':
    case 'photo_crop_zoom':
    case 'split_merge_diagram':
    case 'shape_mask_editorial':
      return { type: 'morph', durationMs, advanceOnClick: true };
    case 'layer_reveal_scene':
      return { type: 'morph', durationMs, advanceOnClick: true };
    case 'cinematic_closing':
      return { type: 'circular_reveal', durationMs: Math.max(850, durationMs), advanceOnClick: true };
    default:
      return { type: 'morph', durationMs, advanceOnClick: true };
  }
}

/**
 * Compiles a single designer motion scene into native editable SlideElements.
 */
export function compileMotionSceneSlide(
  scene: MotionSceneSlideInput,
  theme: SlideThemeDefinition,
  slideIdx: number,
  slideIdPrefix: string,
  elementIdPrefix: string
): SlidePage {
  const sNum = slideIdx + 1;
  const uid = (tag: string) => `${elementIdPrefix}-s${sNum}-${tag}`;
  const els: SlideElement[] = [];

  const panels = (scene.panels || []).slice(0, 5);
  const validPhoto = (u?: string) =>
    typeof u === 'string' && (u.startsWith('data:image/') || u.startsWith('http://') || u.startsWith('https://'))
      ? u.trim()
      : undefined;

  const primaryBg = validPhoto(scene.bgImage) || validPhoto(scene.heroImage);
  const heroPhoto = validPhoto(scene.heroImage) || validPhoto(scene.bgImage);

  let bgImage: string | undefined;
  let bgOverlayGradient: string | undefined;
  let bgColor = theme.bgColor;
  const ambientGlow = theme.isDark
    ? `radial-gradient(circle at 82% 18%, ${theme.accentColor}26 0%, transparent 48%), radial-gradient(circle at 14% 86%, ${theme.chartPalette[1] || theme.accentColor}1c 0%, transparent 46%)`
    : `radial-gradient(circle at 84% 16%, ${theme.accentColor}16 0%, transparent 46%)`;
  let bgGradient: string | undefined = theme.bgGradient
    ? `${ambientGlow}, ${theme.bgGradient}`
    : `${ambientGlow}, linear-gradient(135deg, ${theme.bgColor} 0%, ${theme.bgColor} 100%)`;

  let animOrder = 1;
  const nextOrder = () => animOrder++;

  switch (scene.sceneType) {
    // ── 1. CINEMATIC OPENER (Full-screen breathtaking photo + bold editorial typography) ──
    case 'cinematic_opener': {
      if (primaryBg) {
        bgImage = primaryBg;
        bgOverlayGradient =
          'linear-gradient(108deg, rgba(6,10,22,0.88) 0%, rgba(6,10,22,0.62) 48%, rgba(6,10,22,0.28) 100%)';
      }
      const titleClr = primaryBg ? '#FFFFFF' : theme.titleColor;
      const subClr = primaryBg ? '#E2E8F0' : theme.bodyColor;
      const metaClr = primaryBg ? '#CBD5E1' : theme.mutedColor;

      // Subtle architectural framing accent bar
      els.push({
        id: uid('accent-bar'),
        morphId: 'scene-accent-bar',
        type: 'shape',
        shapeKind: 'rounded_rect',
        content: '',
        x: 7,
        y: 23,
        width: 5.5,
        height: 0.9,
        bgColor: theme.accentColor,
        zIndex: 6,
        animation: makeAnim(uid('a-bar'), 'wipe', 'entrance', 'with_previous', 550, 80, nextOrder(), 'from_left'),
      });

      if (scene.eyebrow?.trim()) {
        els.push({
          id: uid('eyebrow'),
          morphId: 'scene-eyebrow',
          type: 'text',
          content: scene.eyebrow.trim().toUpperCase(),
          x: 7,
          y: 16.5,
          width: 60,
          height: 5,
          fontSize: 12,
          bold: true,
          letterSpacing: 2.2,
          color: theme.accentColor,
          padding: 0,
          fontFamily: theme.fontBody,
          zIndex: 6,
          animation: makeAnim(uid('a-eye'), 'fade', 'entrance', 'with_previous', 500, 120, nextOrder()),
        });
      }

      els.push({
        id: uid('title'),
        morphId: 'scene-title',
        type: 'title',
        content: scene.title || 'Explore Beyond Boundaries',
        x: 7,
        y: 27,
        width: 66,
        height: 30,
        fontSize: clampFont(scene.title, 52, 34, 28),
        bold: true,
        color: titleClr,
        padding: 0,
        fontFamily: theme.fontTitle,
        lineHeight: 1.06,
        letterSpacing: -0.6,
        zIndex: 7,
        animation: makeAnim(uid('a-title'), 'fly_in', 'entrance', 'after_previous', 700, 80, nextOrder(), 'from_bottom'),
      });

      if (scene.subtitle?.trim()) {
        els.push({
          id: uid('subtitle'),
          morphId: 'scene-subtitle',
          type: 'subtitle',
          content: scene.subtitle.trim(),
          x: 7,
          y: 59,
          width: 56,
          height: 14,
          fontSize: 18,
          color: subClr,
          padding: 0,
          fontFamily: theme.fontBody,
          lineHeight: 1.45,
          zIndex: 7,
          animation: makeAnim(uid('a-sub'), 'float_in', 'entrance', 'after_previous', 650, 120, nextOrder(), 'from_bottom'),
        });
      }

      if (scene.ctaText?.trim() || scene.metadata?.trim()) {
        els.push({
          id: uid('meta'),
          morphId: 'scene-meta',
          type: 'card',
          content: scene.ctaText?.trim() || scene.metadata!.trim(),
          x: 7,
          y: 77,
          width: 34,
          height: 9,
          bgColor: primaryBg ? 'rgba(15, 23, 42, 0.72)' : theme.accentSoft,
          borderColor: `${theme.accentColor}88`,
          borderWidth: 1,
          borderRadius: 999,
          backdropBlur: 10,
          color: primaryBg ? '#FFFFFF' : theme.titleColor,
          zIndex: 7,
          cardData: {
            variant: 'pill',
            title: scene.ctaText?.trim() || scene.metadata!.trim(),
            accentColor: theme.accentColor,
            accentPosition: 'none',
            align: 'center',
          },
          animation: makeAnim(uid('a-meta'), 'zoom', 'entrance', 'after_previous', 500, 120, nextOrder()),
        });
      }

      if (scene.metadata?.trim() && scene.ctaText?.trim()) {
        els.push({
          id: uid('footer-meta'),
          type: 'text',
          content: scene.metadata.trim(),
          x: 44,
          y: 79,
          width: 48,
          height: 5,
          fontSize: 12,
          color: metaClr,
          textAlign: 'right',
          padding: 0,
          zIndex: 6,
        });
      }
      break;
    }

    // ── 2. VERTICAL IMAGE SLIDER (Knowledge for Future style: left circular thumbnails + tall rounded vertical photo strips) ──
    case 'vertical_image_slider': {
      const sliderPanels: MotionScenePanelItem[] =
        panels.length >= 2
          ? panels.slice(0, 4)
          : [
              { eyebrow: '01', label: 'Patagonia', sublabel: 'Andean Peaks', imageUrl: heroPhoto },
              { eyebrow: '02', label: 'Kyoto', sublabel: 'Timeless Temples', imageUrl: primaryBg },
              { eyebrow: '03', label: 'Amalfi', sublabel: 'Coastal Cliffs', imageUrl: heroPhoto },
              { eyebrow: '04', label: 'Iceland', sublabel: 'Glacial Horizons', imageUrl: primaryBg },
            ];

      const explicitActive = sliderPanels.findIndex((p) => p.active);
      const activeIdx =
        explicitActive >= 0
          ? explicitActive
          : typeof scene.activePanelIndex === 'number'
          ? Math.max(0, Math.min(sliderPanels.length - 1, scene.activePanelIndex))
          : 0;
      const activePanel = sliderPanels[activeIdx];
      const backdropImg = validPhoto(activePanel?.imageUrl) || primaryBg;

      if (backdropImg) {
        bgImage = backdropImg;
        bgOverlayGradient =
          'linear-gradient(102deg, rgba(6,11,24,0.92) 0%, rgba(6,11,24,0.82) 45%, rgba(6,11,24,0.58) 100%)';
      }

      const titleClr = backdropImg ? '#FFFFFF' : theme.titleColor;
      const subClr = backdropImg ? '#CBD5E1' : theme.bodyColor;

      // Left vertical strip of circular destination thumbnails (true 16:9 circles: w = 5.4, h = 9.6)
      const thumbCount = sliderPanels.length;
      const thumbW = 5.4;
      const thumbH = 9.6;
      const thumbGap = 3.2;
      const totalThumbH = thumbCount * thumbH + (thumbCount - 1) * thumbGap;
      const startThumbY = Math.max(16, (100 - totalThumbH) / 2);

      sliderPanels.forEach((panel, idx) => {
        const isAct = idx === activeIdx;
        const ty = Math.round((startThumbY + idx * (thumbH + thumbGap)) * 10) / 10;
        const pImg = validPhoto(panel.imageUrl) || backdropImg;
        const jumpIdx =
          typeof panel.jumpToSlideNumber === 'number' && panel.jumpToSlideNumber >= 1
            ? panel.jumpToSlideNumber - 1
            : undefined;

        if (pImg) {
          els.push({
            id: uid(`thumb-${idx + 1}`),
            morphId: `slider-thumb-${idx}`,
            type: 'image',
            content: pImg,
            imageAlt: panel.label,
            imageFit: 'cover',
            clipShape: 'circle',
            x: isAct ? 3.8 : 4.2,
            y: isAct ? ty - 0.5 : ty,
            width: isAct ? thumbW + 0.8 : thumbW,
            height: isAct ? thumbH + 1.4 : thumbH,
            borderColor: isAct ? theme.accentColor : 'rgba(255,255,255,0.35)',
            borderWidth: isAct ? 3 : 1.5,
            opacity: isAct ? 1 : 0.72,
            shadow: isAct ? 'glow' : 'sm',
            slideJumpIndex: jumpIdx,
            zIndex: isAct ? 9 : 7,
            animation: makeAnim(uid(`a-th-${idx}`), 'zoom', 'entrance', 'with_previous', 500, 80 + idx * 70, nextOrder()),
          });
        } else {
          els.push({
            id: uid(`thumb-${idx + 1}`),
            morphId: `slider-thumb-${idx}`,
            type: 'shape',
            shapeKind: 'ellipse',
            content: `0${idx + 1}`,
            x: 4.2,
            y: ty,
            width: thumbW,
            height: thumbH,
            bgColor: isAct ? theme.accentColor : 'rgba(255,255,255,0.16)',
            color: '#FFFFFF',
            fontSize: 11,
            bold: true,
            slideJumpIndex: jumpIdx,
            zIndex: 8,
          });
        }
      });

      // Left-center editorial narrative for the active destination
      if (scene.eyebrow?.trim()) {
        els.push({
          id: uid('eyebrow'),
          morphId: 'scene-eyebrow',
          type: 'text',
          content: scene.eyebrow.trim().toUpperCase(),
          x: 13.5,
          y: 17,
          width: 31,
          height: 5,
          fontSize: 11.5,
          bold: true,
          letterSpacing: 1.9,
          color: theme.accentColor,
          padding: 0,
          zIndex: 7,
        });
      }

      els.push({
        id: uid('accent-bar'),
        morphId: 'scene-accent-bar',
        type: 'shape',
        shapeKind: 'rounded_rect',
        content: '',
        x: 13.5,
        y: 23,
        width: 4.8,
        height: 0.8,
        bgColor: theme.accentColor,
        zIndex: 7,
      });

      els.push({
        id: uid('title'),
        morphId: 'scene-title',
        type: 'title',
        content: scene.title || activePanel.label,
        x: 13.5,
        y: 26,
        width: 31,
        height: 22,
        fontSize: clampFont(scene.title || activePanel.label, 38, 26, 22),
        bold: true,
        color: titleClr,
        padding: 0,
        fontFamily: theme.fontTitle,
        lineHeight: 1.1,
        zIndex: 7,
        animation: makeAnim(uid('a-sl-title'), 'fly_in', 'entrance', 'with_previous', 650, 100, nextOrder(), 'from_left'),
      });

      const descText =
        scene.subtitle?.trim() ||
        activePanel.body?.trim() ||
        activePanel.sublabel?.trim() ||
        'Curated destinations arranged as an interactive vertical visual gallery.';
      els.push({
        id: uid('subtitle'),
        morphId: 'scene-subtitle',
        type: 'subtitle',
        content: descText,
        x: 13.5,
        y: 50,
        width: 30,
        height: 18,
        fontSize: 14.5,
        color: subClr,
        padding: 0,
        lineHeight: 1.5,
        zIndex: 7,
        animation: makeAnim(uid('a-sl-sub'), 'fade', 'entrance', 'after_previous', 550, 80, nextOrder()),
      });

      // Active destination badge pill (clean single separator, zero double middots)
      const cleanEye = (activePanel.eyebrow || `0${activeIdx + 1}`)
        .replace(/\s*[·•|]\s*/g, ' & ')
        .trim();
      const pillLabel = `${cleanEye} — ${activePanel.label}`;
      els.push({
        id: uid('active-pill'),
        morphId: 'scene-meta',
        type: 'card',
        content: pillLabel,
        x: 13.5,
        y: 72,
        width: 28,
        height: 9,
        bgColor: 'rgba(15, 23, 42, 0.72)',
        borderColor: `${theme.accentColor}88`,
        borderWidth: 1,
        borderRadius: 999,
        backdropBlur: 10,
        color: '#FFFFFF',
        zIndex: 7,
        cardData: {
          variant: 'pill',
          title: pillLabel,
          accentColor: theme.accentColor,
          accentPosition: 'none',
          align: 'center',
        },
      });

      // Right tall rounded vertical image-slider panels (active panel wide, others sleek vertical slices)
      const areaX = 46.5;
      const areaW = 48.5;
      const pGap = 1.6;
      const nPanels = sliderPanels.length;
      const activeW = nPanels <= 2 ? 29 : nPanels === 3 ? 23.5 : 20.5;
      const passiveW = (areaW - activeW - pGap * (nPanels - 1)) / Math.max(1, nPanels - 1);

      let cursorX = areaX;
      sliderPanels.forEach((panel, idx) => {
        const isAct = idx === activeIdx;
        const pw = Math.round((isAct ? activeW : passiveW) * 10) / 10;
        const py = isAct ? 10 : 14 + (idx % 2) * 2.5;
        const ph = isAct ? 80 : 72 - (idx % 2) * 3;
        const pImg = validPhoto(panel.imageUrl) || backdropImg;
        const accent = panel.accentColor || theme.chartPalette[idx % theme.chartPalette.length];
        const jumpIdx =
          typeof panel.jumpToSlideNumber === 'number' && panel.jumpToSlideNumber >= 1
            ? panel.jumpToSlideNumber - 1
            : undefined;

        els.push({
          id: uid(`panel-${idx + 1}`),
          morphId: `slider-panel-${idx}`,
          type: 'card',
          content: `${panel.label}\n${panel.sublabel || panel.body || ''}`,
          x: Math.round(cursorX * 10) / 10,
          y: py,
          width: pw,
          height: ph,
          bgColor: theme.surfaceBg,
          borderColor: isAct ? accent : 'rgba(255,255,255,0.22)',
          borderWidth: isAct ? 2 : 1,
          borderRadius: 26,
          opacity: isAct ? 1 : 0.9,
          shadow: isAct ? 'lg' : 'md',
          padding: isAct ? 18 : 14,
          slideJumpIndex: jumpIdx,
          zIndex: isAct ? 8 : 6,
          cardData: {
            variant: 'feature',
            eyebrow: panel.eyebrow || `0${idx + 1}`,
            title: panel.label,
            body: isAct ? panel.sublabel || panel.body : panel.sublabel,
            badge: isAct ? panel.badge || 'FEATURED' : undefined,
            accentColor: accent,
            accentPosition: 'none',
            imageUrl: pImg,
            imageAlt: panel.label,
            imageLayout: 'background',
          },
          animation: makeAnim(
            uid(`a-pan-${idx}`),
            'fly_in',
            'entrance',
            idx === 0 ? 'with_previous' : 'after_previous',
            600,
            60 + idx * 90,
            nextOrder(),
            'from_bottom'
          ),
        });

        cursorX += pw + pGap;
      });
      break;
    }

    // ── 3. ROTATING WHEEL SCENE (Dream Liu style: concentric counter-rotating hollow rings + circular hub photo + orbiting experience nodes) ──
    case 'rotating_wheel_scene': {
      if (primaryBg) {
        bgImage = primaryBg;
        bgOverlayGradient =
          'linear-gradient(105deg, rgba(5,10,22,0.92) 0%, rgba(5,10,22,0.8) 52%, rgba(5,10,22,0.68) 100%)';
      }
      const titleClr = primaryBg ? '#FFFFFF' : theme.titleColor;
      const subClr = primaryBg ? '#CBD5E1' : theme.bodyColor;
      const baseAngle = scene.wheelAngleOffset ?? 0;

      // Left independent editorial column (slides cleanly independently from the wheel!)
      if (scene.eyebrow?.trim()) {
        els.push({
          id: uid('eyebrow'),
          morphId: 'scene-eyebrow',
          type: 'text',
          content: scene.eyebrow.trim().toUpperCase(),
          x: 6,
          y: 16,
          width: 38,
          height: 5,
          fontSize: 11.5,
          bold: true,
          letterSpacing: 2,
          color: theme.accentColor,
          padding: 0,
          zIndex: 7,
        });
      }

      els.push({
        id: uid('accent-bar'),
        morphId: 'scene-accent-bar',
        type: 'shape',
        shapeKind: 'rounded_rect',
        content: '',
        x: 6,
        y: 22,
        width: 5,
        height: 0.85,
        bgColor: theme.accentColor,
        zIndex: 7,
      });

      els.push({
        id: uid('title'),
        morphId: 'scene-title',
        type: 'title',
        content: scene.title || 'Signature Experiences',
        x: 6,
        y: 25,
        width: 37,
        height: 24,
        fontSize: clampFont(scene.title, 40, 26, 22),
        bold: true,
        color: titleClr,
        padding: 0,
        fontFamily: theme.fontTitle,
        lineHeight: 1.1,
        zIndex: 7,
        animation: makeAnim(uid('a-wh-title'), 'fly_in', 'entrance', 'with_previous', 650, 80, nextOrder(), 'from_top'),
      });

      if (scene.subtitle?.trim() || scene.body?.trim()) {
        els.push({
          id: uid('subtitle'),
          morphId: 'scene-subtitle',
          type: 'subtitle',
          content: scene.subtitle?.trim() || scene.body!.trim(),
          x: 6,
          y: 51,
          width: 36,
          height: 18,
          fontSize: 15,
          color: subClr,
          padding: 0,
          lineHeight: 1.48,
          zIndex: 7,
          animation: makeAnim(uid('a-wh-sub'), 'fade', 'entrance', 'after_previous', 550, 100, nextOrder()),
        });
      }

      const expNodes: MotionScenePanelItem[] =
        panels.length >= 2
          ? panels.slice(0, 4)
          : [
              { eyebrow: '01', label: 'Alpine Treks', sublabel: 'High-altitude trails' },
              { eyebrow: '02', label: 'Cultural Immersion', sublabel: 'Local heritage' },
              { eyebrow: '03', label: 'Ocean Expeditions', sublabel: 'Hidden coves' },
              { eyebrow: '04', label: 'Culinary Journeys', sublabel: 'Regional flavors' },
            ];

      const activeNodeIdx =
        typeof scene.activeNodeIndex === 'number'
          ? Math.max(0, Math.min(expNodes.length - 1, scene.activeNodeIndex))
          : 0;

      // Subtle active experience card on lower-left (tracks activeNodeIdx across wheel rotations!)
      const leadExp = expNodes[activeNodeIdx] || expNodes[0];
      if (validPhoto(leadExp.imageUrl) && !validPhoto(scene.bgImage)) {
        bgImage = validPhoto(leadExp.imageUrl);
        bgOverlayGradient =
          'linear-gradient(105deg, rgba(5,10,22,0.92) 0%, rgba(5,10,22,0.8) 52%, rgba(5,10,22,0.68) 100%)';
      }
      els.push({
        id: uid('wheel-summary'),
        morphId: 'scene-meta',
        type: 'card',
        content: `${leadExp.label}\n${leadExp.sublabel || leadExp.body || ''}`,
        x: 6,
        y: 71,
        width: 34,
        height: 17.5,
        bgColor: bgImage ? 'rgba(15, 23, 42, 0.72)' : theme.surfaceBg,
        borderColor: `${leadExp.accentColor || theme.accentColor}77`,
        borderRadius: 14,
        backdropBlur: 10,
        padding: 14,
        color: bgImage ? '#FFFFFF' : theme.titleColor,
        zIndex: 7,
        cardData: {
          variant: 'callout',
          eyebrow: leadExp.eyebrow || 'HIGHLIGHT',
          title: leadExp.label,
          body: leadExp.sublabel || leadExp.body,
          accentColor: leadExp.accentColor || theme.accentColor,
          accentPosition: 'left',
        },
      });

      // Right Concentric Counter-Rotating Mechanical Wheel (centered at cx=71, cy=50; 16:9 exact aspect w = h * 9/16)
      const cx = 71;
      const cy = 50;
      const outerH = 74;
      const outerW = Math.round(outerH * (9 / 16) * 10) / 10; // ~41.6%
      const midH = 58;
      const midW = Math.round(midH * (9 / 16) * 10) / 10; // ~32.6%
      const hubH = 40;
      const hubW = Math.round(hubH * (9 / 16) * 10) / 10; // ~22.5%

      // 1. Outer hollow ring (Counter-clockwise group — crisp mechanical precision stroke)
      els.push({
        id: uid('wheel-outer'),
        morphId: 'wheel-outer-ring',
        type: 'shape',
        shapeKind: 'donut_ring',
        content: '',
        x: Math.round((cx - outerW / 2) * 10) / 10,
        y: Math.round((cy - outerH / 2) * 10) / 10,
        width: outerW,
        height: outerH,
        rotation: -35 - baseAngle,
        bgColor: 'transparent',
        borderColor: `${theme.accentColor}66`,
        borderWidth: 2,
        zIndex: 4,
      });

      // 2. Glowing active arc segment (Counter-clockwise highlight)
      els.push({
        id: uid('wheel-arc'),
        morphId: 'wheel-arc-highlight',
        type: 'shape',
        shapeKind: 'arc_segment',
        content: '',
        x: Math.round((cx - outerW / 2) * 10) / 10,
        y: Math.round((cy - outerH / 2) * 10) / 10,
        width: outerW,
        height: outerH,
        rotation: -15 - baseAngle * 1.2,
        bgColor: 'transparent',
        borderColor: theme.accentColor,
        borderWidth: 2.6,
        shadow: 'glow',
        zIndex: 5,
      });

      // 3. Inner dashed telemetry ring (Clockwise counter-rotating group!)
      els.push({
        id: uid('wheel-inner'),
        morphId: 'wheel-mid-ring',
        type: 'shape',
        shapeKind: 'dashed_ring',
        content: '',
        x: Math.round((cx - midW / 2) * 10) / 10,
        y: Math.round((cy - midH / 2) * 10) / 10,
        width: midW,
        height: midH,
        rotation: 28 + baseAngle * 1.4,
        bgColor: 'transparent',
        borderColor: theme.chartPalette[1] || '#38BDF8',
        borderWidth: 1.8,
        zIndex: 5,
      });

      // 4. Circular masked hub photo (tracks active experience photo if provided)
      const hubImg =
        validPhoto(leadExp.imageUrl) ||
        validPhoto(scene.heroImage) ||
        validPhoto(expNodes.find((n) => n.imageUrl)?.imageUrl) ||
        primaryBg;
      if (hubImg) {
        els.push({
          id: uid('wheel-hub-img'),
          morphId: 'wheel-hub-photo',
          type: 'image',
          content: hubImg,
          imageAlt: scene.title,
          imageFit: 'cover',
          clipShape: 'circle',
          x: Math.round((cx - hubW / 2) * 10) / 10,
          y: Math.round((cy - hubH / 2) * 10) / 10,
          width: hubW,
          height: hubH,
          borderColor: theme.accentColor,
          borderWidth: 3,
          shadow: 'lg',
          zIndex: 6,
          animation: makeAnim(uid('a-hub'), 'zoom', 'entrance', 'with_previous', 700, 100, nextOrder()),
        });
      } else {
        els.push({
          id: uid('wheel-hub'),
          morphId: 'wheel-hub-photo',
          type: 'shape',
          shapeKind: 'ellipse',
          content: scene.eyebrow?.trim().slice(0, 12) || 'CORE',
          x: Math.round((cx - hubW / 2) * 10) / 10,
          y: Math.round((cy - hubH / 2) * 10) / 10,
          width: hubW,
          height: hubH,
          bgColor: `${theme.accentColor}26`,
          borderColor: theme.accentColor,
          borderWidth: 2,
          color: '#FFFFFF',
          fontSize: 16,
          bold: true,
          zIndex: 6,
        });
      }

      // 5. Orbiting experience badge pills placed cleanly around the perimeter (guaranteed zero edge clipping)
      const orbitSlots = [
        { x: 46, y: 8.5 },
        { x: 76, y: 10 },
        { x: 76, y: 76 },
        { x: 46, y: 78 },
      ];
      expNodes.forEach((node, idx) => {
        const isActNode = idx === activeNodeIdx;
        const slot = orbitSlots[idx % orbitSlots.length];
        const accent = node.accentColor || theme.chartPalette[idx % theme.chartPalette.length];
        const nodeImg = validPhoto(node.imageUrl);
        const jumpIdx =
          typeof node.jumpToSlideNumber === 'number' && node.jumpToSlideNumber >= 1
            ? node.jumpToSlideNumber - 1
            : undefined;
        els.push({
          id: uid(`wheel-node-${idx + 1}`),
          morphId: `wheel-node-${idx}`,
          type: 'card',
          content: `${node.label}${node.sublabel ? `\n${node.sublabel}` : ''}`,
          x: slot.x,
          y: slot.y,
          width: isActNode ? 22 : 20.5,
          height: isActNode ? 15.8 : 14.8,
          bgColor: bgImage ? 'rgba(10, 17, 34, 0.88)' : theme.surfaceBg,
          borderColor: isActNode ? accent : `${accent}66`,
          borderWidth: isActNode ? 2 : 1.2,
          borderRadius: 14,
          backdropBlur: 10,
          opacity: isActNode ? 1 : 0.86,
          padding: 10,
          color: bgImage ? '#FFFFFF' : theme.titleColor,
          shadow: isActNode ? 'glow' : 'md',
          slideJumpIndex: jumpIdx,
          zIndex: isActNode ? 9 : 8,
          cardData: {
            variant: 'callout',
            eyebrow: node.eyebrow || `0${idx + 1}`,
            title: node.label,
            body: node.sublabel || node.body,
            accentColor: accent,
            accentPosition: nodeImg ? 'none' : 'left',
            imageUrl: nodeImg,
            imageAlt: node.label,
            imageLayout: nodeImg ? 'background' : undefined,
          },
          animation: makeAnim(
            uid(`a-wn-${idx}`),
            'zoom',
            'entrance',
            'after_previous',
            480,
            60 + idx * 80,
            nextOrder()
          ),
        });
      });
      break;
    }

    // ── 4. SHAPE MASK EDITORIAL (Slides by Sander magazine collage: arch + slant + circle masked photos) ──
    case 'shape_mask_editorial': {
      const imgs = panels.map((p) => validPhoto(p.imageUrl)).filter(Boolean) as string[];
      if (heroPhoto && !imgs.includes(heroPhoto)) imgs.unshift(heroPhoto);

      if (scene.eyebrow?.trim()) {
        els.push({
          id: uid('eyebrow'),
          morphId: 'scene-eyebrow',
          type: 'text',
          content: scene.eyebrow.trim().toUpperCase(),
          x: 6,
          y: 12,
          width: 40,
          height: 5,
          fontSize: 11.5,
          bold: true,
          letterSpacing: 2,
          color: theme.accentColor,
          padding: 0,
          zIndex: 7,
        });
      }

      els.push({
        id: uid('accent-bar'),
        morphId: 'scene-accent-bar',
        type: 'shape',
        shapeKind: 'rounded_rect',
        content: '',
        x: 6,
        y: 18,
        width: 5,
        height: 0.85,
        bgColor: theme.accentColor,
        zIndex: 7,
      });

      els.push({
        id: uid('title'),
        morphId: 'scene-title',
        type: 'title',
        content: scene.title,
        x: 6,
        y: 21,
        width: 40,
        height: 22,
        fontSize: clampFont(scene.title, 38, 26, 24),
        bold: true,
        color: theme.titleColor,
        padding: 0,
        fontFamily: theme.fontTitle,
        lineHeight: 1.1,
        zIndex: 7,
      });

      if (scene.subtitle?.trim() || scene.body?.trim()) {
        els.push({
          id: uid('subtitle'),
          morphId: 'scene-subtitle',
          type: 'subtitle',
          content: scene.subtitle?.trim() || scene.body!.trim(),
          x: 6,
          y: 45,
          width: 39,
          height: 15,
          fontSize: 15,
          color: theme.bodyColor,
          padding: 0,
          lineHeight: 1.48,
          zIndex: 7,
        });
      }

      panels.slice(0, 2).forEach((p, i) => {
        els.push({
          id: uid(`ed-card-${i + 1}`),
          morphId: `editorial-card-${i}`,
          type: 'card',
          content: `${p.label}\n${p.sublabel || p.body || ''}`,
          x: 6 + i * 20.5,
          y: 65,
          width: 19,
          height: 23,
          bgColor: theme.surfaceBg,
          borderColor: theme.surfaceBorder,
          borderRadius: 14,
          padding: 14,
          zIndex: 7,
          cardData: {
            variant: 'callout',
            eyebrow: p.eyebrow || `0${i + 1}`,
            title: p.label,
            body: p.sublabel || p.body,
            accentColor: p.accentColor || theme.chartPalette[i % theme.chartPalette.length],
            accentPosition: 'top',
          },
        });
      });

      // Right magazine masked photography composition
      const maskSpecs: Array<{ x: number; y: number; w: number; h: number; shape: SlideClipShape }> = [
        { x: 50, y: 11, w: 25, h: 78, shape: scene.clipShape || 'arch' },
        { x: 77, y: 11, w: 18, h: 42, shape: 'slant_right' },
        { x: 77, y: 56, w: 18, h: 32, shape: 'circle' },
      ];
      maskSpecs.forEach((m, i) => {
        const src = imgs[i] || imgs[0];
        if (src) {
          els.push({
            id: uid(`mask-photo-${i + 1}`),
            morphId: `mask-photo-${i}`,
            type: 'image',
            content: src,
            imageAlt: panels[i]?.label || scene.title,
            imageFit: 'cover',
            clipShape: m.shape,
            x: m.x,
            y: m.y,
            width: m.w,
            height: m.h,
            shadow: 'lg',
            zIndex: 6,
            animation: makeAnim(uid(`a-mp-${i}`), 'zoom', 'entrance', 'after_previous', 600, i * 100, nextOrder()),
          });
        }
      });
      break;
    }

    // ── 5. LAYER REVEAL SCENE (Diagonal geometric overlay panels parting to reveal visual story) ──
    case 'layer_reveal_scene': {
      if (primaryBg) {
        bgImage = primaryBg;
        bgOverlayGradient = 'linear-gradient(120deg, rgba(6,10,22,0.84) 0%, rgba(6,10,22,0.42) 60%, rgba(6,10,22,0.75) 100%)';
      }
      els.push(
        {
          id: uid('curtain-left'),
          morphId: 'reveal-band-left',
          type: 'shape',
          shapeKind: 'diagonal_band',
          content: '',
          x: -14,
          y: -4,
          width: 22,
          height: 108,
          bgColor: `${theme.accentColor}33`,
          zIndex: 3,
        },
        {
          id: uid('curtain-right'),
          morphId: 'reveal-band-right',
          type: 'shape',
          shapeKind: 'diagonal_band',
          content: '',
          x: 84,
          y: -4,
          width: 24,
          height: 108,
          bgColor: `${theme.accentColor}26`,
          zIndex: 3,
        }
      );

      els.push({
        id: uid('title'),
        morphId: 'scene-title',
        type: 'title',
        content: scene.title,
        x: 10,
        y: 24,
        width: 80,
        height: 22,
        fontSize: clampFont(scene.title, 46, 30, 28),
        bold: true,
        color: primaryBg ? '#FFFFFF' : theme.titleColor,
        textAlign: 'center',
        padding: 0,
        zIndex: 7,
      });

      if (scene.subtitle?.trim()) {
        els.push({
          id: uid('subtitle'),
          morphId: 'scene-subtitle',
          type: 'subtitle',
          content: scene.subtitle.trim(),
          x: 18,
          y: 48,
          width: 64,
          height: 14,
          fontSize: 17,
          color: primaryBg ? '#E2E8F0' : theme.bodyColor,
          textAlign: 'center',
          padding: 0,
          zIndex: 7,
        });
      }

      if (panels.length > 0) {
        const list = panels.slice(0, 3);
        const gap = 2.4;
        const w = (80 - gap * (list.length - 1)) / list.length;
        list.forEach((p, i) => {
          els.push({
            id: uid(`rev-card-${i + 1}`),
            morphId: `reveal-card-${i}`,
            type: 'card',
            content: `${p.label}\n${p.sublabel || p.body || ''}`,
            x: Math.round((10 + i * (w + gap)) * 10) / 10,
            y: 66,
            width: Math.round(w * 10) / 10,
            height: 22,
            bgColor: 'rgba(15, 23, 42, 0.78)',
            borderColor: `${theme.accentColor}66`,
            borderRadius: 14,
            backdropBlur: 10,
            color: '#FFFFFF',
            zIndex: 7,
            cardData: {
              variant: 'callout',
              eyebrow: p.eyebrow || `0${i + 1}`,
              title: p.label,
              body: p.sublabel || p.body,
              accentColor: p.accentColor || theme.chartPalette[i % theme.chartPalette.length],
              accentPosition: 'top',
            },
          });
        });
      }
      break;
    }

    // ── 6. PARALLAX SHOWCASE (Multi-depth layers moving at distinct velocities) ──
    case 'parallax_showcase': {
      if (primaryBg) {
        bgImage = primaryBg;
        bgOverlayGradient = 'linear-gradient(110deg, rgba(6,10,22,0.88) 0%, rgba(6,10,22,0.52) 100%)';
      }
      // Midground parallax frame
      if (heroPhoto) {
        els.push({
          id: uid('parallax-mid'),
          morphId: 'parallax-mid-photo',
          type: 'image',
          content: heroPhoto,
          imageAlt: scene.title,
          imageFit: 'cover',
          clipShape: scene.clipShape || 'rounded',
          x: 48,
          y: 12,
          width: 45,
          height: 76,
          borderRadius: 22,
          imageZoom: scene.imageZoom ?? 1.08,
          imageOffsetX: scene.imageOffsetX ?? 50,
          imageOffsetY: scene.imageOffsetY ?? 50,
          shadow: 'lg',
          zIndex: 4,
        });
      }
      els.push({
        id: uid('title'),
        morphId: 'scene-title',
        type: 'title',
        content: scene.title,
        x: 6,
        y: 22,
        width: 40,
        height: 26,
        fontSize: clampFont(scene.title, 42, 28, 22),
        bold: true,
        color: primaryBg ? '#FFFFFF' : theme.titleColor,
        padding: 0,
        zIndex: 7,
      });
      if (scene.subtitle?.trim()) {
        els.push({
          id: uid('subtitle'),
          morphId: 'scene-subtitle',
          type: 'subtitle',
          content: scene.subtitle.trim(),
          x: 6,
          y: 50,
          width: 39,
          height: 18,
          fontSize: 15.5,
          color: primaryBg ? '#CBD5E1' : theme.bodyColor,
          padding: 0,
          zIndex: 7,
        });
      }
      if (panels[0]) {
        els.push({
          id: uid('parallax-fg'),
          morphId: 'parallax-fg-card',
          type: 'card',
          content: panels[0].label,
          x: 38,
          y: 68,
          width: 28,
          height: 19,
          bgColor: 'rgba(10, 17, 34, 0.88)',
          borderColor: `${theme.accentColor}88`,
          borderRadius: 16,
          backdropBlur: 12,
          color: '#FFFFFF',
          shadow: 'lg',
          zIndex: 9,
          cardData: {
            variant: 'callout',
            eyebrow: panels[0].eyebrow || 'DEPTH LAYER',
            title: panels[0].label,
            body: panels[0].sublabel || panels[0].body,
            accentColor: theme.accentColor,
            accentPosition: 'left',
          },
        });
      }
      break;
    }

    // ── 7. PHOTO CROP ZOOM (Dramatic image crop/zoom transformation across slides) ──
    case 'photo_crop_zoom': {
      if (heroPhoto) {
        els.push({
          id: uid('crop-hero'),
          morphId: 'crop-hero-photo',
          type: 'image',
          content: heroPhoto,
          imageAlt: scene.title,
          imageFit: 'cover',
          clipShape: scene.clipShape || 'rounded',
          x: 6,
          y: 10,
          width: 56,
          height: 80,
          borderRadius: 24,
          imageZoom: scene.imageZoom ?? 1.25,
          imageOffsetX: scene.imageOffsetX ?? 50,
          imageOffsetY: scene.imageOffsetY ?? 45,
          shadow: 'lg',
          zIndex: 5,
        });
      }
      els.push({
        id: uid('title'),
        morphId: 'scene-title',
        type: 'title',
        content: scene.title,
        x: 65,
        y: 20,
        width: 30,
        height: 26,
        fontSize: clampFont(scene.title, 34, 24, 20),
        bold: true,
        color: theme.titleColor,
        padding: 0,
        zIndex: 7,
      });
      if (scene.subtitle?.trim()) {
        els.push({
          id: uid('subtitle'),
          morphId: 'scene-subtitle',
          type: 'subtitle',
          content: scene.subtitle.trim(),
          x: 65,
          y: 48,
          width: 30,
          height: 22,
          fontSize: 14.5,
          color: theme.bodyColor,
          padding: 0,
          zIndex: 7,
        });
      }
      break;
    }

    // ── 8. SPLIT MERGE DIAGRAM (Central hero visual + separated component callouts) ──
    case 'split_merge_diagram': {
      els.push({
        id: uid('title'),
        morphId: 'scene-title',
        type: 'title',
        content: scene.title,
        x: 8,
        y: 7,
        width: 84,
        height: 12,
        fontSize: clampFont(scene.title, 34, 24, 34),
        bold: true,
        color: theme.titleColor,
        textAlign: 'center',
        padding: 0,
        zIndex: 7,
      });
      if (heroPhoto) {
        els.push({
          id: uid('split-core'),
          morphId: 'split-core-visual',
          type: 'image',
          content: heroPhoto,
          imageAlt: scene.title,
          imageFit: 'cover',
          clipShape: scene.clipShape || 'circle',
          x: 37,
          y: 26,
          width: 26,
          height: 46,
          borderColor: theme.accentColor,
          borderWidth: 2,
          shadow: 'glow',
          zIndex: 6,
        });
      }
      const slots = [
        { x: 6, y: 26 },
        { x: 68, y: 26 },
        { x: 6, y: 60 },
        { x: 68, y: 60 },
      ];
      panels.slice(0, 4).forEach((p, idx) => {
        const s = slots[idx];
        els.push({
          id: uid(`split-node-${idx + 1}`),
          morphId: `split-node-${idx}`,
          type: 'card',
          content: `${p.label}\n${p.sublabel || p.body || ''}`,
          x: s.x,
          y: s.y,
          width: 26,
          height: 24,
          bgColor: theme.surfaceBg,
          borderColor: theme.surfaceBorder,
          borderRadius: 14,
          padding: 14,
          zIndex: 7,
          cardData: {
            variant: 'callout',
            eyebrow: p.eyebrow || `0${idx + 1}`,
            title: p.label,
            body: p.sublabel || p.body,
            accentColor: p.accentColor || theme.chartPalette[idx % theme.chartPalette.length],
            accentPosition: idx % 2 === 0 ? 'left' : 'top',
          },
        });
      });
      break;
    }

    // ── 9. CINEMATIC CLOSING (Full-screen photograph + circular reveal ring + bold closing statement) ──
    case 'cinematic_closing': {
      if (primaryBg) {
        bgImage = primaryBg;
        bgOverlayGradient =
          'radial-gradient(circle at 50% 48%, rgba(6,10,22,0.52) 0%, rgba(6,10,22,0.88) 100%)';
      }
      const titleClr = primaryBg ? '#FFFFFF' : theme.titleColor;
      const subClr = primaryBg ? '#E2E8F0' : theme.bodyColor;

      // Subtle expanding framing ring echoing any prior rotating wheel
      els.push({
        id: uid('closing-ring'),
        morphId: 'wheel-outer-ring',
        type: 'shape',
        shapeKind: 'donut_ring',
        content: '',
        x: 24,
        y: 4,
        width: 52,
        height: 92,
        rotation: 15,
        opacity: 0.22,
        bgColor: 'transparent',
        borderColor: theme.accentColor,
        borderWidth: 2,
        zIndex: 3,
      });

      if (scene.eyebrow?.trim()) {
        els.push({
          id: uid('eyebrow'),
          morphId: 'scene-eyebrow',
          type: 'text',
          content: scene.eyebrow.trim().toUpperCase(),
          x: 15,
          y: 19,
          width: 70,
          height: 5,
          fontSize: 12,
          bold: true,
          letterSpacing: 2.4,
          color: theme.accentColor,
          textAlign: 'center',
          padding: 0,
          zIndex: 7,
        });
      }

      els.push({
        id: uid('title'),
        morphId: 'scene-title',
        type: 'title',
        content: scene.title || 'Beyond Every Horizon',
        x: 10,
        y: 27,
        width: 80,
        height: 26,
        fontSize: clampFont(scene.title, 48, 30, 28),
        bold: true,
        color: titleClr,
        textAlign: 'center',
        verticalAlign: 'middle',
        padding: 0,
        fontFamily: theme.fontTitle,
        lineHeight: 1.1,
        zIndex: 7,
        animation: makeAnim(uid('a-cl-title'), 'zoom', 'entrance', 'with_previous', 750, 80, nextOrder()),
      });

      if (scene.subtitle?.trim() || scene.body?.trim()) {
        els.push({
          id: uid('subtitle'),
          morphId: 'scene-subtitle',
          type: 'subtitle',
          content: scene.subtitle?.trim() || scene.body!.trim(),
          x: 16,
          y: 55,
          width: 68,
          height: 14,
          fontSize: 17,
          color: subClr,
          textAlign: 'center',
          padding: 0,
          lineHeight: 1.45,
          zIndex: 7,
          animation: makeAnim(uid('a-cl-sub'), 'fade', 'entrance', 'after_previous', 600, 120, nextOrder()),
        });
      }

      if (scene.ctaText?.trim() || scene.metadata?.trim()) {
        els.push({
          id: uid('cta-pill'),
          morphId: 'scene-meta',
          type: 'card',
          content: scene.ctaText?.trim() || scene.metadata!.trim(),
          x: 30,
          y: 74,
          width: 40,
          height: 10,
          bgColor: primaryBg ? 'rgba(15, 23, 42, 0.78)' : theme.accentSoft,
          borderColor: `${theme.accentColor}AA`,
          borderWidth: 1.5,
          borderRadius: 999,
          backdropBlur: 10,
          color: primaryBg ? '#FFFFFF' : theme.titleColor,
          zIndex: 7,
          cardData: {
            variant: 'pill',
            title: scene.ctaText?.trim() || scene.metadata!.trim(),
            accentColor: theme.accentColor,
            accentPosition: 'none',
            align: 'center',
          },
          animation: makeAnim(uid('a-cl-cta'), 'fade', 'entrance', 'after_previous', 550, 140, nextOrder()),
        });
      }
      break;
    }

    // ── 10. HORIZONTAL TIMELINE PAN (Continuous horizontal track + alternating numbered circles panning left via Push) ──
    case 'horizontal_timeline_pan': {
      const startNum = (scene.timelineOffset ?? 0) + 1;
      const trackNodes: MotionScenePanelItem[] =
        panels.length >= 1
          ? panels.slice(0, 3)
          : [
              { label: 'Discovery', sublabel: 'Define user insights & core requirements' },
              { label: 'Architecture', sublabel: 'Build scalable core systems & prototypes' },
              { label: 'Launch', sublabel: 'Ship globally with continuous telemetry' },
            ];
      const accentClr = theme.isDark ? '#F5B700' : theme.accentColor;
      const lineClr = theme.isDark ? 'rgba(226,232,240,0.45)' : '#1E293B';

      // Centered header + accent pill badge
      els.push({
        id: uid('tl-title'),
        type: 'title',
        content: (scene.title || 'TIMELINE').toUpperCase(),
        x: 20,
        y: 6,
        width: 60,
        height: 11,
        fontSize: clampFont(scene.title, 34, 24, 24),
        bold: true,
        color: theme.titleColor,
        textAlign: 'center',
        padding: 0,
        zIndex: 6,
      });

      if (scene.eyebrow?.trim() || scene.subtitle?.trim()) {
        els.push({
          id: uid('tl-badge'),
          type: 'shape',
          shapeKind: 'rounded_rect',
          content: (scene.eyebrow?.trim() || scene.subtitle!.trim()).toUpperCase(),
          x: 40,
          y: 17.5,
          width: 20,
          height: 5.5,
          bgColor: accentClr,
          color: '#111827',
          fontSize: 11.5,
          bold: true,
          letterSpacing: 1.4,
          textAlign: 'center',
          verticalAlign: 'middle',
          zIndex: 6,
        });
      }

      // Continuous horizontal track line extending edge-to-edge so Push Left connects seamlessly!
      const lineStartX = startNum > 1 ? 0 : 18;
      els.push({
        id: uid('tl-track'),
        type: 'shape',
        shapeKind: 'line',
        content: '',
        x: lineStartX,
        y: 52,
        width: 100 - lineStartX,
        height: 1,
        bgColor: lineClr,
        borderColor: lineClr,
        borderWidth: 1.6,
        zIndex: 3,
      });

      const nodeXs = trackNodes.length === 1 ? [50] : trackNodes.length === 2 ? [30, 70] : [20, 50, 80];
      trackNodes.forEach((node, idx) => {
        const cx = nodeXs[idx];
        const isAbove = idx % 2 === 0;
        const numTxt = node.eyebrow || String(startNum + idx);

        // Outer crisp ring + inner accent circle (exact 16:9 aspect circle: w=5.6, h=10)
        els.push({
          id: uid(`tl-ring-${idx + 1}`),
          type: 'shape',
          shapeKind: 'ellipse',
          content: '',
          x: cx - 3.3,
          y: 46.5,
          width: 6.6,
          height: 11.8,
          bgColor: theme.bgColor,
          borderColor: lineClr,
          borderWidth: 2,
          zIndex: 5,
        });
        els.push({
          id: uid(`tl-dot-${idx + 1}`),
          type: 'shape',
          shapeKind: 'ellipse',
          content: numTxt,
          x: cx - 2.4,
          y: 48.1,
          width: 4.8,
          height: 8.6,
          bgColor: node.accentColor || accentClr,
          color: '#111827',
          fontSize: 15,
          bold: true,
          textAlign: 'center',
          verticalAlign: 'middle',
          zIndex: 6,
          animation: makeAnim(uid(`a-tld-${idx}`), 'zoom', 'entrance', 'with_previous', 450, idx * 100, nextOrder()),
        });

        // Alternating label + description above / below the track
        els.push({
          id: uid(`tl-lbl-${idx + 1}`),
          type: 'text',
          content: node.label.toUpperCase(),
          x: cx - 13,
          y: isAbove ? 38.5 : 62,
          width: 26,
          height: 6,
          fontSize: 14,
          bold: true,
          color: theme.titleColor,
          textAlign: 'center',
          padding: 0,
          zIndex: 6,
        });
        if (node.sublabel || node.body) {
          els.push({
            id: uid(`tl-desc-${idx + 1}`),
            type: 'text',
            content: node.sublabel || node.body || '',
            x: cx - 13,
            y: isAbove ? 26.5 : 68.5,
            width: 26,
            height: 11.5,
            fontSize: 12,
            color: theme.mutedColor,
            textAlign: 'center',
            lineHeight: 1.4,
            padding: 0,
            zIndex: 6,
          });
        }
      });
      break;
    }

    // ── 11. VERTICAL SCROLL CANVAS (Single continuous photo scrolling upward via Push Up with peeking bottom headline!) ──
    case 'vertical_scroll_canvas': {
      const scrollPhoto = primaryBg || heroPhoto;
      if (scrollPhoto) {
        // Place photo as an image element with controlled vertical offset so consecutive slides pan down one image!
        els.push({
          id: uid('scroll-bg-photo'),
          type: 'image',
          content: scrollPhoto,
          imageAlt: scene.title,
          imageFit: 'cover',
          imageZoom: scene.imageZoom ?? 1.28,
          imageOffsetX: scene.imageOffsetX ?? 50,
          imageOffsetY: scene.imageOffsetY ?? 20,
          x: 0,
          y: 0,
          width: 100,
          height: 100,
          zIndex: 1,
        });
        bgOverlayGradient =
          'linear-gradient(180deg, rgba(6,10,16,0.52) 0%, rgba(6,10,16,0.68) 55%, rgba(6,10,16,0.82) 100%)';
      }

      els.push({
        id: uid('scroll-title'),
        type: 'title',
        content: (scene.title || 'SCROLLING EFFECT').toUpperCase(),
        x: 10,
        y: 24,
        width: 80,
        height: 18,
        fontSize: clampFont(scene.title, 54, 34, 22),
        bold: true,
        letterSpacing: 2.5,
        color: '#FFFFFF',
        textAlign: 'center',
        padding: 0,
        zIndex: 7,
      });

      if (scene.subtitle?.trim() || scene.eyebrow?.trim()) {
        els.push({
          id: uid('scroll-sub'),
          type: 'subtitle',
          content: (scene.subtitle?.trim() || scene.eyebrow!.trim()).toUpperCase(),
          x: 16,
          y: 44,
          width: 68,
          height: 12,
          fontSize: 22,
          letterSpacing: 3.5,
          color: '#F5B700',
          textAlign: 'center',
          padding: 0,
          zIndex: 7,
        });
      }

      if (scene.body?.trim()) {
        els.push({
          id: uid('scroll-body'),
          type: 'text',
          content: scene.body.trim(),
          x: 20,
          y: 59,
          width: 60,
          height: 16,
          fontSize: 15,
          color: '#E2E8F0',
          textAlign: 'center',
          lineHeight: 1.5,
          padding: 0,
          zIndex: 7,
        });
      }

      // Peeking next section headline at the very bottom edge (invites vertical Push Up scroll!)
      if (scene.peekNextHeading?.trim()) {
        els.push({
          id: uid('scroll-peek'),
          type: 'title',
          content: scene.peekNextHeading.trim().toUpperCase(),
          x: 10,
          y: 91.5,
          width: 45,
          height: 12,
          fontSize: 34,
          bold: true,
          letterSpacing: 1.5,
          color: '#FFFFFF',
          textAlign: 'left',
          padding: 0,
          zIndex: 8,
        });
      }
      break;
    }

    // ── 12. SPLIT OBJECT PAN (Pro's Yellow -> Cons Dark with shared showcase frame panning seamlessly across slide seam!) ──
    case 'split_object_pan': {
      const isCons = scene.splitSide === 'right_cons';
      const brandYellow = '#F5B700';
      const darkCharcoal = '#181A1F';
      bgColor = isCons ? darkCharcoal : brandYellow;
      bgGradient = undefined;

      if (isCons) {
        // Left yellow continuation edge band so Push Left seam matches Slide 1's yellow background!
        els.push({
          id: uid('split-seam-bar'),
          type: 'shape',
          shapeKind: 'rectangle',
          content: '',
          x: 0,
          y: 0,
          width: 22,
          height: 100,
          bgColor: brandYellow,
          zIndex: 2,
        });
      }

      // Shared showcase photo anchored across the right seam (Pro's) or left seam (Cons)
      const showcaseImg = heroPhoto || primaryBg;
      if (showcaseImg) {
        els.push({
          id: uid('split-frame-bezel'),
          type: 'shape',
          shapeKind: 'rounded_rect',
          content: '',
          x: isCons ? -10 : 66,
          y: 18,
          width: 62,
          height: 64,
          bgColor: '#22262E',
          borderColor: '#3B4252',
          borderWidth: 2,
          borderRadius: 16,
          shadow: 'lg',
          zIndex: 4,
        });
        els.push({
          id: uid('split-showcase-img'),
          type: 'image',
          content: showcaseImg,
          imageAlt: scene.title,
          imageFit: 'cover',
          x: isCons ? -8 : 68,
          y: 20.5,
          width: 58,
          height: 57,
          borderRadius: 10,
          zIndex: 5,
        });
      }

      if (!isCons) {
        // Left check circle badge on Pro's slide
        els.push({
          id: uid('split-check'),
          type: 'shape',
          shapeKind: 'ellipse',
          content: '✓',
          x: 8.5,
          y: 38,
          width: 13.5,
          height: 24,
          bgColor: darkCharcoal,
          color: brandYellow,
          fontSize: 44,
          bold: true,
          textAlign: 'center',
          verticalAlign: 'middle',
          zIndex: 6,
        });
      }

      const textX = isCons ? 64 : 28;
      const textW = isCons ? 31 : 34;
      const headingClr = isCons ? brandYellow : '#111827';
      const itemTitleClr = isCons ? brandYellow : '#1F2937';
      const itemBodyClr = isCons ? '#CBD5E1' : '#374151';

      els.push({
        id: uid('split-heading'),
        type: 'title',
        content: (scene.title || (isCons ? 'CONS' : "PRO'S")).toUpperCase(),
        x: textX,
        y: 12,
        width: textW,
        height: 11,
        fontSize: 34,
        bold: true,
        color: headingClr,
        textAlign: isCons ? 'left' : 'right',
        padding: 0,
        zIndex: 7,
      });

      const listPoints = (panels.length ? panels : [{ label: 'Key Advantage', sublabel: 'High velocity & seamless integration' }]).slice(0, 4);
      listPoints.forEach((pt, idx) => {
        const py = 26 + idx * 16;
        els.push({
          id: uid(`split-pt-t-${idx + 1}`),
          type: 'text',
          content: pt.label.toUpperCase(),
          x: textX,
          y: py,
          width: textW,
          height: 5,
          fontSize: 13.5,
          bold: true,
          color: itemTitleClr,
          textAlign: isCons ? 'left' : 'right',
          padding: 0,
          zIndex: 7,
        });
        if (pt.sublabel || pt.body) {
          els.push({
            id: uid(`split-pt-b-${idx + 1}`),
            type: 'text',
            content: pt.sublabel || pt.body || '',
            x: textX,
            y: py + 5.2,
            width: textW,
            height: 9,
            fontSize: 11.5,
            color: itemBodyClr,
            textAlign: isCons ? 'left' : 'right',
            lineHeight: 1.38,
            padding: 0,
            zIndex: 7,
          });
        }
      });
      break;
    }

    // ── 13. WINDING ROADMAP PATH (Dark charcoal + crisp continuous white path line + glowing yellow node turning Down/Right/Down!) ──
    case 'winding_roadmap_path': {
      const turnMode = scene.pathTurnMode || 'opener_down';
      const roadYellow = '#F5B700';
      const roadBg = '#181A1F';
      bgColor = roadBg;
      bgGradient = undefined;

      const dotW = 3.8;
      const dotH = 6.8;

      if (turnMode === 'opener_down') {
        els.push({
          id: uid('rm-title'),
          type: 'title',
          content: (scene.title || 'ROADMAP').toUpperCase(),
          x: 15,
          y: 34,
          width: 70,
          height: 15,
          fontSize: clampFont(scene.title, 54, 34, 20),
          bold: true,
          letterSpacing: 1.5,
          color: roadYellow,
          textAlign: 'center',
          padding: 0,
          zIndex: 6,
        });
        if (scene.subtitle?.trim() || scene.body?.trim()) {
          els.push({
            id: uid('rm-sub'),
            type: 'subtitle',
            content: scene.subtitle?.trim() || scene.body!.trim(),
            x: 22,
            y: 50,
            width: 56,
            height: 12,
            fontSize: 15,
            color: '#CBD5E1',
            textAlign: 'center',
            lineHeight: 1.45,
            padding: 0,
            zIndex: 6,
          });
        }
        // Vertical line dropping straight from dot to bottom edge (y=72..100)
        els.push({
          id: uid('rm-line-down'),
          type: 'shape',
          shapeKind: 'rectangle',
          content: '',
          x: 49.9,
          y: 72,
          width: 0.25,
          height: 28,
          bgColor: '#E2E8F0',
          zIndex: 4,
        });
        els.push({
          id: uid('rm-dot'),
          type: 'shape',
          shapeKind: 'ellipse',
          content: '',
          x: 50 - dotW / 2,
          y: 72 - dotH / 2,
          width: dotW,
          height: dotH,
          bgColor: roadYellow,
          shadow: 'glow',
          zIndex: 6,
        });
      } else if (turnMode === 'top_to_right') {
        // Line enters from top (x=50, y=0..52), hits dot, turns 90° right (x=50..100, y=52)
        els.push(
          {
            id: uid('rm-line-in'),
            type: 'shape',
            shapeKind: 'rectangle',
            content: '',
            x: 49.9,
            y: 0,
            width: 0.25,
            height: 52,
            bgColor: '#E2E8F0',
            zIndex: 4,
          },
          {
            id: uid('rm-line-out'),
            type: 'shape',
            shapeKind: 'rectangle',
            content: '',
            x: 50,
            y: 51.8,
            width: 50,
            height: 0.4,
            bgColor: '#E2E8F0',
            zIndex: 4,
          },
          {
            id: uid('rm-dot'),
            type: 'shape',
            shapeKind: 'ellipse',
            content: '',
            x: 50 - dotW / 2,
            y: 52 - dotH / 2,
            width: dotW,
            height: dotH,
            bgColor: roadYellow,
            shadow: 'glow',
            zIndex: 6,
          }
        );
        // Step content positioned cleanly on left of vertical line
        els.push({
          id: uid('rm-step-kicker'),
          type: 'text',
          content: (scene.eyebrow || 'STEP 1').toUpperCase(),
          x: 8,
          y: 34,
          width: 36,
          height: 6,
          fontSize: 20,
          bold: true,
          color: roadYellow,
          textAlign: 'right',
          padding: 0,
          zIndex: 6,
        });
        els.push({
          id: uid('rm-step-title'),
          type: 'title',
          content: scene.title.toUpperCase(),
          x: 8,
          y: 41,
          width: 36,
          height: 16,
          fontSize: clampFont(scene.title, 28, 20, 22),
          bold: true,
          color: '#FFFFFF',
          textAlign: 'right',
          lineHeight: 1.15,
          padding: 0,
          zIndex: 6,
        });
        if (scene.subtitle?.trim() || scene.body?.trim()) {
          els.push({
            id: uid('rm-step-body'),
            type: 'text',
            content: scene.subtitle?.trim() || scene.body!.trim(),
            x: 8,
            y: 59,
            width: 36,
            height: 18,
            fontSize: 13.5,
            color: '#CBD5E1',
            textAlign: 'right',
            lineHeight: 1.5,
            padding: 0,
            zIndex: 6,
          });
        }
      } else if (turnMode === 'left_to_down') {
        // Line enters from left edge (x=0..50, y=52), hits dot at center, turns 90° downward (x=50, y=52..100) — exact Image 6!
        els.push(
          {
            id: uid('rm-line-in'),
            type: 'shape',
            shapeKind: 'rectangle',
            content: '',
            x: 0,
            y: 51.8,
            width: 50,
            height: 0.4,
            bgColor: '#E2E8F0',
            zIndex: 4,
          },
          {
            id: uid('rm-line-out'),
            type: 'shape',
            shapeKind: 'rectangle',
            content: '',
            x: 49.9,
            y: 52,
            width: 0.25,
            height: 48,
            bgColor: '#E2E8F0',
            zIndex: 4,
          },
          {
            id: uid('rm-dot'),
            type: 'shape',
            shapeKind: 'ellipse',
            content: '',
            x: 50 - dotW / 2,
            y: 52 - dotH / 2,
            width: dotW,
            height: dotH,
            bgColor: roadYellow,
            shadow: 'glow',
            zIndex: 6,
          }
        );
        els.push({
          id: uid('rm-step-kicker'),
          type: 'text',
          content: (scene.eyebrow || 'STEP 2').toUpperCase(),
          x: 58,
          y: 34,
          width: 35,
          height: 6,
          fontSize: 20,
          bold: true,
          color: roadYellow,
          textAlign: 'left',
          padding: 0,
          zIndex: 6,
        });
        els.push({
          id: uid('rm-step-title'),
          type: 'title',
          content: scene.title.toUpperCase(),
          x: 58,
          y: 41,
          width: 35,
          height: 16,
          fontSize: clampFont(scene.title, 28, 20, 22),
          bold: true,
          color: '#FFFFFF',
          textAlign: 'left',
          lineHeight: 1.15,
          padding: 0,
          zIndex: 6,
        });
        if (scene.subtitle?.trim() || scene.body?.trim()) {
          els.push({
            id: uid('rm-step-body'),
            type: 'text',
            content: scene.subtitle?.trim() || scene.body!.trim(),
            x: 58,
            y: 59,
            width: 35,
            height: 18,
            fontSize: 13.5,
            color: '#CBD5E1',
            textAlign: 'left',
            lineHeight: 1.5,
            padding: 0,
            zIndex: 6,
          });
        }
      } else {
        // top_to_finish: Line enters from top (x=50, y=0..38), lands on final glowing dot + centered closing message
        els.push(
          {
            id: uid('rm-line-in'),
            type: 'shape',
            shapeKind: 'rectangle',
            content: '',
            x: 49.9,
            y: 0,
            width: 0.25,
            height: 36,
            bgColor: '#E2E8F0',
            zIndex: 4,
          },
          {
            id: uid('rm-dot'),
            type: 'shape',
            shapeKind: 'ellipse',
            content: '',
            x: 50 - dotW / 2,
            y: 36 - dotH / 2,
            width: dotW,
            height: dotH,
            bgColor: roadYellow,
            shadow: 'glow',
            zIndex: 6,
          }
        );
        els.push({
          id: uid('rm-fin-kicker'),
          type: 'text',
          content: (scene.eyebrow || 'DESTINATION').toUpperCase(),
          x: 20,
          y: 45,
          width: 60,
          height: 6,
          fontSize: 16,
          bold: true,
          letterSpacing: 2,
          color: roadYellow,
          textAlign: 'center',
          padding: 0,
          zIndex: 6,
        });
        els.push({
          id: uid('rm-fin-title'),
          type: 'title',
          content: scene.title.toUpperCase(),
          x: 15,
          y: 52,
          width: 70,
          height: 16,
          fontSize: clampFont(scene.title, 42, 28, 24),
          bold: true,
          color: '#FFFFFF',
          textAlign: 'center',
          padding: 0,
          zIndex: 6,
        });
        if (scene.subtitle?.trim() || scene.body?.trim()) {
          els.push({
            id: uid('rm-fin-body'),
            type: 'subtitle',
            content: scene.subtitle?.trim() || scene.body!.trim(),
            x: 22,
            y: 70,
            width: 56,
            height: 14,
            fontSize: 15,
            color: '#CBD5E1',
            textAlign: 'center',
            lineHeight: 1.5,
            padding: 0,
            zIndex: 6,
          });
        }
      }
      break;
    }
  }

  return {
    id: `${slideIdPrefix}-${sNum}`,
    title: scene.title || `Slide ${sNum}`,
    layout: 'blank',
    theme: theme.id,
    motionStyle: mapSceneToMotionStyle(scene.sceneType),
    bgColor,
    bgGradient,
    bgImage,
    bgImageFit: bgImage ? 'cover' : undefined,
    bgImageOpacity: bgImage ? 1 : undefined,
    bgOverlayGradient,
    elements: els,
    transition: defaultTransitionForScene(scene, slideIdx),
    notes: scene.notes || '',
    footerText: scene.footerText,
    sectionName: scene.sectionName,
  };
}

/**
 * Cross-Slide Continuity Pass:
 * Injects clean, invisible (opacity: 0) off-canvas / pre-rotated Morph entry & exit
 * staging ghosts across consecutive slides so Morph transitions physically fly panels in,
 * counter-rotate concentric wheels into frame, and glide outgoing layers away cleanly
 * without polluting Editor/Thumbnail/PDF visuals or fighting CSS entrance animations.
 */
function applyCrossSlideMorphContinuity(slides: SlidePage[], elementIdPrefix: string): SlidePage[] {
  if (slides.length < 2) return slides;

  const cloned: SlidePage[] = slides.map((s) => ({
    ...s,
    elements: s.elements.map((e) => ({ ...e })),
  }));

  for (let i = 0; i < cloned.length - 1; i++) {
    const prev = cloned[i];
    const next = cloned[i + 1];
    if (next.transition?.type !== 'morph') continue;

    const prevMorphIds = new Set(prev.elements.map((e) => e.morphId).filter(Boolean));
    const nextMorphIds = new Set(next.elements.map((e) => e.morphId).filter(Boolean));

    // 1. Stage incoming focal morph elements from `next` as invisible off-canvas / pre-rotated entry ghosts on `prev`
    const entryGhosts: SlideElement[] = [];
    next.elements.forEach((el, idx) => {
      if (!el.morphId || prevMorphIds.has(el.morphId)) return;
      if (el.opacity === 0) return;

      const isWheelRing = el.morphId.startsWith('wheel-');
      const isSliderPanel = el.morphId.startsWith('slider-panel-');
      const isSliderThumb = el.morphId.startsWith('slider-thumb-');
      const isRevealBand = el.morphId.startsWith('reveal-band-');

      if (!isWheelRing && !isSliderPanel && !isSliderThumb && !isRevealBand) return;

      if (isWheelRing) {
        const isCounterClock = el.morphId.includes('outer') || el.morphId.includes('arc');
        entryGhosts.push({
          ...el,
          id: `${elementIdPrefix}-ghost-in-${i}-${idx}`,
          x: el.x + 28,
          y: el.y,
          rotation: (el.rotation || 0) + (isCounterClock ? 95 : -110),
          opacity: 0,
          zIndex: 0,
          animation: undefined,
          animations: undefined,
        });
      } else if (isSliderPanel) {
        entryGhosts.push({
          ...el,
          id: `${elementIdPrefix}-ghost-in-${i}-${idx}`,
          x: 108 + idx * 6,
          y: el.y + 8,
          opacity: 0,
          zIndex: 0,
          animation: undefined,
          animations: undefined,
        });
      } else if (isSliderThumb) {
        entryGhosts.push({
          ...el,
          id: `${elementIdPrefix}-ghost-in-${i}-${idx}`,
          x: -18,
          y: el.y,
          opacity: 0,
          zIndex: 0,
          animation: undefined,
          animations: undefined,
        });
      } else if (isRevealBand) {
        entryGhosts.push({
          ...el,
          id: `${elementIdPrefix}-ghost-in-${i}-${idx}`,
          x: el.morphId.includes('left') ? -38 : 112,
          opacity: 0,
          zIndex: 0,
          animation: undefined,
          animations: undefined,
        });
      }
    });

    // 2. Stage outgoing focal morph elements from `prev` as invisible off-canvas exit ghosts on `next`
    const exitGhosts: SlideElement[] = [];
    prev.elements.forEach((el, idx) => {
      if (!el.morphId || nextMorphIds.has(el.morphId)) return;
      if (el.opacity === 0) return;

      const isSliderPanel = el.morphId.startsWith('slider-panel-');
      const isSliderThumb = el.morphId.startsWith('slider-thumb-');
      const isWheelRing = el.morphId.startsWith('wheel-');
      if (!isSliderPanel && !isSliderThumb && !isWheelRing) return;

      if (isSliderPanel) {
        exitGhosts.push({
          ...el,
          id: `${elementIdPrefix}-ghost-out-${i + 1}-${idx}`,
          x: -36 - idx * 4,
          y: el.y - 6,
          opacity: 0,
          zIndex: 0,
          animation: undefined,
          animations: undefined,
        });
      } else if (isSliderThumb) {
        exitGhosts.push({
          ...el,
          id: `${elementIdPrefix}-ghost-out-${i + 1}-${idx}`,
          x: -20,
          y: el.y - 10,
          opacity: 0,
          zIndex: 0,
          animation: undefined,
          animations: undefined,
        });
      } else if (isWheelRing) {
        const isCounterClock = el.morphId.includes('outer') || el.morphId.includes('arc');
        exitGhosts.push({
          ...el,
          id: `${elementIdPrefix}-ghost-out-${i + 1}-${idx}`,
          x: el.x + 26,
          rotation: (el.rotation || 0) + (isCounterClock ? -85 : 95),
          opacity: 0,
          zIndex: 0,
          animation: undefined,
          animations: undefined,
        });
      }
    });

    if (entryGhosts.length > 0) {
      prev.elements = [...entryGhosts, ...prev.elements];
    }
    if (exitGhosts.length > 0) {
      next.elements = [...exitGhosts, ...next.elements];
    }

    // 3. Zero-conflict rule: on Morph slides, elements already matched from prev slide
    // must NOT simultaneously fire conflicting CSS entrance animations (WAAPI Morph handles their motion!).
    const updatedPrevIds = new Set(prev.elements.map((e) => e.morphId).filter(Boolean));
    next.elements = next.elements.map((el) => {
      if (el.morphId && updatedPrevIds.has(el.morphId) && el.animation?.category === 'entrance') {
        return { ...el, animation: undefined, animations: undefined };
      }
      return el;
    });
  }

  return cloned;
}

/**
 * Expands multi-state interactive scenes (`expandStates: true` on `vertical_image_slider`
 * or `rotating_wheel_scene`) into consecutive linked Morph state slides, automatically
 * wiring `jumpToSlideNumber` across all circular thumbnails, vertical panels, and wheel nodes!
 */
function expandMotionDeckScenes(rawSlides: MotionSceneSlideInput[]): MotionSceneSlideInput[] {
  const out: MotionSceneSlideInput[] = [];

  for (const scene of rawSlides) {
    const allPanels = scene.panels || [];

    // 1. Horizontal Timeline Pan (chunks 4–9 milestones into 3-per-slide Push Left continuous track frames!)
    if (scene.sceneType === 'horizontal_timeline_pan' && scene.expandStates === true && allPanels.length > 3) {
      for (let offset = 0; offset < allPanels.length; offset += 3) {
        if (out.length >= 20) break;
        out.push({
          ...scene,
          timelineOffset: offset,
          panels: allPanels.slice(offset, offset + 3),
          transition: offset === 0 ? scene.transition : 'push',
          transitionDirection: offset === 0 ? scene.transitionDirection : 'left',
          sectionName: offset === 0 ? scene.sectionName : undefined,
        });
      }
      continue;
    }

    // 2. Vertical Scroll Canvas (scrolls down one continuous scenic photo via Push Up with peeking bottom headlines!)
    if (scene.sceneType === 'vertical_scroll_canvas' && scene.expandStates === true && allPanels.length >= 2) {
      const steps = allPanels.slice(0, 4);
      steps.forEach((st, idx) => {
        if (out.length >= 20) return;
        const nextStep = steps[idx + 1];
        const yOff = steps.length <= 1 ? 50 : Math.round(15 + (idx / (steps.length - 1)) * 70);
        out.push({
          ...scene,
          title: st.label || scene.title,
          subtitle: st.sublabel || (idx === 0 ? scene.subtitle : undefined),
          body: st.body,
          bgImage: st.imageUrl || scene.bgImage,
          heroImage: st.imageUrl || scene.heroImage,
          imageOffsetY: yOff,
          peekNextHeading: nextStep ? nextStep.label : undefined,
          transition: idx === 0 ? scene.transition : 'push',
          transitionDirection: idx === 0 ? scene.transitionDirection : 'top',
          sectionName: idx === 0 ? scene.sectionName : undefined,
        });
      });
      continue;
    }

    // 3. Split Object Pan (auto-expands Pro's Yellow -> Cons Dark across seamless Push Left seam!)
    if (scene.sceneType === 'split_object_pan' && scene.expandStates === true && allPanels.length >= 2) {
      const mid = Math.ceil(allPanels.length / 2);
      const leftPts = allPanels.slice(0, mid);
      const rightPts = allPanels.slice(mid);
      out.push({
        ...scene,
        splitSide: 'left_pros',
        title: scene.eyebrow?.trim() || "PRO'S",
        panels: leftPts,
      });
      if (out.length < 20) {
        out.push({
          ...scene,
          splitSide: 'right_cons',
          title: scene.ctaText?.trim() || 'CONS',
          panels: rightPts,
          transition: 'push',
          transitionDirection: 'left',
          sectionName: undefined,
        });
      }
      continue;
    }

    // 4. Winding Roadmap Path (Down -> Right -> Down -> Finish with matching multi-directional Push transitions!)
    if (scene.sceneType === 'winding_roadmap_path' && scene.expandStates === true && allPanels.length >= 2) {
      const steps = allPanels.slice(0, 4);
      out.push({
        ...scene,
        pathTurnMode: 'opener_down',
        title: scene.title || 'ROADMAP',
      });
      steps.forEach((st, idx) => {
        if (out.length >= 20) return;
        const isLast = idx === steps.length - 1;
        const turnMode = isLast
          ? 'top_to_finish'
          : idx % 2 === 0
          ? 'top_to_right'
          : 'left_to_down';
        const pushDir: 'top' | 'left' = turnMode === 'left_to_down' ? 'left' : 'top';
        out.push({
          ...scene,
          pathTurnMode: turnMode,
          eyebrow: st.eyebrow || `STEP ${idx + 1}`,
          title: st.label,
          subtitle: st.sublabel || st.body,
          transition: 'push',
          transitionDirection: pushDir,
          sectionName: undefined,
        });
      });
      continue;
    }

    // 5. Vertical Image Slider & Rotating Wheel multi-state Morph expansion
    const panels = allPanels.slice(0, 4);
    const canExpand =
      scene.expandStates === true &&
      panels.length >= 2 &&
      (scene.sceneType === 'vertical_image_slider' || scene.sceneType === 'rotating_wheel_scene');

    if (!canExpand) {
      out.push(scene);
      continue;
    }

    const baseSlideNumber = out.length + 1;
    const wiredPanels: MotionScenePanelItem[] = panels.map((p, idx) => ({
      ...p,
      active: false,
      jumpToSlideNumber: p.jumpToSlideNumber ?? baseSlideNumber + idx,
    }));

    panels.forEach((p, stateIdx) => {
      if (out.length >= 20) return;
      if (scene.sceneType === 'vertical_image_slider') {
        out.push({
          ...scene,
          activePanelIndex: stateIdx,
          bgImage: p.imageUrl || scene.bgImage,
          subtitle: p.body?.trim() || scene.subtitle,
          transition: stateIdx === 0 ? scene.transition : 'morph',
          sectionName: stateIdx === 0 ? scene.sectionName : undefined,
          panels: wiredPanels.map((wp, idx) => ({ ...wp, active: idx === stateIdx })),
        });
      } else {
        out.push({
          ...scene,
          activeNodeIndex: stateIdx,
          wheelAngleOffset: (scene.wheelAngleOffset ?? 0) + stateIdx * 90,
          heroImage: p.imageUrl || scene.heroImage,
          bgImage: p.imageUrl || scene.bgImage,
          transition: stateIdx === 0 ? scene.transition : 'morph',
          sectionName: stateIdx === 0 ? scene.sectionName : undefined,
          panels: wiredPanels.map((wp, idx) => ({ ...wp, active: idx === stateIdx })),
        });
      }
    });
  }

  return out.slice(0, 20);
}

/**
 * Compiles a complete multi-slide Professional Motion-Design Deck with cross-slide
 * Morph continuity, counter-rotating rings, vertical image sliders, and coordinated animations.
 */
export function compileMotionDeck(input: MotionDeckInput): SlidePage[] {
  const theme = getThemeDefinition(input.theme);
  const sPrefix = input.slideIdPrefix?.trim() || `sp-mot-${Date.now()}`;
  const ePrefix = input.elementIdPrefix?.trim() || `el-mot-${Date.now()}`;
  const slideInputs = expandMotionDeckScenes(input.slides || []);
  if (slideInputs.length === 0) return [];

  const compiled = slideInputs.map((sc, idx) =>
    compileMotionSceneSlide(sc, theme, idx, sPrefix, ePrefix)
  );

  if (input.enableMorphContinuity === false) {
    return compiled;
  }

  return applyCrossSlideMorphContinuity(compiled, ePrefix);
}

