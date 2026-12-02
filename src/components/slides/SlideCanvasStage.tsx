'use client';

import React, { useEffect, useRef, useState } from 'react';
import {
  PresentationItem,
  SlideAnimationConfig,
  SlideElement,
  SlidePage,
} from '@/lib/types';
import { Select } from '@/components/ui/Select';
import {
  formatSlideNumberLabel,
  getAnimationCssProps,
  getThemeDefinition,
  shouldShowSlideNumber,
  SLIDE_ANIMATION_CATALOG,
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
import type { ArrangeMode } from './PresentationRibbon';
import {
  ArrowDown,
  ArrowUp,
  Copy,
  CopyPlus,
  EyeOff,
  Film,
  Layers,
  Link2,
  Play,
  Plus,
  Scissors,
  SlidersHorizontal,
  Trash2,
  Type,
  X,
} from 'lucide-react';

interface SlideCanvasStageProps {
  doc: PresentationItem;
  slide: SlidePage;
  selectedElementId: string | null;
  editingElementId: string | null;
  zoomLevel: number;
  showGridlines: boolean;
  showAnimationBadges?: boolean;
  previewTick: number;
  previewMode: 'none' | 'transition' | 'animations';
  onSelectElement: (id: string | null) => void;
  onStartEditElement: (id: string) => void;
  onStopEditElement: () => void;
  onUpdateElement: (id: string, patch: Partial<SlideElement>, pushHistory?: boolean) => void;
  onBeforeDragOrResize: () => void;
  onDeleteElement: (id: string) => void;
  onDuplicateElement: (id: string) => void;
  onCopyElement: () => void;
  onCutElement: () => void;
  onPasteElement: () => void;
  onArrangeElement: (mode: ArrangeMode) => void;
  onOpenFormatPane: () => void;
  onOpenAnimationTab: () => void;
  onOpenLinkModal: () => void;
  onInsertTextBoxAt: (x: number, y: number) => void;
  onEditFooter?: () => void;
  onClearFooter?: () => void;
}

export function SlideCanvasStage({
  doc,
  slide,
  selectedElementId,
  editingElementId,
  zoomLevel,
  showGridlines,
  showAnimationBadges = false,
  previewTick,
  previewMode,
  onSelectElement,
  onStartEditElement,
  onStopEditElement,
  onUpdateElement,
  onBeforeDragOrResize,
  onDeleteElement,
  onDuplicateElement,
  onCopyElement,
  onCutElement,
  onPasteElement,
  onArrangeElement,
  onOpenFormatPane,
  onOpenAnimationTab,
  onOpenLinkModal,
  onInsertTextBoxAt,
  onEditFooter,
  onClearFooter,
}: SlideCanvasStageProps) {
  const stageRef = useRef<HTMLDivElement>(null);
  const [snapGuides, setSnapGuides] = useState<{ v?: boolean; h?: boolean }>({});
  const [contextMenu, setContextMenu] = useState<{ x: number; y: number; elId: string | null; clickX: number; clickY: number } | null>(null);

  useEffect(() => {
    if (!contextMenu) return;
    const close = () => setContextMenu(null);
    window.addEventListener('click', close);
    return () => window.removeEventListener('click', close);
  }, [contextMenu]);

  const theme = getThemeDefinition(slide.theme || doc.theme);
  const bg = slide.bgGradient || slide.bgColor || theme.bgGradient || theme.bgColor;
  const slideIdx = Math.max(0, doc.slides.findIndex((s) => s.id === slide.id));
  const showSlideNum = shouldShowSlideNumber(doc, slide, slideIdx);
  const numPos = doc.slideNumberConfig?.position || 'bottom-right';
  const numPosClass =
    numPos === 'bottom-left'
      ? 'bottom-2 left-3.5'
      : numPos === 'bottom-center'
      ? 'bottom-2 left-1/2 -translate-x-1/2'
      : numPos === 'top-left'
      ? 'top-2 left-3.5'
      : numPos === 'top-right'
      ? 'top-2 right-3.5'
      : 'bottom-2 right-3.5';
  const aspectClass =
    doc.aspectRatio === '4:3' ? 'aspect-[4/3]' : doc.aspectRatio === '16:10' ? 'aspect-[16/10]' : 'aspect-video';
  const baseWidth = doc.aspectRatio === '4:3' ? 800 : 960;
  const scaledWidth = Math.round((baseWidth * zoomLevel) / 100);

  const startDrag = (e: React.MouseEvent, el: SlideElement) => {
    if (el.locked || editingElementId === el.id || e.button !== 0) return;
    e.stopPropagation();
    onSelectElement(el.id);
    if (!stageRef.current) return;
    const rect = stageRef.current.getBoundingClientRect();
    const startClientX = e.clientX;
    const startClientY = e.clientY;
    const origX = el.x;
    const origY = el.y;
    let pushed = false;

    const onMove = (ev: MouseEvent) => {
      const dxPct = ((ev.clientX - startClientX) / rect.width) * 100;
      const dyPct = ((ev.clientY - startClientY) / rect.height) * 100;
      if (!pushed && (Math.abs(dxPct) > 0.3 || Math.abs(dyPct) > 0.3)) {
        pushed = true;
        onBeforeDragOrResize();
      }
      let nextX = Math.max(-65, Math.min(140, Math.round((origX + dxPct) * 10) / 10));
      let nextY = Math.max(-65, Math.min(140, Math.round((origY + dyPct) * 10) / 10));
      const centerX = nextX + el.width / 2;
      const centerY = nextY + el.height / 2;
      const vSnap = Math.abs(centerX - 50) < 1.5;
      const hSnap = Math.abs(centerY - 50) < 1.5;
      if (vSnap) nextX = 50 - el.width / 2;
      if (hSnap) nextY = 50 - el.height / 2;
      setSnapGuides({ v: vSnap, h: hSnap });
      onUpdateElement(el.id, { x: nextX, y: nextY }, false);
    };

    const onUp = () => {
      setSnapGuides({});
      window.removeEventListener('mousemove', onMove);
      window.removeEventListener('mouseup', onUp);
    };
    window.addEventListener('mousemove', onMove);
    window.addEventListener('mouseup', onUp);
  };

  const startResize = (
    e: React.MouseEvent,
    el: SlideElement,
    handle: 'nw' | 'n' | 'ne' | 'e' | 'se' | 's' | 'sw' | 'w'
  ) => {
    if (el.locked) return;
    e.preventDefault();
    e.stopPropagation();
    if (!stageRef.current) return;
    const rect = stageRef.current.getBoundingClientRect();
    const startX = e.clientX;
    const startY = e.clientY;
    const orig = { x: el.x, y: el.y, w: el.width, h: el.height };
    onBeforeDragOrResize();

    const onMove = (ev: MouseEvent) => {
      const dx = ((ev.clientX - startX) / rect.width) * 100;
      const dy = ((ev.clientY - startY) / rect.height) * 100;
      let { x, y, w, h } = orig;

      if (handle.includes('e')) w = Math.max(4, orig.w + dx);
      if (handle.includes('s')) h = Math.max(4, orig.h + dy);
      if (handle.includes('w')) {
        const nextW = Math.max(4, orig.w - dx);
        x = orig.x + (orig.w - nextW);
        w = nextW;
      }
      if (handle.includes('n')) {
        const nextH = Math.max(4, orig.h - dy);
        y = orig.y + (orig.h - nextH);
        h = nextH;
      }

      onUpdateElement(
        el.id,
        {
          x: Math.round(x * 10) / 10,
          y: Math.round(y * 10) / 10,
          width: Math.round(w * 10) / 10,
          height: Math.round(h * 10) / 10,
        },
        false
      );
    };

    const onUp = () => {
      window.removeEventListener('mousemove', onMove);
      window.removeEventListener('mouseup', onUp);
    };
    window.addEventListener('mousemove', onMove);
    window.addEventListener('mouseup', onUp);
  };

  const transType = slide.transition?.type || 'none';
  const stageTransClass =
    previewMode === 'transition' && transType !== 'none' ? `ppt-trans-${transType}` : '';

  return (
    <div
      className="flex-1 overflow-auto bg-[var(--background)] p-6 sm:p-10 flex relative"
      onMouseDown={() => {
        onSelectElement(null);
        onStopEditElement();
      }}
    >
      <div
        key={previewMode === 'transition' ? `tr-${previewTick}` : slide.id}
        ref={stageRef}
        onContextMenu={(e) => {
          e.preventDefault();
          const rect = e.currentTarget.getBoundingClientRect();
          const cx = Math.round(((e.clientX - rect.left) / rect.width) * 100);
          const cy = Math.round(((e.clientY - rect.top) / rect.height) * 100);
          setContextMenu({ x: e.clientX, y: e.clientY, elId: null, clickX: cx, clickY: cy });
        }}
        style={{
          width: `${scaledWidth}px`,
          background: bg,
          ['--ppt-trans-dur' as any]: `${slide.transition?.durationMs ?? 500}ms`,
        }}
        className={`relative m-auto ${aspectClass} shrink-0 rounded-xl border border-[var(--border)] shadow-2xl overflow-hidden select-none ${stageTransClass}`}
      >
        {/* Optional Slide Background Picture Layer + Smart Scrim */}
        {slide.bgImage && (
          <>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={slide.bgImage}
              alt="Slide background"
              style={{
                objectFit: slide.bgImageFit || 'cover',
                opacity: slide.bgImageOpacity ?? 1,
              }}
              className="pointer-events-none absolute inset-0 w-full h-full z-0"
            />
            {slide.bgOverlayColor && (
              <div
                style={{ backgroundColor: slide.bgOverlayColor }}
                className="pointer-events-none absolute inset-0 z-0"
              />
            )}
            {slide.bgOverlayGradient && (
              <div
                style={{ background: slide.bgOverlayGradient }}
                className="pointer-events-none absolute inset-0 z-0"
              />
            )}
          </>
        )}
        {!slide.bgImage && slide.bgOverlayGradient && (
          <div
            style={{ background: slide.bgOverlayGradient }}
            className="pointer-events-none absolute inset-0 z-0"
          />
        )}

        {/* Optional Alignment Grid Overlay */}
        {showGridlines && (
          <div
            style={{
              backgroundImage:
                'linear-gradient(to right, rgba(36,92,69,0.08) 1px, transparent 1px), linear-gradient(to bottom, rgba(36,92,69,0.08) 1px, transparent 1px)',
              backgroundSize: '5% 5%',
            }}
            className="pointer-events-none absolute inset-0 z-0"
          />
        )}

        {/* Smart Center Snap Guides */}
        {snapGuides.v && <div className="pointer-events-none absolute top-0 bottom-0 left-1/2 w-px bg-rose-500/80 z-40" />}
        {snapGuides.h && <div className="pointer-events-none absolute left-0 right-0 top-1/2 h-px bg-rose-500/80 z-40" />}

        {slide.hidden && (
          <div className="pointer-events-none absolute left-3 top-3 z-40 inline-flex items-center gap-1 rounded-full bg-amber-500/90 px-2.5 py-0.5 text-[10px] font-bold text-white shadow-xs">
            <EyeOff className="h-3 w-3" /> Hidden in Slide Show
          </div>
        )}

        {/* Slide Elements (invisible opacity-0 Morph staging ghosts stay hidden in editor so they never block selection) */}
        {slide.elements
          .filter((el) => !el.hidden && el.opacity !== 0)
          .map((el) => {
            const isSelected = selectedElementId === el.id;
            const isEditing = editingElementId === el.id;
            const boxStyle = getElementBoxStyle(el, theme);
            const animProps =
              previewMode === 'animations' && el.animation
                ? getAnimationCssProps(
                    el.animation.effect,
                    el.animation.direction || 'from_bottom',
                    el.animation.durationMs,
                    el.animation.delayMs,
                    el.animation.motionX,
                    el.animation.motionY
                  )
                : null;

            const vAlignClass =
              el.verticalAlign === 'middle'
                ? 'justify-center'
                : el.verticalAlign === 'bottom'
                ? 'justify-end'
                : 'justify-start';

            return (
              <div
                key={previewMode === 'animations' && animProps ? `${el.id}-anim-${previewTick}` : el.id}
                onMouseDown={(e) => startDrag(e, el)}
                onClick={(e) => {
                  e.stopPropagation();
                  onSelectElement(el.id);
                }}
                onDoubleClick={(e) => {
                  e.stopPropagation();
                  if (
                    el.type !== 'image' &&
                    el.type !== 'chart' &&
                    el.type !== 'table' &&
                    el.type !== 'video' &&
                    el.type !== 'audio'
                  ) {
                    onStartEditElement(el.id);
                  }
                }}
                onContextMenu={(e) => {
                  e.preventDefault();
                  e.stopPropagation();
                  onSelectElement(el.id);
                  setContextMenu({ x: e.clientX, y: e.clientY, elId: el.id, clickX: el.x, clickY: el.y });
                }}
                style={{
                  position: 'absolute',
                  left: `${el.x}%`,
                  top: `${el.y}%`,
                  width: `${el.width}%`,
                  height: `${el.height}%`,
                  zIndex: el.zIndex ?? (isSelected ? 20 : 2),
                  transform: el.rotation ? `rotate(${el.rotation}deg)` : undefined,
                  ...(animProps?.style || {}),
                }}
                className={`group/el ${animProps?.className || ''} ${
                  isSelected
                    ? 'ring-2 ring-[var(--primary)] shadow-sm'
                    : 'hover:ring-1 hover:ring-[var(--primary)]/45'
                } ${isEditing ? 'cursor-text' : 'cursor-move'}`}
              >
                {/* MS PowerPoint Animation Order Tag — shown ONLY on Animations tab or when Animation Pane is open */}
                {showAnimationBadges && el.animation && (
                  <span
                    title={`Animation #${el.animation.order}: ${el.animation.effect}`}
                    className={`pointer-events-none absolute -top-2 -left-2 z-30 flex h-4 min-w-[18px] items-center justify-center rounded-[4px] px-1 text-[10px] font-bold shadow-xs transition-colors ${
                      isSelected
                        ? 'bg-amber-500 text-white ring-1 ring-amber-200'
                        : 'bg-slate-700/90 text-white/95 border border-white/25'
                    }`}
                  >
                    {el.animation.order}
                  </span>
                )}

                {el.type === 'shape' ? (
                  <div className="relative w-full h-full flex items-center justify-center">
                    <SlideShapeSvg
                      kind={el.shapeKind}
                      fill={el.bgColor || theme.accentColor}
                      stroke={el.borderColor}
                      strokeWidth={el.borderWidth}
                    />
                    {isEditing ? (
                      <textarea
                        autoFocus
                        value={el.content}
                        onMouseDown={(e) => e.stopPropagation()}
                        onChange={(e) => onUpdateElement(el.id, { content: e.target.value })}
                        onBlur={onStopEditElement}
                        style={{
                          color: el.color || '#FFFFFF',
                          fontSize: `${el.fontSize || 15}px`,
                          fontFamily: boxStyle.fontFamily,
                          fontWeight: boxStyle.fontWeight,
                          textAlign: el.textAlign || 'center',
                        }}
                        className="absolute inset-2 bg-transparent outline-none resize-none flex items-center justify-center select-text"
                      />
                    ) : (
                      el.content && (
                        <div
                          style={{
                            color: el.color || '#FFFFFF',
                            fontSize: `${el.fontSize || 15}px`,
                            fontFamily: boxStyle.fontFamily,
                            fontWeight: boxStyle.fontWeight,
                            textAlign: el.textAlign || 'center',
                          }}
                          className="absolute inset-2 flex items-center justify-center whitespace-pre-wrap leading-snug pointer-events-none"
                        >
                          {el.content}
                        </div>
                      )
                    )}
                  </div>
                ) : el.type === 'image' ? (
                  <div
                    style={{
                      ...getClipShapeStyle(el.clipShape, el.borderRadius),
                      boxShadow: el.shadow === 'lg' ? '0 14px 32px rgba(0,0,0,0.22)' : el.shadow === 'md' ? '0 6px 18px rgba(0,0,0,0.14)' : undefined,
                    }}
                    className="w-full h-full overflow-hidden"
                  >
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={el.content}
                      alt={el.imageAlt || 'Slide media'}
                      style={{
                        objectFit: el.imageFit || 'cover',
                        objectPosition: `${el.imageOffsetX ?? 50}% ${el.imageOffsetY ?? 50}%`,
                        transform: el.imageZoom && el.imageZoom !== 1 ? `scale(${el.imageZoom})` : undefined,
                      }}
                      className="w-full h-full pointer-events-none"
                    />
                  </div>
                ) : el.type === 'video' || el.type === 'audio' ? (
                  <SlideMediaVisual el={el} theme={theme} mode="editor" />
                ) : el.type === 'card' ? (
                  isEditing ? (
                    <textarea
                      autoFocus
                      value={
                        el.cardData
                          ? [el.cardData.value, el.cardData.title, el.cardData.body].filter(Boolean).join('\n')
                          : el.content
                      }
                      onMouseDown={(e) => e.stopPropagation()}
                      onChange={(e) => {
                        const raw = e.target.value;
                        const lines = raw.split('\n');
                        const prev = el.cardData || {};
                        if (prev.value) {
                          onUpdateElement(el.id, {
                            content: raw,
                            cardData: {
                              ...prev,
                              value: lines[0] ?? '',
                              title: lines[1] ?? '',
                              body: lines.slice(2).join('\n'),
                            },
                          });
                        } else {
                          onUpdateElement(el.id, {
                            content: raw,
                            cardData: {
                              ...prev,
                              title: lines[0] ?? '',
                              body: lines.slice(1).join('\n'),
                            },
                          });
                        }
                      }}
                      onBlur={onStopEditElement}
                      style={{
                        background: el.bgColor || theme.surfaceBg,
                        color: el.color || theme.titleColor,
                        borderRadius: `${el.borderRadius ?? 14}px`,
                        borderColor: el.borderColor || theme.surfaceBorder,
                        borderWidth: '1px',
                      }}
                      className="w-full h-full p-3 text-xs outline-none resize-none select-text overflow-auto"
                    />
                  ) : (
                    <SlideCardVisual el={el} theme={theme} />
                  )
                ) : el.type === 'table' && el.tableData ? (
                  <div
                    style={{
                      borderColor: el.tableData.borderColor || theme.tableBorder,
                      borderRadius: `${el.borderRadius ?? 10}px`,
                    }}
                    className="w-full h-full border overflow-hidden shadow-sm"
                  >
                    <table
                      onMouseDown={(e) => e.stopPropagation()}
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
                              const hdrBg = el.tableData?.accentColor || theme.tableHeaderBg;
                              const hdrText = el.tableData?.headerTextColor || theme.tableHeaderText;
                              const rowFill = rIdx % 2 === 1
                                ? el.tableData?.altRowBg || theme.tableRowAltBg
                                : el.tableData?.rowBg || theme.tableRowBg;
                              const cellText = isHdr ? hdrText : el.tableData?.textColor || theme.tableText;
                              return (
                                <td
                                  key={cIdx}
                                  style={{
                                    backgroundColor: isHdr ? hdrBg : rowFill,
                                    color: cellText,
                                    borderColor: el.tableData?.borderColor || theme.tableBorder,
                                  }}
                                  className="border p-1"
                                >
                                  <input
                                    value={cell}
                                    onChange={(e) => {
                                      const nextRows = el.tableData!.rows.map((r, ri) =>
                                        ri === rIdx ? r.map((v, ci) => (ci === cIdx ? e.target.value : v)) : r
                                      );
                                      onUpdateElement(el.id, { tableData: { ...el.tableData!, rows: nextRows } });
                                    }}
                                    style={{ color: cellText }}
                                    className={`w-full bg-transparent px-1.5 py-0.5 text-[11.5px] outline-none ${isHdr ? 'font-bold' : ''}`}
                                  />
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
                      backdropFilter: el.backdropBlur ? `blur(${el.backdropBlur}px)` : undefined,
                    }}
                    className="w-full h-full border shadow-sm overflow-hidden"
                  >
                    <SlideChartVisual chart={el.chartData} theme={theme} />
                  </div>
                ) : isEditing ? (
                  <textarea
                    autoFocus
                    value={el.content}
                    onMouseDown={(e) => e.stopPropagation()}
                    onChange={(e) => onUpdateElement(el.id, { content: e.target.value })}
                    onBlur={onStopEditElement}
                    style={{
                      ...boxStyle,
                      background: boxStyle.background || 'rgba(255,255,255,0.06)',
                    }}
                    className="w-full h-full px-2.5 py-1.5 outline-none resize-none select-text overflow-auto"
                  />
                ) : (
                  <div
                    style={boxStyle}
                    className={`w-full h-full flex flex-col ${vAlignClass} px-2.5 py-1.5 whitespace-pre-wrap overflow-hidden`}
                  >
                    {el.type === 'code' ? (
                      <pre className="w-full h-full rounded-lg bg-[#111827] text-emerald-300 font-mono text-xs p-2.5 overflow-hidden">
                        {el.content || '// Code snippet'}
                      </pre>
                    ) : el.type === 'equation' ? (
                      <SlideEquationVisual
                        latex={el.content}
                        color={boxStyle.color as string}
                        fontSize={el.fontSize || 26}
                      />
                    ) : el.href ? (
                      <span className="underline decoration-blue-500">{formatSlideListContent(el.content, el.listType)}</span>
                    ) : (
                      formatSlideListContent(el.content, el.listType) || (
                        <span className="opacity-35 italic text-xs">Double-click to edit text</span>
                      )
                    )}
                  </div>
                )}

                {/* 8 Selection Resize Handles */}
                {isSelected && !isEditing && !el.locked && (
                  <>
                    {(
                      [
                        ['nw', '-left-1 -top-1 cursor-nwse-resize'],
                        ['n', 'left-1/2 -translate-x-1/2 -top-1 cursor-ns-resize'],
                        ['ne', '-right-1 -top-1 cursor-nesw-resize'],
                        ['e', '-right-1 top-1/2 -translate-y-1/2 cursor-ew-resize'],
                        ['se', '-right-1 -bottom-1 cursor-nwse-resize'],
                        ['s', 'left-1/2 -translate-x-1/2 -bottom-1 cursor-ns-resize'],
                        ['sw', '-left-1 -bottom-1 cursor-nesw-resize'],
                        ['w', '-left-1 top-1/2 -translate-y-1/2 cursor-ew-resize'],
                      ] as const
                    ).map(([h, cls]) => (
                      <div
                        key={h}
                        onMouseDown={(e) => startResize(e, el, h)}
                        className={`absolute ${cls} h-2.5 w-2.5 rounded-full bg-white border-2 border-[var(--primary)] z-30 shadow-xs`}
                      />
                    ))}
                  </>
                )}
              </div>
            );
          })}

        {slide.footerText && (
          <div
            onMouseDown={(e) => e.stopPropagation()}
            onClick={(e) => {
              e.stopPropagation();
              onEditFooter?.();
            }}
            style={{ color: doc.slideNumberConfig?.color || theme.mutedColor }}
            title="Click to edit footer or × to remove"
            className="group/ftr absolute bottom-2.5 left-5 z-20 inline-flex items-center gap-1.5 rounded px-1 py-0.5 text-[10px] opacity-85 hover:opacity-100 hover:bg-black/15 cursor-pointer max-w-[55%] transition-colors"
          >
            <span className="truncate">{slide.footerText}</span>
            {onClearFooter && (
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  onClearFooter();
                }}
                title="Remove footer"
                className="opacity-0 group-hover/ftr:opacity-100 rounded-full p-0.5 hover:bg-black/25 transition-opacity cursor-pointer"
              >
                <X className="h-2.5 w-2.5" />
              </button>
            )}
          </div>
        )}

        {showSlideNum && (
          <div
            style={{
              color: doc.slideNumberConfig?.color || theme.mutedColor,
              fontSize: `${doc.slideNumberConfig?.fontSize || 11}px`,
            }}
            className={`pointer-events-none absolute ${numPosClass} font-mono`}
          >
            {formatSlideNumberLabel(doc, slideIdx)}
          </div>
        )}
      </div>

      {/* Context Menu */}
      {contextMenu && (
        <div
          style={{
            position: 'fixed',
            left: Math.min(window.innerWidth - 220, Math.max(8, contextMenu.x)),
            top: Math.min(window.innerHeight - 360, Math.max(8, contextMenu.y)),
          }}
          onClick={(e) => e.stopPropagation()}
          className="z-50 w-52 rounded-xl border border-[var(--border)] bg-[var(--surface)] p-1.5 shadow-2xl text-xs text-[var(--text)]"
        >
          {contextMenu.elId ? (
            <>
              <button type="button" onClick={() => { onCutElement(); setContextMenu(null); }} className="flex w-full items-center gap-2 rounded-md px-2.5 py-1.5 hover:bg-[var(--accent)] cursor-pointer">
                <Scissors className="h-3.5 w-3.5" /> <span>Cut</span>
              </button>
              <button type="button" onClick={() => { onCopyElement(); setContextMenu(null); }} className="flex w-full items-center gap-2 rounded-md px-2.5 py-1.5 hover:bg-[var(--accent)] cursor-pointer">
                <Copy className="h-3.5 w-3.5" /> <span>Copy</span>
              </button>
              <button type="button" onClick={() => { onDuplicateElement(contextMenu.elId!); setContextMenu(null); }} className="flex w-full items-center gap-2 rounded-md px-2.5 py-1.5 hover:bg-[var(--accent)] cursor-pointer">
                <CopyPlus className="h-3.5 w-3.5 text-[var(--primary)]" /> <span>Duplicate (Ctrl+D)</span>
              </button>
              <div className="my-1 border-t border-[var(--border)]" />
              <button type="button" onClick={() => { onArrangeElement('front'); setContextMenu(null); }} className="flex w-full items-center gap-2 rounded-md px-2.5 py-1.5 hover:bg-[var(--accent)] cursor-pointer">
                <Layers className="h-3.5 w-3.5" /> <span>Bring to Front</span>
              </button>
              <button type="button" onClick={() => { onArrangeElement('back'); setContextMenu(null); }} className="flex w-full items-center gap-2 rounded-md px-2.5 py-1.5 hover:bg-[var(--accent)] cursor-pointer">
                <Layers className="h-3.5 w-3.5" /> <span>Send to Back</span>
              </button>
              <div className="my-1 border-t border-[var(--border)]" />
              <button type="button" onClick={() => { onOpenAnimationTab(); setContextMenu(null); }} className="flex w-full items-center gap-2 rounded-md px-2.5 py-1.5 hover:bg-[var(--accent)] cursor-pointer">
                <Film className="h-3.5 w-3.5 text-amber-500" /> <span>Animate Object...</span>
              </button>
              <button type="button" onClick={() => { onOpenFormatPane(); setContextMenu(null); }} className="flex w-full items-center gap-2 rounded-md px-2.5 py-1.5 hover:bg-[var(--accent)] cursor-pointer">
                <SlidersHorizontal className="h-3.5 w-3.5" /> <span>Format Object...</span>
              </button>
              <button type="button" onClick={() => { onOpenLinkModal(); setContextMenu(null); }} className="flex w-full items-center gap-2 rounded-md px-2.5 py-1.5 hover:bg-[var(--accent)] cursor-pointer">
                <Link2 className="h-3.5 w-3.5 text-blue-600" /> <span>Hyperlink...</span>
              </button>
              <div className="my-1 border-t border-[var(--border)]" />
              <button type="button" onClick={() => { onDeleteElement(contextMenu.elId!); setContextMenu(null); }} className="flex w-full items-center gap-2 rounded-md px-2.5 py-1.5 text-rose-600 hover:bg-rose-50 cursor-pointer">
                <Trash2 className="h-3.5 w-3.5" /> <span>Delete</span>
              </button>
            </>
          ) : (
            <>
              <button type="button" onClick={() => { onInsertTextBoxAt(contextMenu.clickX, contextMenu.clickY); setContextMenu(null); }} className="flex w-full items-center gap-2 rounded-md px-2.5 py-1.5 hover:bg-[var(--accent)] cursor-pointer">
                <Type className="h-3.5 w-3.5 text-[var(--primary)]" /> <span>Insert Text Box Here</span>
              </button>
              <button type="button" onClick={() => { onPasteElement(); setContextMenu(null); }} className="flex w-full items-center gap-2 rounded-md px-2.5 py-1.5 hover:bg-[var(--accent)] cursor-pointer">
                <Plus className="h-3.5 w-3.5" /> <span>Paste Object</span>
              </button>
            </>
          )}
        </div>
      )}
    </div>
  );
}

