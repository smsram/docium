'use client';

import React, { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { PresentationItem, SlideAnimationConfig, SlideElement, SlidePage } from '@/lib/types';
import {
  formatSlideNumberLabel,
  getAnimationCssProps,
  getThemeDefinition,
  shouldShowSlideNumber,
} from '@/lib/slides/slideCatalog';
import {
  formatSlideListContent,
  getClipShapeStyle,
  getElementBoxStyle,
  SlideCardVisual,
  SlideChartVisual,
  SlideEquationVisual,
  SlideMediaVisual,
  SlideShapeSvg,
} from './SlideElementView';
import { SlideThumbnailPreview } from './SlideCanvasStage';
import { slidesShareBackground } from '@/lib/slides/slideTransitionAnalyzer';
import { ChevronLeft, ChevronRight, X, Clock, Highlighter, Monitor, Square } from 'lucide-react';

interface PresenterOverlayProps {
  doc: PresentationItem;
  mode: 'fullscreen' | 'presenter';
  initialSlideIndex: number;
  onClose: () => void;
}

interface OrderedAnimStep {
  elementId: string;
  anim: SlideAnimationConfig;
}

function getOrderedAnimations(slide?: SlidePage): OrderedAnimStep[] {
  if (!slide) return [];
  const steps: OrderedAnimStep[] = [];
  for (const el of slide.elements) {
    if (el.hidden) continue;
    const list = el.animations?.length ? el.animations : el.animation ? [el.animation] : [];
    for (const anim of list) {
      steps.push({ elementId: el.id, anim });
    }
  }
  return steps.sort((a, b) => (a.anim.order || 0) - (b.anim.order || 0));
}

function countVirtualSceneStates(baseSlide?: SlidePage): { kind: 'slider' | 'wheel' | 'none'; count: number } {
  if (!baseSlide) return { kind: 'none', count: 1 };
  const sliderPanels = baseSlide.elements.filter(
    (e) => !e.hidden && e.opacity !== 0 && /^slider-panel-\d+$/.test(e.morphId || '')
  );
  if (sliderPanels.length >= 2 && !sliderPanels.some((p) => typeof p.slideJumpIndex === 'number')) {
    return { kind: 'slider', count: sliderPanels.length };
  }
  const hasVisibleWheel = baseSlide.elements.some(
    (e) => !e.hidden && e.opacity !== 0 && e.morphId === 'wheel-outer-ring'
  );
  const wheelNodes = baseSlide.elements.filter(
    (e) => !e.hidden && e.opacity !== 0 && /^wheel-node-\d+$/.test(e.morphId || '')
  );
  if (hasVisibleWheel && wheelNodes.length >= 2 && !wheelNodes.some((n) => typeof n.slideJumpIndex === 'number')) {
    return { kind: 'wheel', count: wheelNodes.length };
  }
  return { kind: 'none', count: 1 };
}

function buildVirtualSceneSlide(baseSlide: SlidePage, stateIdx: number, docTheme?: string): SlidePage {
  if (stateIdx <= 0) return baseSlide;
  const info = countVirtualSceneStates(baseSlide);
  if (info.kind === 'none' || stateIdx >= info.count) return baseSlide;
  const theme = getThemeDefinition(baseSlide.theme || docTheme);

  if (info.kind === 'slider') {
    const panelEls = baseSlide.elements
      .filter((e) => !e.hidden && e.opacity !== 0 && /^slider-panel-\d+$/.test(e.morphId || ''))
      .sort((a, b) => Number(a.morphId!.split('-').pop()) - Number(b.morphId!.split('-').pop()));
    const nPanels = panelEls.length;
    const activePanelEl = panelEls[stateIdx] || panelEls[0];
    const activeCard = activePanelEl?.cardData || {};
    const nextBg = activeCard.imageUrl || baseSlide.bgImage;

    const areaX = 46.5;
    const areaW = 48.5;
    const pGap = 1.6;
    const activeW = nPanels <= 2 ? 29 : nPanels === 3 ? 23.5 : 20.5;
    const passiveW = (areaW - activeW - pGap * (nPanels - 1)) / Math.max(1, nPanels - 1);

    const panelGeom = new Map<string, { x: number; y: number; w: number; h: number; isAct: boolean; idx: number }>();
    let cursorX = areaX;
    panelEls.forEach((pe, idx) => {
      const isAct = idx === stateIdx;
      const pw = Math.round((isAct ? activeW : passiveW) * 10) / 10;
      const py = isAct ? 10 : 14 + (idx % 2) * 2.5;
      const ph = isAct ? 80 : 72 - (idx % 2) * 3;
      panelGeom.set(pe.id, { x: Math.round(cursorX * 10) / 10, y: py, w: pw, h: ph, isAct, idx });
      cursorX += pw + pGap;
    });

    const cleanEye = (activeCard.eyebrow || `0${stateIdx + 1}`).replace(/\s*[·•|]\s*/g, ' & ').trim();
    const pillLabel = `${cleanEye} — ${activeCard.title || `Destination ${stateIdx + 1}`}`;

    return {
      ...baseSlide,
      bgImage: nextBg,
      transition: { type: 'morph', durationMs: baseSlide.transition?.durationMs || 850, advanceOnClick: true },
      elements: baseSlide.elements.map((el) => {
        const stripped = el.animation?.category === 'entrance' ? { ...el, animation: undefined, animations: undefined } : { ...el };
        if (panelGeom.has(el.id)) {
          const g = panelGeom.get(el.id)!;
          const accent = el.cardData?.accentColor || theme.chartPalette[g.idx % theme.chartPalette.length];
          return {
            ...stripped,
            x: g.x,
            y: g.y,
            width: g.w,
            height: g.h,
            borderColor: g.isAct ? accent : 'rgba(255,255,255,0.22)',
            borderWidth: g.isAct ? 2 : 1,
            opacity: g.isAct ? 1 : 0.9,
            shadow: g.isAct ? 'lg' : 'md',
            padding: g.isAct ? 18 : 14,
            zIndex: g.isAct ? 8 : 6,
            cardData: el.cardData
              ? { ...el.cardData, badge: g.isAct ? el.cardData.badge || 'FEATURED' : undefined }
              : undefined,
          };
        }
        const thumbMatch = el.morphId?.match(/^slider-thumb-(\d+)$/);
        if (thumbMatch && el.opacity !== 0) {
          const tIdx = Number(thumbMatch[1]);
          const isAct = tIdx === stateIdx;
          return {
            ...stripped,
            x: isAct ? 3.8 : 4.2,
            width: isAct ? 6.2 : 5.4,
            height: isAct ? 11 : 9.6,
            borderColor: isAct ? theme.accentColor : 'rgba(255,255,255,0.35)',
            borderWidth: isAct ? 3 : 1.5,
            opacity: isAct ? 1 : 0.72,
            shadow: isAct ? 'glow' : 'sm',
            zIndex: isAct ? 9 : 7,
          };
        }
        if (el.morphId === 'scene-meta' && el.cardData?.variant === 'pill') {
          return {
            ...stripped,
            content: pillLabel,
            cardData: { ...el.cardData, title: pillLabel },
          };
        }
        return stripped;
      }),
    };
  }

  // Rotating wheel virtual state continuation
  const nodeEls = baseSlide.elements
    .filter((e) => !e.hidden && e.opacity !== 0 && /^wheel-node-\d+$/.test(e.morphId || ''))
    .sort((a, b) => Number(a.morphId!.split('-').pop()) - Number(b.morphId!.split('-').pop()));
  const activeNodeEl = nodeEls[stateIdx] || nodeEls[0];
  const activeNodeCard = activeNodeEl?.cardData || {};
  const nextPhoto = activeNodeCard.imageUrl;

  return {
    ...baseSlide,
    bgImage: nextPhoto || baseSlide.bgImage,
    transition: { type: 'morph', durationMs: baseSlide.transition?.durationMs || 900, advanceOnClick: true },
    elements: baseSlide.elements.map((el) => {
      const stripped = el.animation?.category === 'entrance' ? { ...el, animation: undefined, animations: undefined } : { ...el };
      if (el.opacity === 0) return stripped;
      if (el.morphId === 'wheel-outer-ring') {
        return { ...stripped, rotation: (el.rotation || 0) - stateIdx * 90 };
      }
      if (el.morphId === 'wheel-arc-highlight') {
        return { ...stripped, rotation: (el.rotation || 0) - stateIdx * 90 };
      }
      if (el.morphId === 'wheel-mid-ring') {
        return { ...stripped, rotation: (el.rotation || 0) + stateIdx * 120 };
      }
      if (el.morphId === 'wheel-hub-photo' && nextPhoto && el.type === 'image') {
        return { ...stripped, content: nextPhoto };
      }
      const nodeMatch = el.morphId?.match(/^wheel-node-(\d+)$/);
      if (nodeMatch) {
        const nIdx = Number(nodeMatch[1]);
        const isAct = nIdx === stateIdx;
        const accent = el.cardData?.accentColor || theme.chartPalette[nIdx % theme.chartPalette.length];
        return {
          ...stripped,
          width: isAct ? 22 : 20.5,
          height: isAct ? 14.8 : 13.8,
          borderColor: isAct ? accent : `${accent}66`,
          borderWidth: isAct ? 2 : 1.2,
          opacity: isAct ? 1 : 0.86,
          shadow: isAct ? 'glow' : 'md',
          zIndex: isAct ? 9 : 8,
        };
      }
      if (el.morphId === 'scene-meta' && el.cardData) {
        return {
          ...stripped,
          content: `${activeNodeCard.title || ''}\n${activeNodeCard.body || ''}`,
          borderColor: `${activeNodeCard.accentColor || theme.accentColor}77`,
          cardData: {
            ...el.cardData,
            eyebrow: activeNodeCard.eyebrow || `0${stateIdx + 1}`,
            title: activeNodeCard.title,
            body: activeNodeCard.body,
            accentColor: activeNodeCard.accentColor || theme.accentColor,
          },
        };
      }
      return stripped;
    }),
  };
}

function invertPushDirection(
  dir?: 'left' | 'right' | 'top' | 'bottom'
): 'left' | 'right' | 'top' | 'bottom' {
  switch (dir) {
    case 'right':
      return 'left';
    case 'top':
      return 'bottom';
    case 'bottom':
      return 'top';
    case 'left':
    default:
      return 'right';
  }
}

export function RenderSlideStage({
  slide,
  prevSlide,
  navDirection = 'forward',
  morphTick,
  doc,
  revealedAnimCount,
  laserPos,
  onLaserMove,
  onClickStage,
  onJumpToSlide,
  onSelectVirtualState,
}: {
  slide: SlidePage;
  prevSlide?: SlidePage | null;
  navDirection?: 'forward' | 'backward';
  morphTick?: number;
  doc: PresentationItem;
  revealedAnimCount: number;
  laserPos?: { x: number; y: number } | null;
  onLaserMove?: (pos: { x: number; y: number } | null) => void;
  onClickStage?: () => void;
  onJumpToSlide?: (idx: number) => void;
  onSelectVirtualState?: (stateIdx: number) => void;
}) {
  const stageNodeRef = useRef<HTMLDivElement>(null);
  const theme = getThemeDefinition(slide.theme || doc.theme);
  const bg = slide.bgGradient || slide.bgColor || theme.bgGradient || theme.bgColor;
  const orderedSteps = useMemo(() => getOrderedAnimations(slide), [slide]);

  // When navigating backward, use the outgoing slide's transition with reversed direction
  const activeTransition = useMemo(() => {
    if (navDirection === 'backward' && prevSlide && prevSlide.id !== slide.id) {
      const outTrans = prevSlide.transition;
      if (outTrans && outTrans.type && outTrans.type !== 'none') {
        return {
          ...outTrans,
          direction: invertPushDirection(outTrans.direction || 'left'),
        };
      }
    }
    return slide.transition;
  }, [navDirection, prevSlide, slide.id, slide.transition]);

  const transType = activeTransition?.type || 'fade';
  const transDur = activeTransition?.durationMs ?? 700;

  const isDualPush = Boolean(prevSlide && prevSlide.id !== slide.id && transType === 'push');
  const pushDir = activeTransition?.direction || 'left';
  // Same background on both slides (or explicit override) => keep the backdrop perfectly stable
  // and slide ONLY the content layers instead of dragging the whole slide (background included).
  const isContentPush = Boolean(
    isDualPush && (activeTransition?.contentOnly ?? slidesShareBackground(prevSlide, slide))
  );

  // Canonical stage scaling: keep stage wrapper mounted cleanly across transitions
  // and pass explicit stageScale to SlideThumbnailPreview to prevent frame-0 top-left flash.
  const canonicalW = doc.aspectRatio === '4:3' ? 800 : 960;
  const canonicalH = doc.aspectRatio === '4:3' ? 600 : doc.aspectRatio === '16:10' ? 600 : 540;
  const canonicalWrapRef = useRef<HTMLDivElement>(null);
  const [stageScale, setStageScale] = useState(canonicalW / 960);
  useLayoutEffect(() => {
    const el = canonicalWrapRef.current;
    if (!el) return;
    const update = () => {
      const w = el.clientWidth;
      if (w > 10) setStageScale(w / canonicalW);
    };
    update();
    if (typeof ResizeObserver !== 'undefined') {
      const ro = new ResizeObserver(update);
      ro.observe(el);
      return () => ro.disconnect();
    }
  }, [canonicalW]);

  // Detect true cross-slide or in-slide virtual object Morph when prevSlide shares morphId keys
  const morphPairs = useMemo(() => {
    const map = new Map<string, SlideElement>();
    if (!prevSlide || isDualPush) return map;
    const isMorphLike = transType === 'morph' || Boolean(slide.motionStyle);
    if (!isMorphLike) return map;
    for (const pel of prevSlide.elements) {
      if (pel.morphId && !pel.hidden) {
        map.set(pel.morphId, pel);
      }
    }
    return map;
  }, [prevSlide, slide, transType, isDualPush]);

  const hasLiveObjectMorph = !isDualPush && morphPairs.size > 0;
  const transitionKey = `${slide.id}-t-${morphTick || 0}`;
  const [settledTransKey, setSettledTransKey] = useState<string | null>(null);
  const [settledAnimKeys, setSettledAnimKeys] = useState<Record<string, true>>({});

  const isTransSettled = settledTransKey === transitionKey;

  useEffect(() => {
    setSettledAnimKeys({});
  }, [transitionKey]);

  const rawTransClass =
    isDualPush || hasLiveObjectMorph
      ? ''
      : transType && transType !== 'none'
      ? `ppt-trans-${transType}`
      : '';
  const transClass = isTransSettled ? '' : rawTransClass;

  useEffect(() => {
    if (!rawTransClass && !isDualPush) {
      setSettledTransKey(transitionKey);
      return;
    }
    const timer = setTimeout(() => {
      setSettledTransKey(transitionKey);
    }, Math.max(460, transDur) + 80);
    return () => clearTimeout(timer);
  }, [rawTransClass, isDualPush, transDur, transitionKey]);

  // Run true 4-way dual-slide WAAPI Push (outgoing prevSlide + incoming curSlide move together as one connected canvas)
  useLayoutEffect(() => {
    if (!isDualPush || !stageNodeRef.current) return;
    const stageEl = stageNodeRef.current;
    const prevLayer = stageEl.querySelector<HTMLElement>('[data-push-prev="true"]');
    const currLayer = stageEl.querySelector<HTMLElement>('[data-push-curr="true"]');
    if (!prevLayer || !currLayer) return;

    const dur = Math.max(420, transDur);
    const easing = 'cubic-bezier(0.22, 1, 0.36, 1)';
    let prevTo = 'translate3d(-100%, 0, 0)';
    let currFrom = 'translate3d(100%, 0, 0)';
    if (pushDir === 'right') {
      prevTo = 'translate3d(100%, 0, 0)';
      currFrom = 'translate3d(-100%, 0, 0)';
    } else if (pushDir === 'top') {
      prevTo = 'translate3d(0, -100%, 0)';
      currFrom = 'translate3d(0, 100%, 0)';
    } else if (pushDir === 'bottom') {
      prevTo = 'translate3d(0, 100%, 0)';
      currFrom = 'translate3d(0, -100%, 0)';
    }

    const a1 = prevLayer.animate(
      [{ transform: 'translate3d(0, 0, 0)' }, { transform: prevTo }],
      { duration: dur, easing, fill: 'forwards' }
    );
    const a2 = currLayer.animate(
      [{ transform: currFrom }, { transform: 'translate3d(0, 0, 0)' }],
      { duration: dur, easing, fill: 'backwards' }
    );
    a2.onfinish = () => setSettledTransKey(transitionKey);
    return () => {
      a1.cancel();
      a2.cancel();
    };
  }, [isDualPush, pushDir, transDur, morphTick, slide.id, transitionKey]);

  // Run GPU-accelerated WAAPI FLIP Morph interpolation on matched morphId elements
  useLayoutEffect(() => {
    if (!hasLiveObjectMorph || !stageNodeRef.current) return;
    const stageEl = stageNodeRef.current;
    const stageRect = stageEl.getBoundingClientRect();
    if (!stageRect.width || !stageRect.height) return;
    const activeScale = stageRect.width / canonicalW || 1;

    const anims: Animation[] = [];
    const nodes = stageEl.querySelectorAll<HTMLElement>('[data-morph-id]');
    nodes.forEach((node) => {
      const mId = node.dataset.morphId;
      if (!mId) return;
      const fromEl = morphPairs.get(mId);
      const toEl = slide.elements.find((e) => e.morphId === mId);
      if (!fromEl || !toEl) return;

      // Exact center-pivot FLIP in canonical stage pixel coordinates
      const fromCx = ((fromEl.x + fromEl.width / 2) / 100) * canonicalW;
      const fromCy = ((fromEl.y + fromEl.height / 2) / 100) * canonicalH;
      const toCx = ((toEl.x + toEl.width / 2) / 100) * canonicalW;
      const toCy = ((toEl.y + toEl.height / 2) / 100) * canonicalH;
      const dxPx = (fromCx - toCx) * (activeScale > 0 ? 1 : 1);
      const dyPx = fromCy - toCy;
      const sx = toEl.width > 0 ? Math.max(0.05, fromEl.width / toEl.width) : 1;
      const sy = toEl.height > 0 ? Math.max(0.05, fromEl.height / toEl.height) : 1;
      const fromRot = fromEl.rotation || 0;
      const toRot = toEl.rotation || 0;
      const fromRx = fromEl.rotateX || 0;
      const toRx = toEl.rotateX || 0;
      const fromRy = fromEl.rotateY || 0;
      const toRy = toEl.rotateY || 0;
      const has3d = fromRx !== 0 || toRx !== 0 || fromRy !== 0 || toRy !== 0;
      const persp = has3d ? `perspective(${toEl.perspective || fromEl.perspective || 900}px) ` : '';
      const rot3dFrom = has3d ? ` rotateX(${fromRx}deg) rotateY(${fromRy}deg)` : '';
      const rot3dTo = has3d ? ` rotateX(${toRx}deg) rotateY(${toRy}deg)` : '';
      const fromOp = fromEl.opacity ?? 1;
      const toOp = toEl.opacity ?? 1;

      const anim = node.animate(
        [
          {
            transform: `${persp}translate3d(${dxPx}px, ${dyPx}px, 0) scale(${sx}, ${sy}) rotate(${fromRot}deg)${rot3dFrom}`,
            transformOrigin: 'center center',
            opacity: fromOp,
          },
          {
            transform: `${persp}translate3d(0px, 0px, 0) scale(1, 1) rotate(${toRot}deg)${rot3dTo}`,
            transformOrigin: 'center center',
            opacity: toOp,
          },
        ],
        {
          duration: Math.max(460, transDur),
          easing: 'cubic-bezier(0.22, 1, 0.36, 1)',
          fill: 'backwards',
        }
      );
      anims.push(anim);

      // True Photo Crop & Zoom interpolation on morphed image elements
      const imgNode = node.querySelector<HTMLImageElement>('img[data-morph-img="true"]');
      if (imgNode && (fromEl.type === 'image' || toEl.type === 'image')) {
        const fromZoom = fromEl.imageZoom ?? 1;
        const toZoom = toEl.imageZoom ?? 1;
        const fromPos = `${fromEl.imageOffsetX ?? 50}% ${fromEl.imageOffsetY ?? 50}%`;
        const toPos = `${toEl.imageOffsetX ?? 50}% ${toEl.imageOffsetY ?? 50}%`;
        if (fromZoom !== toZoom || fromPos !== toPos) {
          anims.push(
            imgNode.animate(
              [
                { transform: `scale(${fromZoom})`, objectPosition: fromPos },
                { transform: `scale(${toZoom})`, objectPosition: toPos },
              ],
              {
                duration: Math.max(460, transDur),
                easing: 'cubic-bezier(0.22, 1, 0.36, 1)',
                fill: 'backwards',
              }
            )
          );
        }
      }
    });

    // Parallel Scenic Background Crossfade + Ken Burns Zoom synchronized with object Morph!
    const prevBgNode = stageEl.querySelector<HTMLImageElement>('img[data-bg-prev="true"]');
    const currBgNode = stageEl.querySelector<HTMLImageElement>('img[data-bg-curr="true"]');
    if (prevBgNode && currBgNode) {
      const morphDur = Math.max(520, transDur);
      anims.push(
        prevBgNode.animate(
          [
            { opacity: prevSlide?.bgImageOpacity ?? 1, transform: 'scale(1)' },
            { opacity: 0, transform: 'scale(1.04)' },
          ],
          { duration: morphDur, easing: 'cubic-bezier(0.22, 1, 0.36, 1)', fill: 'forwards' }
        )
      );
      anims.push(
        currBgNode.animate(
          [
            { opacity: 0, transform: 'scale(1.05)' },
            { opacity: slide.bgImageOpacity ?? 1, transform: 'scale(1)' },
          ],
          { duration: morphDur, easing: 'cubic-bezier(0.22, 1, 0.36, 1)', fill: 'backwards' }
        )
      );
    }

    // Smoothly fade in unmatched visible elements during object Morph (skipping opacity-0 ghosts)
    const enterNodes = stageEl.querySelectorAll<HTMLElement>('[data-morph-enter="true"]');
    enterNodes.forEach((node, idx) => {
      if (node.dataset.morphGhost === 'true') return;
      const anim = node.animate(
        [
          { opacity: 0, transform: 'translate3d(0, 14px, 0) scale(0.98)' },
          { opacity: 1, transform: 'translate3d(0, 0, 0) scale(1)' },
        ],
        {
          duration: Math.max(360, Math.round(transDur * 0.72)),
          delay: Math.min(260, 80 + idx * 55),
          easing: 'cubic-bezier(0.22, 1, 0.36, 1)',
          fill: 'backwards',
        }
      );
      anims.push(anim);
    });

    return () => {
      anims.forEach((a) => a.cancel());
    };
  }, [hasLiveObjectMorph, morphPairs, slide.elements, transDur, morphTick]);

  const aspectClass =
    doc.aspectRatio === '4:3' ? 'aspect-[4/3]' : doc.aspectRatio === '16:10' ? 'aspect-[16/10]' : 'aspect-video';
  const actualIdx = Math.max(0, doc.slides.findIndex((s) => s.id === slide.id));
  const showSlideNum = shouldShowSlideNumber(doc, slide, actualIdx);
  const numPos = doc.slideNumberConfig?.position || 'bottom-right';
  const numPosClass =
    numPos === 'bottom-left'
      ? 'bottom-2.5 left-4'
      : numPos === 'bottom-center'
      ? 'bottom-2.5 left-1/2 -translate-x-1/2'
      : numPos === 'top-left'
      ? 'top-2.5 left-4'
      : numPos === 'top-right'
      ? 'top-2.5 right-4'
      : 'bottom-2.5 right-4';

  const prevIdx = prevSlide ? Math.max(0, doc.slides.findIndex((s) => s.id === prevSlide.id)) : 0;

  return (
    <div
      ref={stageNodeRef}
      onClick={onClickStage}
      onMouseMove={(e) => {
        if (!onLaserMove) return;
        const rect = e.currentTarget.getBoundingClientRect();
        onLaserMove({
          x: ((e.clientX - rect.left) / rect.width) * 100,
          y: ((e.clientY - rect.top) / rect.height) * 100,
        });
      }}
      onMouseLeave={() => onLaserMove?.(null)}
      style={{
        background: bg,
        ['--ppt-trans-dur' as any]: `${transDur}ms`,
      }}
      className={`relative w-full ${aspectClass} overflow-hidden`}
    >
      <div
        key={transitionKey}
        onAnimationEnd={(e) => {
          if (e.target === e.currentTarget && rawTransClass) {
            setSettledTransKey(transitionKey);
          }
        }}
        style={{ background: bg, ['--ppt-trans-dur' as any]: `${transDur}ms` }}
        className={`relative w-full ${aspectClass} overflow-hidden ${transClass}`}
      >
      {isContentPush && slide.bgImage && (
        <div className="pointer-events-none absolute inset-0 z-0 overflow-hidden">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={slide.bgImage}
            alt=""
            style={{ objectFit: slide.bgImageFit || 'cover', opacity: slide.bgImageOpacity ?? 1 }}
            className="absolute inset-0 w-full h-full"
          />
          {slide.bgOverlayColor && (
            <div style={{ backgroundColor: slide.bgOverlayColor }} className="absolute inset-0" />
          )}
          {slide.bgOverlayGradient && (
            <div style={{ background: slide.bgOverlayGradient }} className="absolute inset-0" />
          )}
        </div>
      )}
      {isContentPush && !slide.bgImage && slide.bgOverlayGradient && (
        <div
          style={{ background: slide.bgOverlayGradient }}
          className="pointer-events-none absolute inset-0 z-0"
        />
      )}
      {isDualPush && !isTransSettled && prevSlide && (
        <div data-push-prev="true" className="pointer-events-none absolute inset-0 z-[1] overflow-hidden">
          <SlideThumbnailPreview
            doc={doc}
            slide={prevSlide}
            slideIndex={prevIdx}
            hideBackground={isContentPush}
            explicitScale={stageScale}
          />
        </div>
      )}
      <div
        data-push-curr={isDualPush ? 'true' : undefined}
        style={{ background: isContentPush ? 'transparent' : bg }}
        className="absolute inset-0 z-[2] overflow-hidden"
      >
        <div ref={canonicalWrapRef} className="absolute inset-0">
          <div
            style={{
              width: `${canonicalW}px`,
              height: `${canonicalH}px`,
              transform: `scale(${stageScale})`,
              transformOrigin: 'top left',
            }}
            className="relative overflow-hidden"
          >
      {!isContentPush && slide.bgImage && (
        <>
          {hasLiveObjectMorph && prevSlide?.bgImage && prevSlide.bgImage !== slide.bgImage && (
            /* eslint-disable-next-line @next/next/no-img-element */
            <img
              data-bg-prev="true"
              src={prevSlide.bgImage}
              alt=""
              style={{ objectFit: prevSlide.bgImageFit || 'cover', opacity: 0 }}
              className="pointer-events-none absolute inset-0 w-full h-full z-0"
            />
          )}
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            data-bg-curr="true"
            src={slide.bgImage}
            alt="Slide background"
            style={{ objectFit: slide.bgImageFit || 'cover', opacity: slide.bgImageOpacity ?? 1 }}
            className="pointer-events-none absolute inset-0 w-full h-full z-0"
          />
          {slide.bgOverlayColor && (
            <div style={{ backgroundColor: slide.bgOverlayColor }} className="pointer-events-none absolute inset-0 z-0" />
          )}
          {slide.bgOverlayGradient && (
            <div style={{ background: slide.bgOverlayGradient }} className="pointer-events-none absolute inset-0 z-0" />
          )}
        </>
      )}
      {!isContentPush && !slide.bgImage && slide.bgOverlayGradient && (
        <div style={{ background: slide.bgOverlayGradient }} className="pointer-events-none absolute inset-0 z-0" />
      )}
      {slide.elements
        .filter((e) => !e.hidden)
        .map((el) => {
          const stepIndex = orderedSteps.findIndex((s) => s.elementId === el.id);
          const anim = stepIndex >= 0 ? orderedSteps[stepIndex].anim : el.animation;
          const isEntrance = anim?.category === 'entrance';
          const isTriggered = stepIndex === -1 || stepIndex < revealedAnimCount;

          // Unrevealed entrance elements stay hidden until their click step arrives
          if (isEntrance && !isTriggered) {
            return null;
          }

          const isMorphMatched = Boolean(hasLiveObjectMorph && el.morphId && morphPairs.has(el.morphId));
          const isMorphEnter = Boolean(hasLiveObjectMorph && !isMorphMatched);
          const isGhost = el.opacity === 0;

          // Zero-conflict guarantee: actively morphed elements use WAAPI Morph instead of conflicting CSS entrance keyframes.
          // Also drop settled entrance CSS classes on animationend so no stale `forwards` compositor layer shifts/blurs resting slides.
          const elAnimKey = `${el.id}-${stepIndex}`;
          const isEntranceAnim = anim?.category === 'entrance' || !anim?.category;
          const isAnimSettled = Boolean(isEntranceAnim && settledAnimKeys[elAnimKey]);
          const suppressEntranceCss = (isMorphMatched && anim?.category === 'entrance') || isAnimSettled;
          const animProps =
            anim && isTriggered && !suppressEntranceCss && !isGhost
              ? getAnimationCssProps(
                  anim.effect,
                  anim.direction || 'from_bottom',
                  anim.durationMs,
                  anim.delayMs,
                  anim.motionX,
                  anim.motionY
                )
              : null;

          const boxStyle = getElementBoxStyle(el, theme);
          const vAlignClass =
            el.verticalAlign === 'middle'
              ? 'justify-center'
              : el.verticalAlign === 'bottom'
              ? 'justify-end'
              : 'justify-start';

          const has3dRot = Boolean(el.rotateX || el.rotateY);
          const elTransformParts: string[] = [];
          if (has3dRot) elTransformParts.push(`perspective(${el.perspective || 900}px)`);
          if (el.rotation) elTransformParts.push(`rotate(${el.rotation}deg)`);
          if (el.rotateX) elTransformParts.push(`rotateX(${el.rotateX}deg)`);
          if (el.rotateY) elTransformParts.push(`rotateY(${el.rotateY}deg)`);

          const virtualMatch =
            !isGhost && typeof el.slideJumpIndex !== 'number' && onSelectVirtualState
              ? el.morphId?.match(/^(?:slider-thumb|slider-panel|wheel-node)-(\d+)$/)
              : null;
          const virtualTargetIdx = virtualMatch ? Number(virtualMatch[1]) : null;
          const isJumpClickable =
            !isGhost &&
            ((typeof el.slideJumpIndex === 'number' && Boolean(onJumpToSlide)) ||
              virtualTargetIdx !== null);

          return (
            <div
              key={`${el.id}-${isTriggered ? 'on' : 'off'}`}
              data-morph-id={isMorphMatched ? el.morphId : undefined}
              data-morph-enter={isMorphEnter ? 'true' : undefined}
              data-morph-ghost={isGhost ? 'true' : undefined}
              onClick={
                isJumpClickable
                  ? (e) => {
                      e.stopPropagation();
                      if (typeof el.slideJumpIndex === 'number' && onJumpToSlide) {
                        onJumpToSlide(el.slideJumpIndex);
                      } else if (virtualTargetIdx !== null && onSelectVirtualState) {
                        onSelectVirtualState(virtualTargetIdx);
                      }
                    }
                  : undefined
              }
              onAnimationEnd={(e) => {
                if (e.target === e.currentTarget && animProps && isEntranceAnim) {
                  setSettledAnimKeys((prev) =>
                    prev[elAnimKey] ? prev : { ...prev, [elAnimKey]: true }
                  );
                }
              }}
              style={{
                position: 'absolute',
                left: `${el.x}%`,
                top: `${el.y}%`,
                width: `${el.width}%`,
                height: `${el.height}%`,
                zIndex: el.zIndex ?? 1,
                opacity: el.opacity ?? 1,
                transform: hasLiveObjectMorph || !animProps ? (elTransformParts.length ? elTransformParts.join(' ') : undefined) : undefined,
                transformOrigin: 'center center',
                ...(animProps?.style || {}),
              }}
              className={`${animProps?.className || ''} ${isGhost ? 'pointer-events-none' : ''} ${
                isJumpClickable ? 'cursor-pointer transition-transform hover:scale-105' : ''
              }`}
            >
              <div
                style={{
                  transform:
                    !hasLiveObjectMorph && animProps && elTransformParts.length
                      ? elTransformParts.join(' ')
                      : undefined,
                  transformOrigin: 'center center',
                }}
                className="w-full h-full"
              >
              {el.type === 'shape' ? (
                <div className="relative w-full h-full flex items-center justify-center">
                  <SlideShapeSvg
                    kind={el.shapeKind}
                    fill={el.bgColor || theme.accentColor}
                    stroke={el.borderColor}
                    strokeWidth={el.borderWidth}
                  />
                  {el.content && (
                    <div
                      style={{
                        color: el.color || '#FFFFFF',
                        fontSize: `${el.fontSize || 16}px`,
                        fontFamily: boxStyle.fontFamily,
                        fontWeight: boxStyle.fontWeight,
                        textAlign: el.textAlign || 'center',
                      }}
                      className="absolute inset-2 flex items-center justify-center whitespace-pre-wrap leading-snug"
                    >
                      {el.content}
                    </div>
                  )}
                </div>
              ) : el.type === 'image' ? (
                <div
                  style={{
                    ...getClipShapeStyle(el.clipShape, el.borderRadius),
                    boxShadow: el.shadow === 'lg' ? '0 14px 32px rgba(0,0,0,0.22)' : undefined,
                  }}
                  className="w-full h-full overflow-hidden"
                >
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    data-morph-img="true"
                    src={el.content}
                    alt={el.imageAlt || 'Slide media'}
                    style={{
                      objectFit: el.imageFit || 'cover',
                      objectPosition: `${el.imageOffsetX ?? 50}% ${el.imageOffsetY ?? 50}%`,
                      transform: el.imageZoom && el.imageZoom !== 1 ? `scale(${el.imageZoom})` : undefined,
                    }}
                    className="w-full h-full"
                  />
                </div>
              ) : el.type === 'video' || el.type === 'audio' ? (
                <SlideMediaVisual el={el} theme={theme} mode="presenter" />
              ) : el.type === 'card' ? (
                <SlideCardVisual el={el} theme={theme} />
              ) : el.type === 'table' && el.tableData ? (
                <div
                  style={{
                    borderColor: el.tableData.borderColor || theme.tableBorder,
                    borderRadius: `${el.borderRadius ?? 10}px`,
                  }}
                  className="w-full h-full border overflow-hidden shadow-sm"
                >
                  <table
                    style={{
                      backgroundColor: el.tableData.rowBg || theme.tableRowBg,
                      color: el.tableData.textColor || theme.tableText,
                    }}
                    className="w-full h-full border-collapse text-xs"
                  >
                    <tbody>
                      {el.tableData.rows.map((row, rIdx) => (
                        <tr key={rIdx}>
                          {row.map((cell, cIdx) => {
                            const isHdr = el.tableData?.headerRow !== false && rIdx === 0;
                            return (
                              <td
                                key={cIdx}
                                style={{
                                  backgroundColor: isHdr
                                    ? el.tableData?.accentColor || theme.tableHeaderBg
                                    : rIdx % 2 === 1
                                    ? el.tableData?.altRowBg || theme.tableRowAltBg
                                    : el.tableData?.rowBg || theme.tableRowBg,
                                  color: isHdr
                                    ? el.tableData?.headerTextColor || theme.tableHeaderText
                                    : el.tableData?.textColor || theme.tableText,
                                  borderColor: el.tableData?.borderColor || theme.tableBorder,
                                }}
                                className={`border px-2.5 py-1.5 ${isHdr ? 'font-bold' : ''}`}
                              >
                                {cell}
                              </td>
                            );
                          })}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              ) : el.type === 'chart' && el.chartData ? (
                <div
                  style={{
                    background: el.chartData.bgColor || el.bgColor || theme.chartBg,
                    borderColor: el.borderColor || theme.surfaceBorder,
                    borderRadius: `${el.borderRadius ?? 12}px`,
                  }}
                  className="w-full h-full border shadow-sm overflow-hidden"
                >
                  <SlideChartVisual chart={el.chartData} theme={theme} />
                </div>
              ) : el.type === 'equation' ? (
                <div style={boxStyle} className="w-full h-full flex items-center justify-center">
                  <SlideEquationVisual
                    latex={el.content}
                    color={boxStyle.color as string}
                    fontSize={el.fontSize || 28}
                  />
                </div>
              ) : (
                <div
                  style={boxStyle}
                  className={`w-full h-full flex flex-col ${vAlignClass} px-2.5 py-1.5 whitespace-pre-wrap overflow-hidden`}
                >
                  {el.type === 'code' ? (
                    <pre className="w-full h-full rounded-lg bg-[#111827] text-emerald-300 font-mono text-xs p-2.5 overflow-hidden">
                      {el.content}
                    </pre>
                  ) : el.href ? (
                    <a
                      href={el.href}
                      target="_blank"
                      rel="noopener noreferrer"
                      onClick={(e) => e.stopPropagation()}
                      className="underline hover:opacity-80"
                    >
                      {formatSlideListContent(el.content, el.listType)}
                    </a>
                  ) : (
                    formatSlideListContent(el.content, el.listType)
                  )}
                </div>
              )}
              </div>
            </div>
          );
        })}

      {slide.footerText && (
        <div
          style={{ color: doc.slideNumberConfig?.color || theme.mutedColor }}
          className="pointer-events-none absolute bottom-2.5 left-4 text-[11px] opacity-85 truncate max-w-[55%] z-10"
        >
          {slide.footerText}
        </div>
      )}

      {showSlideNum && (
        <div
          style={{
            color: doc.slideNumberConfig?.color || theme.mutedColor,
            fontSize: `${doc.slideNumberConfig?.fontSize || 12}px`,
          }}
          className={`pointer-events-none absolute ${numPosClass} font-mono z-10`}
        >
          {formatSlideNumberLabel(doc, actualIdx)}
        </div>
      )}
          </div>
        </div>

      {laserPos && (
        <div
          style={{ left: `${laserPos.x}%`, top: `${laserPos.y}%` }}
          className="pointer-events-none fixed sm:absolute -translate-x-1/2 -translate-y-1/2 h-3.5 w-3.5 rounded-full bg-rose-500 shadow-[0_0_12px_4px_rgba(244,63,94,0.75)] z-50"
        />
      )}
      </div>
      </div>
    </div>
  );
}

function PresenterTimerBadge() {
  const [elapsedSec, setElapsedSec] = useState(0);
  useEffect(() => {
    const id = setInterval(() => setElapsedSec((s) => s + 1), 1000);
    return () => clearInterval(id);
  }, []);
  const m = Math.floor(elapsedSec / 60).toString().padStart(2, '0');
  const s = (elapsedSec % 60).toString().padStart(2, '0');
  return (
    <span className="inline-flex items-center gap-1.5 rounded-md bg-white/8 border border-white/10 px-2.5 py-0.5 font-mono text-emerald-300 shrink-0">
      <Clock className="h-3 w-3" /> {m}:{s}
    </span>
  );
}

export function PresenterOverlay({ doc, mode, initialSlideIndex, onClose }: PresenterOverlayProps) {
  const visibleSlides = useMemo(() => {
    const filtered = doc.slides.filter((s) => !s.hidden);
    return filtered.length > 0 ? filtered : doc.slides;
  }, [doc.slides]);

  const startIdx = Math.max(0, Math.min(visibleSlides.length - 1, initialSlideIndex));
  const [slideIdx, setSlideIdx] = useState(startIdx);
  const [virtualStateIdx, setVirtualStateIdx] = useState(0);
  const [prevSlideSnapshot, setPrevSlideSnapshot] = useState<SlidePage | null>(null);
  const [navDirection, setNavDirection] = useState<'forward' | 'backward'>('forward');
  const [morphTick, setMorphTick] = useState(0);
  const [revealedCount, setRevealedCount] = useState(0);
  const [laserEnabled, setLaserEnabled] = useState(false);
  const [laserPos, setLaserPos] = useState<{ x: number; y: number } | null>(null);
  const [screenMask, setScreenMask] = useState<'none' | 'black' | 'white'>('none');

  const baseSlide = visibleSlides[slideIdx];
  const virtualInfo = useMemo(() => countVirtualSceneStates(baseSlide), [baseSlide]);
  const curSlide = useMemo(
    () => buildVirtualSceneSlide(baseSlide, virtualStateIdx, doc.theme),
    [baseSlide, virtualStateIdx, doc.theme]
  );
  const nextSlide = visibleSlides[slideIdx + 1];
  const steps = useMemo(() => getOrderedAnimations(baseSlide), [baseSlide]);

  // Persistent background audio tracks configured with playAcrossSlides
  const deckWideAudios = useMemo(
    () =>
      visibleSlides.flatMap((s) =>
        s.elements.filter(
          (e) =>
            (e.type === 'audio' || e.mediaData?.kind === 'audio') &&
            e.mediaData?.playAcrossSlides &&
            e.mediaData?.src
        )
      ),
    [visibleSlides]
  );

  const goToSlide = (nextIndex: number) => {
    if (nextIndex === slideIdx || nextIndex < 0 || nextIndex >= visibleSlides.length) return;
    setNavDirection(nextIndex < slideIdx ? 'backward' : 'forward');
    setPrevSlideSnapshot(curSlide || null);
    setSlideIdx(nextIndex);
    setVirtualStateIdx(0);
    setRevealedCount(0);
    setMorphTick((t) => t + 1);
  };

  const selectVirtualState = (targetStateIdx: number) => {
    if (targetStateIdx < 0 || targetStateIdx >= virtualInfo.count || targetStateIdx === virtualStateIdx) return;
    setNavDirection(targetStateIdx < virtualStateIdx ? 'backward' : 'forward');
    setPrevSlideSnapshot(curSlide);
    setVirtualStateIdx(targetStateIdx);
    setRevealedCount(steps.length);
    setMorphTick((t) => t + 1);
  };

  // Auto-fire `with_previous` & `after_previous` steps immediately after reveal advances
  useEffect(() => {
    const nextStep = steps[revealedCount];
    if (!nextStep) return;
    if (nextStep.anim.trigger === 'with_previous') {
      const t = setTimeout(() => setRevealedCount((c) => c + 1), 60);
      return () => clearTimeout(t);
    }
    if (nextStep.anim.trigger === 'after_previous') {
      const prevDur = revealedCount > 0 ? steps[revealedCount - 1]?.anim.durationMs || 450 : 300;
      const t = setTimeout(() => setRevealedCount((c) => c + 1), Math.min(2000, prevDur));
      return () => clearTimeout(t);
    }
  }, [steps, revealedCount]);

  // Auto-advance timer when transition.advanceAfterMs is configured
  useEffect(() => {
    const afterMs = curSlide?.transition?.advanceAfterMs;
    if (!afterMs || afterMs <= 0) return;
    const t = setTimeout(() => {
      if (slideIdx < visibleSlides.length - 1) {
        goToSlide(slideIdx + 1);
      }
    }, afterMs);
    return () => clearTimeout(t);
  }, [curSlide, slideIdx, visibleSlides.length]);

  const handleNext = () => {
    if (screenMask !== 'none') {
      setScreenMask('none');
      return;
    }
    if (revealedCount < steps.length) {
      setRevealedCount((c) => c + 1);
      return;
    }
    if (virtualInfo.count > 1 && virtualStateIdx < virtualInfo.count - 1) {
      selectVirtualState(virtualStateIdx + 1);
      return;
    }
    if (slideIdx < visibleSlides.length - 1) {
      goToSlide(slideIdx + 1);
    }
  };

  const handlePrev = () => {
    if (screenMask !== 'none') {
      setScreenMask('none');
      return;
    }
    if (virtualInfo.count > 1 && virtualStateIdx > 0) {
      selectVirtualState(virtualStateIdx - 1);
      return;
    }
    const hasManualRevealedStep = steps.some(
      (st, idx) => idx < revealedCount && (st.anim.trigger || 'on_click') === 'on_click'
    );
    if (hasManualRevealedStep && slideIdx === 0) {
      setRevealedCount(0);
      return;
    }
    if (slideIdx > 0) {
      goToSlide(slideIdx - 1);
    } else if (revealedCount > 0) {
      setRevealedCount(0);
    }
  };

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
      else if (e.key === 'ArrowRight' || e.key === ' ' || e.key === 'Enter' || e.key === 'PageDown') {
        e.preventDefault();
        handleNext();
      } else if (e.key === 'ArrowLeft' || e.key === 'Backspace' || e.key === 'PageUp') {
        e.preventDefault();
        handlePrev();
      } else if (e.key.toLowerCase() === 'b') {
        setScreenMask((m) => (m === 'black' ? 'none' : 'black'));
      } else if (e.key.toLowerCase() === 'w') {
        setScreenMask((m) => (m === 'white' ? 'none' : 'white'));
      } else if (e.key.toLowerCase() === 'l') {
        setLaserEnabled((v) => !v);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  if (mode === 'presenter') {
    return (
      <div className="fixed inset-0 z-50 bg-[#0E1113] text-white flex flex-col select-none">
        {/* Top Console Bar */}
        <div className="flex items-center justify-between border-b border-white/10 bg-[#14181B] px-5 py-2.5 text-xs">
          <div className="flex items-center gap-3 min-w-0">
            <Monitor className="h-4 w-4 text-emerald-400 shrink-0" />
            <span className="font-semibold truncate">{doc.title}</span>
            <span className="hidden sm:inline text-zinc-500">Presenter View</span>
            <PresenterTimerBadge />
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button onClick={() => setLaserEnabled((v) => !v)} className={`rounded-lg px-2.5 py-1 flex items-center gap-1.5 cursor-pointer transition-colors ${laserEnabled ? 'bg-rose-600 text-white' : 'bg-white/10 hover:bg-white/18 text-zinc-200'}`}>
              <Highlighter className="h-3.5 w-3.5" /> Laser (L)
            </button>
            <button onClick={() => setScreenMask((m) => (m === 'black' ? 'none' : 'black'))} className={`rounded-lg px-2.5 py-1 cursor-pointer transition-colors ${screenMask === 'black' ? 'bg-amber-600 text-white' : 'bg-white/10 hover:bg-white/18 text-zinc-200'}`}>
              Black Screen (B)
            </button>
            <button onClick={onClose} className="rounded-lg bg-rose-600/90 px-3 py-1 font-medium hover:bg-rose-600 cursor-pointer flex items-center gap-1 transition-colors">
              <X className="h-3.5 w-3.5" /> End Show
            </button>
          </div>
        </div>

        {/* Main Split: Current Slide + Next Slide Thumbnail & Notes */}
        <div className="flex-1 grid grid-cols-1 lg:grid-cols-12 gap-5 p-5 overflow-hidden min-h-0">
          <div className="lg:col-span-7 flex flex-col justify-center items-center gap-4 min-h-0">
            <div className="w-full max-w-4xl rounded-xl overflow-hidden shadow-2xl border border-white/10">
              <RenderSlideStage
                slide={curSlide}
                prevSlide={prevSlideSnapshot}
                navDirection={navDirection}
                morphTick={morphTick}
                doc={doc}
                revealedAnimCount={revealedCount}
                laserPos={laserEnabled ? laserPos : null}
                onLaserMove={laserEnabled ? setLaserPos : undefined}
                onClickStage={handleNext}
                onJumpToSlide={(targetIdx) => goToSlide(targetIdx)}
                onSelectVirtualState={virtualInfo.count > 1 ? selectVirtualState : undefined}
              />
            </div>
            <div className="flex items-center gap-3 text-xs">
              <button onClick={handlePrev} disabled={slideIdx === 0 && revealedCount === 0} className="rounded-lg bg-white/10 px-3.5 py-1.5 hover:bg-white/20 disabled:opacity-30 cursor-pointer flex items-center gap-1 transition-colors">
                <ChevronLeft className="h-4 w-4" /> Previous
              </button>
              <span className="font-mono text-zinc-300 px-2">
                Slide {slideIdx + 1} of {visibleSlides.length}
                {steps.length > 0 ? ` • Step ${Math.min(revealedCount, steps.length)}/${steps.length}` : ''}
              </span>
              <button onClick={handleNext} disabled={slideIdx === visibleSlides.length - 1 && revealedCount >= steps.length && virtualStateIdx >= virtualInfo.count - 1} className="rounded-lg bg-emerald-600 px-3.5 py-1.5 font-semibold hover:bg-emerald-500 disabled:opacity-30 cursor-pointer flex items-center gap-1 transition-colors">
                Next <ChevronRight className="h-4 w-4" />
              </button>
            </div>
          </div>

          <div className="lg:col-span-5 flex flex-col gap-4 min-h-0">
            <div className="rounded-xl border border-white/10 bg-[#151A1E] p-3.5 space-y-2.5 shrink-0">
              <div className="flex items-center justify-between text-[11px] font-semibold uppercase tracking-wider text-zinc-400">
                <span>Next Slide</span>
                {nextSlide && <span className="font-mono text-[10px] text-zinc-500">Slide {slideIdx + 2}</span>}
              </div>
              {nextSlide ? (
                <div className="w-full max-w-md mx-auto rounded-lg overflow-hidden border border-white/15 shadow-lg">
                  <SlideThumbnailPreview doc={doc} slide={nextSlide} slideIndex={slideIdx + 1} />
                </div>
              ) : (
                <div className="aspect-video max-w-md mx-auto rounded-lg border border-dashed border-white/15 flex items-center justify-center text-xs text-zinc-500">
                  End of Slide Show
                </div>
              )}
            </div>

            <div className="flex-1 rounded-xl border border-white/10 bg-[#151A1E] p-4 flex flex-col min-h-0">
              <div className="text-[11px] font-semibold uppercase tracking-wider text-emerald-400 mb-2">Speaker Notes</div>
              <div className="flex-1 overflow-y-auto text-[15px] text-zinc-200 leading-relaxed whitespace-pre-wrap select-text pr-1">
                {curSlide.notes?.trim() || 'No speaker notes added for this slide.'}
              </div>
            </div>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="group/fs fixed inset-0 z-50 bg-black text-white flex items-center justify-center select-none overflow-hidden">
      {screenMask !== 'none' && (
        <div
          onClick={() => setScreenMask('none')}
          className={`fixed inset-0 z-[60] cursor-pointer ${screenMask === 'black' ? 'bg-black' : 'bg-white'}`}
        />
      )}
      {deckWideAudios.map((aud) => (
        <audio
          key={`deck-aud-${aud.id}`}
          src={aud.mediaData!.src}
          autoPlay
          loop={Boolean(aud.mediaData?.loop)}
          muted={Boolean(aud.mediaData?.muted)}
          className="hidden"
        />
      ))}

      {/* Fullscreen Clean Slide Stage (like MS PowerPoint Slide Show — zero surrounding toolbars) */}
      <div className="w-full h-full flex items-center justify-center">
        <div
          style={{
            width: 'min(100vw, calc(100vh * 16 / 9))',
            maxWidth: '100vw',
            maxHeight: '100vh',
          }}
          className="relative flex items-center justify-center"
        >
          <RenderSlideStage
            slide={curSlide}
            prevSlide={prevSlideSnapshot}
            navDirection={navDirection}
            morphTick={morphTick}
            doc={doc}
            revealedAnimCount={revealedCount}
            laserPos={laserEnabled ? laserPos : null}
            onLaserMove={laserEnabled ? setLaserPos : undefined}
            onClickStage={handleNext}
            onJumpToSlide={(targetIdx) => goToSlide(targetIdx)}
            onSelectVirtualState={virtualInfo.count > 1 ? selectVirtualState : undefined}
          />
        </div>
      </div>

      {/* PowerPoint-style Subtle Bottom-Left Controls (hidden until mouse hover) */}
      <div
        onClick={(e) => e.stopPropagation()}
        className="fixed bottom-4 left-4 z-50 flex items-center gap-1 rounded-full border border-white/12 bg-black/55 px-2.5 py-1.5 text-[11px] text-white/85 backdrop-blur-md opacity-0 group-hover/fs:opacity-100 hover:opacity-100 transition-opacity duration-200 shadow-lg"
      >
        <button
          type="button"
          onClick={handlePrev}
          disabled={slideIdx === 0 && revealedCount === 0}
          className="rounded-full p-1 hover:bg-white/15 disabled:opacity-30 cursor-pointer"
          title="Previous Slide (Left Arrow)"
        >
          <ChevronLeft className="h-4 w-4" />
        </button>
        <span className="font-mono px-1.5 text-[11px] text-white/90">
          {slideIdx + 1} / {visibleSlides.length}
        </span>
        <button
          type="button"
          onClick={handleNext}
          disabled={slideIdx === visibleSlides.length - 1 && revealedCount >= steps.length && virtualStateIdx >= virtualInfo.count - 1}
          className="rounded-full p-1 hover:bg-white/15 disabled:opacity-30 cursor-pointer"
          title="Next Slide (Space / Right Arrow)"
        >
          <ChevronRight className="h-4 w-4" />
        </button>
        <div className="mx-1 h-3.5 w-px bg-white/20" />
        <button
          type="button"
          onClick={() => setLaserEnabled((v) => !v)}
          className={`rounded-full p-1 cursor-pointer ${laserEnabled ? 'bg-rose-600 text-white' : 'hover:bg-white/15'}`}
          title="Laser Pointer (L)"
        >
          <Highlighter className="h-3.5 w-3.5" />
        </button>
        <button
          type="button"
          onClick={() => setScreenMask((m) => (m === 'black' ? 'none' : 'black'))}
          className="rounded-full p-1 hover:bg-white/15 cursor-pointer"
          title="Black Screen (B)"
        >
          <Square className="h-3.5 w-3.5" />
        </button>
        <button
          type="button"
          onClick={onClose}
          className="rounded-full p-1 hover:bg-rose-600/80 cursor-pointer"
          title="End Show (Esc)"
        >
          <X className="h-3.5 w-3.5" />
        </button>
      </div>
    </div>
  );
}

