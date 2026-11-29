'use client';

import React, { useEffect, useMemo, useState } from 'react';
import { PresentationItem, SlideAnimationConfig, SlideElement, SlidePage } from '@/lib/types';
import {
  formatSlideNumberLabel,
  getAnimationCssProps,
  getThemeDefinition,
  shouldShowSlideNumber,
} from '@/lib/slides/slideCatalog';
import {
  formatSlideListContent,
  getElementBoxStyle,
  SlideChartVisual,
  SlideEquationVisual,
  SlideShapeSvg,
} from './SlideElementView';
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

function RenderSlideStage({
  slide,
  doc,
  revealedAnimCount,
  laserPos,
  onLaserMove,
  onClickStage,
}: {
  slide: SlidePage;
  doc: PresentationItem;
  revealedAnimCount: number;
  laserPos?: { x: number; y: number } | null;
  onLaserMove?: (pos: { x: number; y: number } | null) => void;
  onClickStage?: () => void;
}) {
  const theme = getThemeDefinition(slide.theme || doc.theme);
  const bg = slide.bgGradient || slide.bgColor || theme.bgGradient || theme.bgColor;
  const orderedSteps = useMemo(() => getOrderedAnimations(slide), [slide]);
  const transType = slide.transition?.type || 'fade';
  const transDur = slide.transition?.durationMs ?? 500;
  const transClass = transType && transType !== 'none' ? `ppt-trans-${transType}` : '';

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

  return (
    <div
      key={slide.id}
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
      className={`relative w-full ${aspectClass} overflow-hidden rounded-xl shadow-2xl ${transClass}`}
    >
      {slide.bgImage && (
        <>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={slide.bgImage}
            alt="Slide background"
            style={{ objectFit: slide.bgImageFit || 'cover', opacity: slide.bgImageOpacity ?? 1 }}
            className="pointer-events-none absolute inset-0 w-full h-full z-0"
          />
          {slide.bgOverlayColor && (
            <div style={{ backgroundColor: slide.bgOverlayColor }} className="pointer-events-none absolute inset-0 z-0" />
          )}
        </>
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

          const animProps =
            anim && isTriggered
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

          return (
            <div
              key={`${el.id}-${isTriggered ? 'on' : 'off'}`}
              style={{
                position: 'absolute',
                left: `${el.x}%`,
                top: `${el.y}%`,
                width: `${el.width}%`,
                height: `${el.height}%`,
                zIndex: el.zIndex ?? 1,
                transform: el.rotation ? `rotate(${el.rotation}deg)` : undefined,
                ...(animProps?.style || {}),
              }}
              className={animProps?.className || ''}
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
                /* eslint-disable-next-line @next/next/no-img-element */
                <img
                  src={el.content}
                  alt={el.imageAlt || 'Slide media'}
                  style={{
                    borderRadius: el.borderRadius ? `${el.borderRadius}px` : undefined,
                    objectFit: el.imageFit || 'contain',
                  }}
                  className="w-full h-full"
                />
              ) : el.type === 'table' && el.tableData ? (
                <table className="w-full h-full border-collapse text-xs bg-white text-[#171C19] rounded overflow-hidden shadow-xs">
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
                                  ? el.tableData?.accentColor || theme.accentColor
                                  : rIdx % 2 === 1
                                  ? '#F8FAF8'
                                  : '#FFFFFF',
                                color: isHdr ? '#FFFFFF' : '#171C19',
                              }}
                              className={`border border-slate-300 px-2 py-1 ${isHdr ? 'font-bold' : ''}`}
                            >
                              {cell}
                            </td>
                          );
                        })}
                      </tr>
                    ))}
                  </tbody>
                </table>
              ) : el.type === 'chart' && el.chartData ? (
                <div className="w-full h-full bg-white rounded-lg border border-slate-200 shadow-xs overflow-hidden">
                  <SlideChartVisual chart={el.chartData} />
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

      {laserPos && (
        <div
          style={{ left: `${laserPos.x}%`, top: `${laserPos.y}%` }}
          className="pointer-events-none fixed sm:absolute -translate-x-1/2 -translate-y-1/2 h-3.5 w-3.5 rounded-full bg-rose-500 shadow-[0_0_12px_4px_rgba(244,63,94,0.75)] z-50"
        />
      )}
    </div>
  );
}