// Live Scaled Full-Slide Miniature Preview (Left Filmstrip & Slide Sorter)
export const SlideThumbnailPreview = React.memo(function SlideThumbnailPreview({
  doc,
  slide,
  slideIndex,
  hideBackground = false,
  explicitScale,
}: {
  doc: PresentationItem;
  slide: SlidePage;
  slideIndex: number;
  /** Render only the slide content (transparent backdrop) — used for stable-background content pushes. */
  hideBackground?: boolean;
  /** Optional explicit scale provided by parent stage to guarantee zero frame-0 miniature flash. */
  explicitScale?: number;
}) {
  const containerRef = useRef<HTMLDivElement>(null);
  const canonicalW = doc.aspectRatio === '4:3' ? 800 : 960;
  const canonicalH = doc.aspectRatio === '4:3' ? 600 : doc.aspectRatio === '16:10' ? 600 : 540;
  const [measuredScale, setMeasuredScale] = useState(explicitScale ?? 176 / canonicalW);
  const scale = explicitScale !== undefined ? explicitScale : measuredScale;

  React.useLayoutEffect(() => {
    if (explicitScale !== undefined) return;
    const el = containerRef.current;
    if (!el) return;
    const w = el.clientWidth;
    if (w > 10) setMeasuredScale(w / canonicalW);
  }, [canonicalW, explicitScale]);

  useEffect(() => {
    if (explicitScale !== undefined) return;
    const el = containerRef.current;
    if (!el) return;
    const update = () => {
      const w = el.clientWidth;
      if (w > 10) setMeasuredScale(w / canonicalW);
    };
    update();
    if (typeof ResizeObserver !== 'undefined') {
      const ro = new ResizeObserver(update);
      ro.observe(el);
      return () => ro.disconnect();
    }
  }, [canonicalW, explicitScale]);

  const theme = getThemeDefinition(slide.theme || doc.theme);
  const bg = slide.bgGradient || slide.bgColor || theme.bgGradient || theme.bgColor;
  const aspectClass =
    doc.aspectRatio === '4:3' ? 'aspect-[4/3]' : doc.aspectRatio === '16:10' ? 'aspect-[16/10]' : 'aspect-video';
  const showSlideNum = shouldShowSlideNumber(doc, slide, slideIndex);

  return (
    <div
      ref={containerRef}
      style={{ background: hideBackground ? 'transparent' : bg }}
      className={`relative w-full ${aspectClass} overflow-hidden select-none pointer-events-none`}
    >
      <div
        style={{
          width: `${canonicalW}px`,
          height: `${canonicalH}px`,
          transform: `scale(${scale})`,
          transformOrigin: 'top left',
          background: hideBackground ? 'transparent' : bg,
        }}
        className="relative overflow-hidden"
      >
        {!hideBackground && slide.bgImage && (
          <>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={slide.bgImage}
              alt=""
              style={{ objectFit: slide.bgImageFit || 'cover', opacity: slide.bgImageOpacity ?? 1 }}
              className="absolute inset-0 w-full h-full z-0"
            />
            {slide.bgOverlayColor && (
              <div style={{ backgroundColor: slide.bgOverlayColor }} className="absolute inset-0 z-0" />
            )}
            {slide.bgOverlayGradient && (
              <div style={{ background: slide.bgOverlayGradient }} className="absolute inset-0 z-0" />
            )}
          </>
        )}
        {!hideBackground && !slide.bgImage && slide.bgOverlayGradient && (
          <div style={{ background: slide.bgOverlayGradient }} className="absolute inset-0 z-0" />
        )}

        {slide.elements
          .filter((el) => !el.hidden && el.opacity !== 0)
          .map((el) => {
            const boxStyle = getElementBoxStyle(el, theme);
            const vAlignClass =
              el.verticalAlign === 'middle'
                ? 'justify-center'
                : el.verticalAlign === 'bottom'
                ? 'justify-end'
                : 'justify-start';
            return (
              <div
                key={el.id}
                style={{
                  position: 'absolute',
                  left: `${el.x}%`,
                  top: `${el.y}%`,
                  width: `${el.width}%`,
                  height: `${el.height}%`,
                  zIndex: el.zIndex ?? 2,
                  transform: el.rotation ? `rotate(${el.rotation}deg)` : undefined,
                }}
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
                          fontSize: `${el.fontSize || 15}px`,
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
                    style={getClipShapeStyle(el.clipShape, el.borderRadius)}
                    className="w-full h-full overflow-hidden"
                  >
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={el.content}
                      alt={el.imageAlt || ''}
                      style={{
                        objectFit: el.imageFit || 'cover',
                        objectPosition: `${el.imageOffsetX ?? 50}% ${el.imageOffsetY ?? 50}%`,
                        transform: el.imageZoom && el.imageZoom !== 1 ? `scale(${el.imageZoom})` : undefined,
                      }}
                      className="w-full h-full"
                    />
                  </div>
                ) : el.type === 'video' || el.type === 'audio' ? (
                  <SlideMediaVisual el={el} theme={theme} mode="thumbnail" />
                ) : el.type === 'card' ? (
                  <SlideCardVisual el={el} theme={theme} />
                ) : el.type === 'table' && el.tableData ? (
                  <div
                    style={{
                      borderColor: el.tableData.borderColor || theme.tableBorder,
                      borderRadius: `${el.borderRadius ?? 10}px`,
                    }}
                    className="w-full h-full border overflow-hidden"
                  >
                    <table
                      style={{
                        backgroundColor: el.tableData.rowBg || theme.tableRowBg,
                        color: el.tableData.textColor || theme.tableText,
                      }}
                      className="w-full h-full border-collapse text-xs"
                    >
                      <tbody>
                        {el.tableData.rows.slice(0, 6).map((row, rIdx) => (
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
                                  className={`border px-1.5 py-1 truncate ${isHdr ? 'font-bold' : ''}`}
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
                    className="w-full h-full border overflow-hidden"
                  >
                    <SlideChartVisual chart={el.chartData} theme={theme} />
                  </div>
                ) : el.type === 'equation' ? (
                  <SlideEquationVisual
                    latex={el.content}
                    color={boxStyle.color as string}
                    fontSize={el.fontSize || 26}
                  />
                ) : (
                  <div
                    style={boxStyle}
                    className={`w-full h-full flex flex-col ${vAlignClass} px-2.5 py-1.5 whitespace-pre-wrap overflow-hidden`}
                  >
                    {el.type === 'code' ? (
                      <pre className="w-full h-full rounded-lg bg-[#111827] text-emerald-300 font-mono text-xs p-2.5 overflow-hidden">
                        {el.content}
                      </pre>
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
            className="absolute bottom-2.5 left-5 z-20 text-[10px] opacity-85 truncate max-w-[55%]"
          >
            {slide.footerText}
          </div>
        )}

        {showSlideNum && (
          <div
            style={{
              color: doc.slideNumberConfig?.color || theme.mutedColor,
              fontSize: `${doc.slideNumberConfig?.fontSize || 11}px`,
            }}
            className="absolute bottom-2 right-3.5 z-20 font-mono"
          >
            {formatSlideNumberLabel(doc, slideIndex)}
          </div>
        )}
      </div>
    </div>
  );
});

// Slide Sorter View (MS PowerPoint Grid View)
export function SlideSorterGrid({
  doc,
  activeSlideIndex,
  onSelectSlide,
  onOpenNormalView,
  onMoveSlide,
  onDuplicateSlide,
  onDeleteSlide,
}: {
  doc: PresentationItem;
  activeSlideIndex: number;
  onSelectSlide: (idx: number) => void;
  onOpenNormalView: (idx: number) => void;
  onMoveSlide: (from: number, to: number) => void;
  onDuplicateSlide: (idx: number) => void;
  onDeleteSlide: (idx: number) => void;
}) {
  return (
    <div className="flex-1 overflow-y-auto p-6 bg-[var(--background)]">
      <div className="max-w-6xl mx-auto grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
        {doc.slides.map((s, idx) => {
          const isCur = idx === activeSlideIndex;
          return (
            <div
              key={s.id}
              onClick={() => onSelectSlide(idx)}
              onDoubleClick={() => onOpenNormalView(idx)}
              className={`group rounded-xl border-2 bg-[var(--surface)] p-2.5 transition-all cursor-pointer shadow-xs ${
                isCur ? 'border-[var(--primary)] ring-2 ring-[var(--primary)]/25' : 'border-[var(--border)] hover:border-[var(--primary)]/60'
              }`}
            >
              <div className="relative rounded-lg border border-[var(--border-subtle)] overflow-hidden">
                <SlideThumbnailPreview doc={doc} slide={s} slideIndex={idx} />
                {s.hidden && (
                  <span className="absolute right-1.5 top-1.5 z-20 rounded bg-amber-500 px-1.5 py-0.5 text-[9px] font-bold text-white">
                    Hidden
                  </span>
                )}
              </div>
              <div className="mt-2 flex items-center justify-between text-[11px]">
                <span className="font-mono font-bold text-[var(--text-muted)]">
                  {idx + 1}. {s.title.slice(0, 18)}
                </span>
                <div className="flex items-center gap-0.5 opacity-0 group-hover:opacity-100 transition-opacity">
                  <button type="button" disabled={idx === 0} onClick={(e) => { e.stopPropagation(); onMoveSlide(idx, idx - 1); }} className="rounded p-1 hover:bg-[var(--accent)] disabled:opacity-30 cursor-pointer" title="Move Earlier">
                    <ArrowUp className="h-3 w-3" />
                  </button>
                  <button type="button" disabled={idx === doc.slides.length - 1} onClick={(e) => { e.stopPropagation(); onMoveSlide(idx, idx + 1); }} className="rounded p-1 hover:bg-[var(--accent)] disabled:opacity-30 cursor-pointer" title="Move Later">
                    <ArrowDown className="h-3 w-3" />
                  </button>
                  <button type="button" onClick={(e) => { e.stopPropagation(); onDuplicateSlide(idx); }} className="rounded p-1 hover:bg-[var(--accent)] cursor-pointer" title="Duplicate">
                    <Copy className="h-3 w-3" />
                  </button>
                  <button type="button" disabled={doc.slides.length <= 1} onClick={(e) => { e.stopPropagation(); onDeleteSlide(idx); }} className="rounded p-1 text-rose-600 hover:bg-rose-50 disabled:opacity-30 cursor-pointer" title="Delete">
                    <Trash2 className="h-3 w-3" />
                  </button>
                </div>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

// MS PowerPoint Animation Pane Sidebar
export function AnimationPaneSidebar({
  slide,
  selectedElementId,
  onSelectElement,
  onUpdateAnimation,
  onRemoveAnimation,
  onPlayPreview,
  onClose,
}: {
  slide: SlidePage;
  selectedElementId: string | null;
  onSelectElement: (id: string) => void;
  onUpdateAnimation: (elId: string, patch: Partial<SlideAnimationConfig>) => void;
  onRemoveAnimation: (elId: string) => void;
  onPlayPreview: () => void;
  onClose: () => void;
}) {
  const animated = slide.elements
    .filter((e) => Boolean(e.animation))
    .sort((a, b) => (a.animation!.order || 0) - (b.animation!.order || 0));

  const catBadge: Record<string, string> = {
    entrance: 'bg-emerald-500',
    emphasis: 'bg-amber-500',
    exit: 'bg-rose-500',
    motion: 'bg-blue-500',
  };

  return (
    <div className="w-64 border-l border-[var(--border)] bg-[var(--surface)] flex flex-col shrink-0 text-xs text-[var(--text)] select-none">
      <div className="flex items-center justify-between border-b border-[var(--border)] px-3 py-2.5 font-semibold">
        <div className="flex items-center gap-1.5">
          <Film className="h-3.5 w-3.5 text-[var(--primary)]" />
          <span>Animation Pane</span>
        </div>
        <div className="flex items-center gap-1">
          <button type="button" onClick={onPlayPreview} className="rounded bg-[var(--primary-light)] px-2 py-0.5 text-[11px] font-semibold text-[var(--primary)] hover:opacity-90 cursor-pointer flex items-center gap-1">
            <Play className="h-2.5 w-2.5 fill-current" /> Play
          </button>
          <button type="button" onClick={onClose} className="rounded p-1 hover:bg-[var(--accent)] cursor-pointer"><X className="h-3.5 w-3.5" /></button>
        </div>
      </div>

      <div className="flex-1 overflow-y-auto p-2 space-y-1.5">
        {animated.length === 0 ? (
          <div className="rounded-lg border border-dashed border-[var(--border)] p-4 text-center text-[11px] text-[var(--text-muted)]">
            No animations on this slide yet. Select an object and choose an effect in the <strong>Animations</strong> tab.
          </div>
        ) : (
          animated.map((el) => {
            const anim = el.animation!;
            const info = SLIDE_ANIMATION_CATALOG.find((c) => c.id === anim.effect);
            const isSel = selectedElementId === el.id;
            return (
              <div
                key={el.id}
                onClick={() => onSelectElement(el.id)}
                className={`rounded-lg border p-2 cursor-pointer transition-colors ${
                  isSel ? 'border-[var(--primary)] bg-[var(--primary-light)]/50' : 'border-[var(--border)] bg-[var(--surface-elevated)] hover:bg-[var(--accent)]'
                }`}
              >
                <div className="flex items-center justify-between gap-1.5">
                  <div className="flex items-center gap-1.5 min-w-0">
                    <span className={`flex h-4 w-4 items-center justify-center rounded-full text-[9px] font-bold text-white shrink-0 ${catBadge[anim.category] || 'bg-emerald-500'}`}>
                      {anim.order}
                    </span>
                    <span className="font-semibold truncate">{info?.name || anim.effect}</span>
                  </div>
                  <button
                    type="button"
                    onClick={(e) => { e.stopPropagation(); onRemoveAnimation(el.id); }}
                    className="rounded p-0.5 text-[var(--text-muted)] hover:text-rose-600 cursor-pointer"
                    title="Remove animation"
                  >
                    <Trash2 className="h-3 w-3" />
                  </button>
                </div>
                <div className="mt-1 truncate text-[10px] text-[var(--text-muted)]">
                  Object: {el.content ? el.content.slice(0, 28) : `${el.type} (${el.shapeKind || el.id})`}
                </div>
                <div className="mt-1.5 flex items-center justify-between gap-1 text-[10px]">
                  <span className="rounded bg-[var(--surface)] border border-[var(--border)] px-1.5 py-0.5 font-mono">
                    {anim.trigger.replace('_', ' ')} • {(anim.durationMs / 1000).toFixed(2)}s
                  </span>
                  <div className="flex gap-0.5">
                    <button
                      type="button"
                      onClick={(e) => { e.stopPropagation(); onUpdateAnimation(el.id, { order: Math.max(1, anim.order - 1) }); }}
                      className="rounded border border-[var(--border)] p-0.5 hover:bg-[var(--accent)] cursor-pointer"
                      title="Move Earlier"
                    >
                      <ArrowUp className="h-2.5 w-2.5" />
                    </button>
                    <button
                      type="button"
                      onClick={(e) => { e.stopPropagation(); onUpdateAnimation(el.id, { order: anim.order + 1 }); }}
                      className="rounded border border-[var(--border)] p-0.5 hover:bg-[var(--accent)] cursor-pointer"
                      title="Move Later"
                    >
                      <ArrowDown className="h-2.5 w-2.5" />
                    </button>
                  </div>
                </div>
              </div>
            );
          })
        )}
      </div>
    </div>
  );
}

// Right Format Object Sidebar
export function FormatObjectSidebar({
  element,
  onUpdate,
  onClose,
}: {
  element?: SlideElement;
  onUpdate: (patch: Partial<SlideElement>) => void;
  onClose: () => void;
}) {
  return (
    <div className="w-64 border-l border-[var(--border)] bg-[var(--surface)] flex flex-col shrink-0 text-xs text-[var(--text)] select-none">
      <div className="flex items-center justify-between border-b border-[var(--border)] px-3 py-2.5 font-semibold">
        <div className="flex items-center gap-1.5">
          <SlidersHorizontal className="h-3.5 w-3.5 text-[var(--primary)]" />
          <span>Format Object</span>
        </div>
        <button type="button" onClick={onClose} className="rounded p-1 hover:bg-[var(--accent)] cursor-pointer"><X className="h-3.5 w-3.5" /></button>
      </div>

      {!element ? (
        <div className="p-4 text-[11px] text-[var(--text-muted)] text-center">
          Select any text box, shape, image, chart, or table on the slide to customize geometry, rotation, borders, shadows, and opacity.
        </div>
      ) : (
        <div className="flex-1 overflow-y-auto p-3 space-y-3">
          <div className="grid grid-cols-2 gap-2">
            <label className="space-y-1">
              <span className="text-[10px] text-[var(--text-muted)]">X (%)</span>
              <input type="number" value={Math.round(element.x)} onChange={(e) => onUpdate({ x: Number(e.target.value) })} className="w-full rounded border border-[var(--border)] bg-[var(--background)] px-2 py-1 font-mono outline-none" />
            </label>
            <label className="space-y-1">
              <span className="text-[10px] text-[var(--text-muted)]">Y (%)</span>
              <input type="number" value={Math.round(element.y)} onChange={(e) => onUpdate({ y: Number(e.target.value) })} className="w-full rounded border border-[var(--border)] bg-[var(--background)] px-2 py-1 font-mono outline-none" />
            </label>
            <label className="space-y-1">
              <span className="text-[10px] text-[var(--text-muted)]">Width (%)</span>
              <input type="number" min={4} max={100} value={Math.round(element.width)} onChange={(e) => onUpdate({ width: Number(e.target.value) })} className="w-full rounded border border-[var(--border)] bg-[var(--background)] px-2 py-1 font-mono outline-none" />
            </label>
            <label className="space-y-1">
              <span className="text-[10px] text-[var(--text-muted)]">Height (%)</span>
              <input type="number" min={4} max={100} value={Math.round(element.height)} onChange={(e) => onUpdate({ height: Number(e.target.value) })} className="w-full rounded border border-[var(--border)] bg-[var(--background)] px-2 py-1 font-mono outline-none" />
            </label>
          </div>

          <label className="block space-y-1">
            <div className="flex justify-between text-[10px] text-[var(--text-muted)]">
              <span>Rotation</span>
              <span className="font-mono">{element.rotation || 0}°</span>
            </div>
            <input type="range" min={-180} max={180} value={element.rotation || 0} onChange={(e) => onUpdate({ rotation: Number(e.target.value) })} className="w-full accent-[var(--primary)]" />
          </label>

          <label className="block space-y-1">
            <div className="flex justify-between text-[10px] text-[var(--text-muted)]">
              <span>Opacity</span>
              <span className="font-mono">{Math.round((element.opacity ?? 1) * 100)}%</span>
            </div>
            <input type="range" min={10} max={100} value={Math.round((element.opacity ?? 1) * 100)} onChange={(e) => onUpdate({ opacity: Number(e.target.value) / 100 })} className="w-full accent-[var(--primary)]" />
          </label>

          <div className="grid grid-cols-2 gap-2">
            <label className="space-y-1">
              <span className="text-[10px] text-[var(--text-muted)]">Corner Radius (px)</span>
              <input type="number" min={0} max={60} value={element.borderRadius || 0} onChange={(e) => onUpdate({ borderRadius: Number(e.target.value) })} className="w-full rounded border border-[var(--border)] bg-[var(--background)] px-2 py-1 font-mono outline-none" />
            </label>
            <label className="space-y-1">
              <span className="text-[10px] text-[var(--text-muted)]">Border Width (px)</span>
              <input type="number" min={0} max={12} value={element.borderWidth || 0} onChange={(e) => onUpdate({ borderWidth: Number(e.target.value), borderColor: element.borderColor || '#245C45' })} className="w-full rounded border border-[var(--border)] bg-[var(--background)] px-2 py-1 font-mono outline-none" />
            </label>
          </div>

          <div className="space-y-1">
            <span className="text-[10px] text-[var(--text-muted)] block">Drop Shadow</span>
            <Select
              value={element.shadow || 'none'}
              onChange={(val) => onUpdate({ shadow: val as SlideElement['shadow'] })}
              size="xs"
              options={[
                { value: 'none', label: 'None' },
                { value: 'sm', label: 'Soft Subtle' },
                { value: 'md', label: 'Medium Lift' },
                { value: 'lg', label: 'Deep Card' },
                { value: 'glow', label: 'Theme Accent Glow' },
              ]}
            />
          </div>

          <label className="block space-y-1">
            <span className="text-[10px] text-[var(--text-muted)]">Vertical Align</span>
            <div className="grid grid-cols-3 gap-1">
              {(['top', 'middle', 'bottom'] as const).map((va) => (
                <button
                  key={va}
                  type="button"
                  onClick={() => onUpdate({ verticalAlign: va })}
                  className={`rounded border py-1 capitalize cursor-pointer ${
                    (element.verticalAlign || 'top') === va ? 'border-[var(--primary)] bg-[var(--primary-light)] text-[var(--primary)] font-semibold' : 'border-[var(--border)] hover:bg-[var(--accent)]'
                  }`}
                >
                  {va}
                </button>
              ))}
            </div>
          </label>

          {element.type === 'image' && (
            <div className="space-y-2.5 pt-2 border-t border-[var(--border)]">
              <div className="text-[10px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">Image Mask & Crop</div>
              <div className="space-y-1">
                <span className="text-[10px] text-[var(--text-muted)] block">Shape Mask</span>
                <Select
                  value={element.clipShape || 'none'}
                  onChange={(val) => onUpdate({ clipShape: val as SlideElement['clipShape'] })}
                  size="xs"
                  options={[
                    { value: 'none', label: 'None (Rectangle)' },
                    { value: 'rounded', label: 'Rounded Card' },
                    { value: 'circle', label: 'Circle / Ellipse' },
                    { value: 'pill', label: 'Pill / Capsule' },
                    { value: 'arch', label: 'Arch Frame' },
                    { value: 'hexagon', label: 'Hexagon' },
                    { value: 'diamond', label: 'Diamond' },
                    { value: 'slant_right', label: 'Slant Right' },
                    { value: 'slant_left', label: 'Slant Left' },
                  ]}
                />
              </div>
              <label className="block space-y-1">
                <div className="flex justify-between text-[10px] text-[var(--text-muted)]">
                  <span>Photo Zoom</span>
                  <span className="font-mono">{Math.round((element.imageZoom ?? 1) * 100)}%</span>
                </div>
                <input
                  type="range"
                  min={100}
                  max={220}
                  value={Math.round((element.imageZoom ?? 1) * 100)}
                  onChange={(e) => onUpdate({ imageZoom: Number(e.target.value) / 100 })}
                  className="w-full accent-[var(--primary)]"
                />
              </label>
            </div>
          )}

          {(element.type === 'video' || element.type === 'audio') && element.mediaData && (
            <div className="space-y-2 pt-2 border-t border-[var(--border)]">
              <div className="text-[10px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">Media Playback</div>
              <label className="flex items-center gap-2 cursor-pointer text-[11px]">
                <input
                  type="checkbox"
                  checked={Boolean(element.mediaData.autoplay)}
                  onChange={(e) => onUpdate({ mediaData: { ...element.mediaData!, autoplay: e.target.checked } })}
                  className="accent-[var(--primary)]"
                />
                <span>Start Automatically in Show</span>
              </label>
              <label className="flex items-center gap-2 cursor-pointer text-[11px]">
                <input
                  type="checkbox"
                  checked={Boolean(element.mediaData.loop)}
                  onChange={(e) => onUpdate({ mediaData: { ...element.mediaData!, loop: e.target.checked } })}
                  className="accent-[var(--primary)]"
                />
                <span>Loop until Stopped</span>
              </label>
              <label className="flex items-center gap-2 cursor-pointer text-[11px]">
                <input
                  type="checkbox"
                  checked={Boolean(element.mediaData.muted)}
                  onChange={(e) => onUpdate({ mediaData: { ...element.mediaData!, muted: e.target.checked } })}
                  className="accent-[var(--primary)]"
                />
                <span>Mute Audio</span>
              </label>
              {element.type === 'audio' && (
                <>
                  <label className="flex items-center gap-2 cursor-pointer text-[11px]">
                    <input
                      type="checkbox"
                      checked={Boolean(element.mediaData.playAcrossSlides)}
                      onChange={(e) => onUpdate({ mediaData: { ...element.mediaData!, playAcrossSlides: e.target.checked } })}
                      className="accent-[var(--primary)]"
                    />
                    <span>Play Across Slides</span>
                  </label>
                  <label className="flex items-center gap-2 cursor-pointer text-[11px]">
                    <input
                      type="checkbox"
                      checked={Boolean(element.mediaData.hideDuringShow)}
                      onChange={(e) => onUpdate({ mediaData: { ...element.mediaData!, hideDuringShow: e.target.checked } })}
                      className="accent-[var(--primary)]"
                    />
                    <span>Hide During Show</span>
                  </label>
                </>
              )}
            </div>
          )}

          <label className="block space-y-1 pt-2 border-t border-[var(--border)]">
            <span className="text-[10px] text-[var(--text-muted)]">Morph Pairing ID (Optional)</span>
            <input
              type="text"
              value={element.morphId || ''}
              placeholder="e.g. hero-wheel"
              onChange={(e) => onUpdate({ morphId: e.target.value.trim() || undefined })}
              className="w-full rounded border border-[var(--border)] bg-[var(--background)] px-2 py-1 font-mono text-[11px] outline-none"
            />
          </label>
        </div>
      )}
    </div>
  );
}

