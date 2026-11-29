'use client';

import React, { useEffect, useRef, useState } from 'react';
import {
  PresentationItem,
  SlideAnimationConfig,
  SlideElement,
  SlidePage,
} from '@/lib/types';
import {
  formatSlideNumberLabel,
  getAnimationCssProps,
  getThemeDefinition,
  shouldShowSlideNumber,
  SLIDE_ANIMATION_CATALOG,
} from '@/lib/slides/slideCatalog';
import {
  formatSlideListContent,
  getElementBoxStyle,
  SlideChartVisual,
  SlideEquationVisual,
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
}

export function SlideCanvasStage({
  doc,
  slide,
  selectedElementId,
  editingElementId,
  zoomLevel,
  showGridlines,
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
      let nextX = Math.max(-10, Math.min(96, Math.round((origX + dxPct) * 10) / 10));
      let nextY = Math.max(-10, Math.min(96, Math.round((origY + dyPct) * 10) / 10));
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
      className="flex-1 overflow-auto bg-[var(--background)] p-6 sm:p-10 flex items-center justify-center relative"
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
        className={`relative ${aspectClass} shrink-0 rounded-xl border border-[var(--border)] shadow-2xl overflow-hidden select-none ${stageTransClass}`}
      >
        {/* Optional Slide Background Picture Layer */}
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
          </>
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

        {/* Slide Elements */}
        {slide.elements
          .filter((el) => !el.hidden)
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
                  if (el.type !== 'image' && el.type !== 'chart' && el.type !== 'table') {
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
                {/* Animation Order Badge */}
                {el.animation && (
                  <span
                    title={`Animation #${el.animation.order}: ${el.animation.effect}`}
                    className="pointer-events-none absolute -top-2.5 -left-2.5 z-30 flex h-5 min-w-5 items-center justify-center rounded-full bg-amber-500 px-1 text-[10px] font-bold text-white shadow-sm"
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
                  /* eslint-disable-next-line @next/next/no-img-element */
                  <img
                    src={el.content}
                    alt={el.imageAlt || 'Slide media'}
                    style={{
                      borderRadius: el.borderRadius ? `${el.borderRadius}px` : undefined,
                      objectFit: el.imageFit || 'contain',
                    }}
                    className="w-full h-full pointer-events-none"
                  />
                ) : el.type === 'table' && el.tableData ? (
                  <table
                    onMouseDown={(e) => e.stopPropagation()}
                    className="w-full h-full border-collapse text-xs bg-white text-[#171C19] rounded overflow-hidden shadow-xs"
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
                                    ? el.tableData?.accentColor || theme.accentColor
                                    : rIdx % 2 === 1
                                    ? '#F8FAF8'
                                    : '#FFFFFF',
                                  color: isHdr ? '#FFFFFF' : '#171C19',
                                }}
                                className="border border-slate-300 p-0.5"
                              >
                                <input
                                  value={cell}
                                  onChange={(e) => {
                                    const nextRows = el.tableData!.rows.map((r, ri) =>
                                      ri === rIdx ? r.map((v, ci) => (ci === cIdx ? e.target.value : v)) : r
                                    );
                                    onUpdateElement(el.id, { tableData: { ...el.tableData!, rows: nextRows } });
                                  }}
                                  className={`w-full bg-transparent px-1.5 py-0.5 text-[11px] outline-none ${isHdr ? 'font-bold text-white' : ''}`}
                                />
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
            style={{ color: doc.slideNumberConfig?.color || theme.mutedColor }}
            className="pointer-events-none absolute bottom-2 left-3.5 text-[10px] opacity-85 truncate max-w-[55%]"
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
          const theme = getThemeDefinition(s.theme || doc.theme);
          const bg = s.bgGradient || s.bgColor || theme.bgGradient || theme.bgColor;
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
              <div style={{ background: bg }} className="relative aspect-video rounded-lg border border-[var(--border-subtle)] overflow-hidden p-3 flex flex-col justify-center">
                <div style={{ color: theme.titleColor }} className="text-xs font-bold truncate text-center">
                  {s.elements.find((e) => e.type === 'title')?.content || s.title}
                </div>
                {s.hidden && (
                  <span className="absolute right-1.5 top-1.5 rounded bg-amber-500 px-1.5 py-0.5 text-[9px] font-bold text-white">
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

          <label className="block space-y-1">
            <span className="text-[10px] text-[var(--text-muted)]">Drop Shadow</span>
            <select
              value={element.shadow || 'none'}
              onChange={(e) => onUpdate({ shadow: e.target.value as SlideElement['shadow'] })}
              className="w-full rounded border border-[var(--border)] bg-[var(--background)] px-2 py-1.5 outline-none"
            >
              <option value="none">None</option>
              <option value="sm">Soft Subtle</option>
              <option value="md">Medium Lift</option>
              <option value="lg">Deep Card</option>
              <option value="glow">Theme Accent Glow</option>
            </select>
          </label>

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
        </div>
      )}
    </div>
  );
}

