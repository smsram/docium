'use client';

import React, { useState } from 'react';
import { Move, Trash2 } from 'lucide-react';
import { SheetFloatingElement } from '@/lib/types';

interface SheetFloatingElementCardProps {
  element: SheetFloatingElement;
  onUpdate: (patch: Partial<SheetFloatingElement>) => void;
  onDelete: () => void;
}

export function SheetFloatingElementCard({
  element,
  onUpdate,
  onDelete,
}: SheetFloatingElementCardProps) {
  const [dragging, setDragging] = useState(false);

  const x = element.x ?? 420;
  const y = element.y ?? 60;
  const width = element.width ?? 280;
  const height = element.height ?? 140;

  const handleDragStart = (e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setDragging(true);
    const startX = e.clientX;
    const startY = e.clientY;
    const origX = x;
    const origY = y;

    const onMove = (ev: MouseEvent) => {
      onUpdate({
        x: Math.max(0, Math.round(origX + (ev.clientX - startX))),
        y: Math.max(0, Math.round(origY + (ev.clientY - startY))),
      });
    };
    const onUp = () => {
      setDragging(false);
      window.removeEventListener('mousemove', onMove);
      window.removeEventListener('mouseup', onUp);
    };
    window.addEventListener('mousemove', onMove);
    window.addEventListener('mouseup', onUp);
  };

  const handleResizeStart = (e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    const startX = e.clientX;
    const startY = e.clientY;
    const origW = width;
    const origH = height;

    const onMove = (ev: MouseEvent) => {
      onUpdate({
        width: Math.max(80, Math.min(1400, Math.round(origW + (ev.clientX - startX)))),
        height: Math.max(40, Math.min(900, Math.round(origH + (ev.clientY - startY)))),
      });
    };
    const onUp = () => {
      window.removeEventListener('mousemove', onMove);
      window.removeEventListener('mouseup', onUp);
    };
    window.addEventListener('mousemove', onMove);
    window.addEventListener('mouseup', onUp);
  };

  const shape = element.shape || 'rounded';
  const defaultBg =
    element.kind === 'kpi_card'
      ? '#0F172A'
      : element.kind === 'callout'
        ? '#ECFDF5'
        : element.kind === 'shape'
          ? '#10B981'
          : 'var(--surface)';
  const defaultColor =
    element.kind === 'kpi_card' || element.kind === 'shape'
      ? '#FFFFFF'
      : element.kind === 'callout'
        ? '#065F46'
        : 'var(--text)';
  const defaultBorder =
    element.kind === 'callout'
      ? '#6EE7B7'
      : element.kind === 'kpi_card'
        ? '#1E293B'
        : 'var(--border)';

  const bg = element.bg ?? defaultBg;
  const color = element.color ?? defaultColor;
  const borderColor = element.borderColor ?? defaultBorder;
  const borderWidth = element.borderWidth ?? (element.kind === 'shape' && !element.borderColor ? 0 : 1);
  const borderRadius =
    element.borderRadius ??
    (shape === 'circle' || shape === 'pill'
      ? 9999
      : shape === 'rectangle'
        ? 4
        : 12);

  const clipPath =
    shape === 'diamond'
      ? 'polygon(50% 0%, 100% 50%, 50% 100%, 0% 50%)'
      : shape === 'arrow_right'
        ? 'polygon(0% 22%, 68% 22%, 68% 0%, 100% 50%, 68% 100%, 68% 78%, 0% 78%)'
        : undefined;

  return (
    <div
      data-sheet-floating-card="true"
      data-sheet-floating-kind={element.kind}
      data-sheet-floating-title={element.title || element.text || element.alt || element.kind}
      onClick={(e) => e.stopPropagation()}
      onMouseDown={handleDragStart}
      style={{
        left: `${x}px`,
        top: `${y}px`,
        width: `${width}px`,
        height: `${height}px`,
        zIndex: element.zIndex ?? 32,
        opacity: element.opacity ?? 1,
      }}
      className={`group absolute select-none cursor-move transition-shadow ${
        dragging ? 'ring-2 ring-[var(--primary)]/50' : ''
      }`}
    >
      <div
        style={{
          backgroundColor: element.kind === 'image' ? (element.bg || 'var(--surface)') : bg,
          color,
          borderColor,
          borderWidth: `${borderWidth}px`,
          borderStyle: borderWidth > 0 ? 'solid' : 'none',
          borderRadius: clipPath ? 0 : `${borderRadius}px`,
          clipPath,
          textAlign: element.align || (element.kind === 'shape' ? 'center' : 'left'),
        }}
        className="relative h-full w-full overflow-hidden shadow-lg flex flex-col justify-between"
      >
        {element.kind === 'image' && element.src ? (
          <div className="relative h-full w-full flex flex-col">
            <img
              src={element.src}
              alt={element.alt || element.title || 'Floating sheet image'}
              draggable={false}
              style={{ objectFit: element.fit === 'cover' ? 'cover' : 'contain' }}
              className="h-full w-full flex-1 min-h-0 pointer-events-none"
            />
            {(element.title || element.subtitle) && (
              <div className="px-2.5 py-1 bg-black/55 text-white text-[11px] truncate">
                {element.title || element.subtitle}
              </div>
            )}
          </div>
        ) : element.kind === 'kpi_card' ? (
          <div className="h-full w-full p-3.5 flex flex-col justify-between">
            <div className="flex items-start justify-between gap-2">
              <span className="text-[11px] font-medium uppercase tracking-wider opacity-75 truncate">
                {element.subtitle || 'KPI Metric'}
              </span>
              <Move className="h-3 w-3 opacity-0 group-hover:opacity-60 transition-opacity shrink-0" />
            </div>
            <div
              style={{ fontSize: `${element.fontSize || 24}px` }}
              className="font-bold tracking-tight leading-tight truncate"
            >
              {element.title || '—'}
            </div>
            {element.text && (
              <div className="text-[11px] opacity-80 truncate">{element.text}</div>
            )}
          </div>
        ) : element.kind === 'shape' ? (
          <div className="h-full w-full px-4 py-2 flex items-center justify-center">
            <span
              style={{ fontSize: `${element.fontSize || 13}px` }}
              className={`${element.bold !== false ? 'font-semibold' : 'font-normal'} leading-snug break-words`}
            >
              {element.title || element.text || ''}
            </span>
          </div>
        ) : (
          <div className="h-full w-full p-3 flex flex-col gap-1 overflow-hidden">
            {(element.title || element.subtitle) && (
              <div className="flex items-center justify-between gap-2 shrink-0">
                <div className="font-semibold text-xs leading-snug truncate">
                  {element.title}
                </div>
                {element.subtitle && (
                  <span className="text-[10px] font-medium opacity-75 shrink-0">
                    {element.subtitle}
                  </span>
                )}
              </div>
            )}
            {element.text && (
              <div
                style={{ fontSize: `${element.fontSize || 12}px` }}
                className={`${element.bold ? 'font-semibold' : 'font-normal'} leading-relaxed whitespace-pre-wrap overflow-y-auto`}
              >
                {element.text}
              </div>
            )}
          </div>
        )}
      </div>

      {/* Hover Delete + Resize Controls */}
      <button
        type="button"
        onMouseDown={(e) => e.stopPropagation()}
        onClick={(e) => {
          e.stopPropagation();
          onDelete();
        }}
        title="Delete floating element"
        className="opacity-0 group-hover:opacity-100 transition-opacity absolute -top-2 -right-2 h-5 w-5 rounded-full border border-[var(--border)] bg-[var(--surface)] text-[var(--text-muted)] hover:bg-rose-50 hover:text-rose-600 shadow flex items-center justify-center cursor-pointer z-10"
      >
        <Trash2 className="h-3 w-3" />
      </button>

      <div
        onMouseDown={handleResizeStart}
        title="Drag to resize element"
        className="opacity-0 group-hover:opacity-80 hover:!opacity-100 transition-opacity absolute bottom-0.5 right-0.5 h-3.5 w-3.5 cursor-nwse-resize"
        style={{
          background: 'linear-gradient(135deg, transparent 50%, var(--primary) 50%)',
        }}
      />
    </div>
  );
}