export function PresenterOverlay({ doc, mode, initialSlideIndex, onClose }: PresenterOverlayProps) {
  const visibleSlides = useMemo(() => {
    const filtered = doc.slides.filter((s) => !s.hidden);
    return filtered.length > 0 ? filtered : doc.slides;
  }, [doc.slides]);

  const startIdx = Math.max(0, Math.min(visibleSlides.length - 1, initialSlideIndex));
  const [slideIdx, setSlideIdx] = useState(startIdx);
  const [revealedCount, setRevealedCount] = useState(0);
  const [laserEnabled, setLaserEnabled] = useState(false);
  const [laserPos, setLaserPos] = useState<{ x: number; y: number } | null>(null);
  const [screenMask, setScreenMask] = useState<'none' | 'black' | 'white'>('none');
  const [elapsedSec, setElapsedSec] = useState(0);

  const curSlide = visibleSlides[slideIdx];
  const nextSlide = visibleSlides[slideIdx + 1];
  const steps = useMemo(() => getOrderedAnimations(curSlide), [curSlide]);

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
        setSlideIdx((i) => i + 1);
        setRevealedCount(0);
      }
    }, afterMs);
    return () => clearTimeout(t);
  }, [curSlide, slideIdx, visibleSlides.length]);

  // Presentation timer
  useEffect(() => {
    const id = setInterval(() => setElapsedSec((s) => s + 1), 1000);
    return () => clearInterval(id);
  }, []);

  const handleNext = () => {
    if (screenMask !== 'none') {
      setScreenMask('none');
      return;
    }
    if (revealedCount < steps.length) {
      setRevealedCount((c) => c + 1);
      return;
    }
    if (slideIdx < visibleSlides.length - 1) {
      setSlideIdx((i) => i + 1);
      setRevealedCount(0);
    }
  };

  const handlePrev = () => {
    if (screenMask !== 'none') {
      setScreenMask('none');
      return;
    }
    if (revealedCount > 0) {
      setRevealedCount(0);
      return;
    }
    if (slideIdx > 0) {
      setSlideIdx((i) => i - 1);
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

  const formatTimer = (sec: number) => {
    const m = String(Math.floor(sec / 60)).padStart(2, '0');
    const s = String(sec % 60).padStart(2, '0');
    return `${m}:${s}`;
  };

  if (mode === 'presenter') {
    return (
      <div className="fixed inset-0 z-50 bg-[#121614] text-white flex flex-col select-none">
        {/* Top Bar */}
        <div className="flex items-center justify-between border-b border-white/10 px-5 py-2.5 text-xs">
          <div className="flex items-center gap-3">
            <Monitor className="h-4 w-4 text-emerald-400" />
            <span className="font-semibold">{doc.title} — Presenter View</span>
            <span className="inline-flex items-center gap-1 rounded bg-white/10 px-2 py-0.5 font-mono text-emerald-300">
              <Clock className="h-3 w-3" /> {formatTimer(elapsedSec)}
            </span>
          </div>
          <div className="flex items-center gap-2">
            <button onClick={() => setLaserEnabled((v) => !v)} className={`rounded px-2.5 py-1 flex items-center gap-1 cursor-pointer ${laserEnabled ? 'bg-rose-600 text-white' : 'bg-white/10 hover:bg-white/20'}`}>
              <Highlighter className="h-3.5 w-3.5" /> Laser (L)
            </button>
            <button onClick={() => setScreenMask((m) => (m === 'black' ? 'none' : 'black'))} className="rounded bg-white/10 px-2.5 py-1 hover:bg-white/20 cursor-pointer">
              Blackout (B)
            </button>
            <button onClick={onClose} className="rounded-lg bg-rose-600/90 px-3 py-1 font-medium hover:bg-rose-600 cursor-pointer flex items-center gap-1">
              <X className="h-3.5 w-3.5" /> End Show
            </button>
          </div>
        </div>

        {/* Main Split: Current Slide + Next Slide & Notes */}
        <div className="flex-1 grid grid-cols-1 lg:grid-cols-12 gap-5 p-6 overflow-hidden">
          <div className="lg:col-span-7 flex flex-col justify-center items-center gap-4 min-h-0">
            <div className="w-full max-w-4xl">
              <RenderSlideStage
                slide={curSlide}
                doc={doc}
                revealedAnimCount={revealedCount}
                laserPos={laserEnabled ? laserPos : null}
                onLaserMove={laserEnabled ? setLaserPos : undefined}
                onClickStage={handleNext}
              />
            </div>
            <div className="flex items-center gap-3 text-xs">
              <button onClick={handlePrev} disabled={slideIdx === 0 && revealedCount === 0} className="rounded-lg bg-white/10 px-3 py-1.5 hover:bg-white/20 disabled:opacity-30 cursor-pointer flex items-center gap-1">
                <ChevronLeft className="h-4 w-4" /> Previous
              </button>
              <span className="font-mono text-zinc-300">
                Slide {slideIdx + 1} / {visibleSlides.length}
                {steps.length > 0 ? ` • Step ${Math.min(revealedCount, steps.length)}/${steps.length}` : ''}
              </span>
              <button onClick={handleNext} disabled={slideIdx === visibleSlides.length - 1 && revealedCount >= steps.length} className="rounded-lg bg-emerald-600 px-3 py-1.5 font-semibold hover:bg-emerald-500 disabled:opacity-30 cursor-pointer flex items-center gap-1">
                Next <ChevronRight className="h-4 w-4" />
              </button>
            </div>
          </div>

          <div className="lg:col-span-5 flex flex-col gap-4 min-h-0">
            <div className="rounded-xl border border-white/10 bg-black/30 p-3 space-y-2">
              <div className="text-[11px] font-semibold uppercase tracking-wider text-zinc-400">Next Slide</div>
              {nextSlide ? (
                <div className="pointer-events-none opacity-90 max-w-sm">
                  <RenderSlideStage slide={nextSlide} doc={doc} revealedAnimCount={99} />
                </div>
              ) : (
                <div className="aspect-video rounded-lg border border-dashed border-white/15 flex items-center justify-center text-xs text-zinc-500">
                  End of Presentation
                </div>
              )}
            </div>

            <div className="flex-1 rounded-xl border border-white/10 bg-white/5 p-4 flex flex-col min-h-0">
              <div className="text-[11px] font-semibold uppercase tracking-wider text-emerald-400 mb-2">Speaker Notes</div>
              <div className="flex-1 overflow-y-auto text-base text-zinc-200 leading-relaxed whitespace-pre-wrap select-text">
                {curSlide.notes?.trim() || 'No speaker notes added for this slide.'}
              </div>
            </div>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="fixed inset-0 z-50 bg-[#090B0A] text-white flex flex-col justify-between p-4 sm:p-8 select-none">
      {screenMask !== 'none' && (
        <div
          onClick={() => setScreenMask('none')}
          className={`fixed inset-0 z-[60] cursor-pointer ${screenMask === 'black' ? 'bg-black' : 'bg-white'}`}
        />
      )}

      {/* Top Subtle Hud */}
      <div className="flex items-center justify-between text-xs text-zinc-400 opacity-75 hover:opacity-100 transition-opacity">
        <span className="font-mono">{doc.title} • {formatTimer(elapsedSec)}</span>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setLaserEnabled((v) => !v)}
            className={`rounded-full px-2.5 py-1 flex items-center gap-1 cursor-pointer ${laserEnabled ? 'bg-rose-600 text-white' : 'bg-zinc-800 hover:bg-zinc-700'}`}
            title="Toggle Laser Pointer (L)"
          >
            <Highlighter className="h-3.5 w-3.5" /> Laser
          </button>
          <button
            type="button"
            onClick={() => setScreenMask('black')}
            className="rounded-full bg-zinc-800 px-2.5 py-1 hover:bg-zinc-700 cursor-pointer flex items-center gap-1"
            title="Black Screen (B)"
          >
            <Square className="h-3 w-3 fill-current" /> Black
          </button>
          <button
            type="button"
            onClick={onClose}
            className="rounded-full bg-zinc-800 p-1.5 text-zinc-200 hover:bg-zinc-700 hover:text-white cursor-pointer"
            title="Exit Slide Show (Esc)"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      </div>

      {/* Main Centered Slide Canvas */}
      <div className="flex-1 flex items-center justify-center min-h-0 py-3">
        <div className="w-full max-w-6xl">
          <RenderSlideStage
            slide={curSlide}
            doc={doc}
            revealedAnimCount={revealedCount}
            laserPos={laserEnabled ? laserPos : null}
            onLaserMove={laserEnabled ? setLaserPos : undefined}
            onClickStage={handleNext}
          />
        </div>
      </div>

      {/* Bottom Navigation Bar */}
      <div className="flex items-center justify-between text-xs text-zinc-400">
        <span>Space / Arrow Keys / Click to advance • B Black • L Laser • Esc Exit</span>
        <div className="flex items-center gap-2">
          <button onClick={handlePrev} disabled={slideIdx === 0 && revealedCount === 0} className="rounded bg-zinc-800 px-2 py-1 hover:bg-zinc-700 disabled:opacity-30 cursor-pointer">
            <ChevronLeft className="h-4 w-4" />
          </button>
          <span className="font-mono">
            Slide {slideIdx + 1} / {visibleSlides.length}
            {steps.length > 0 ? ` • Anim ${Math.min(revealedCount, steps.length)}/${steps.length}` : ''}
          </span>
          <button onClick={handleNext} disabled={slideIdx === visibleSlides.length - 1 && revealedCount >= steps.length} className="rounded bg-zinc-800 px-2 py-1 hover:bg-zinc-700 disabled:opacity-30 cursor-pointer">
            <ChevronRight className="h-4 w-4" />
          </button>
        </div>
      </div>
    </div>
  );
}

