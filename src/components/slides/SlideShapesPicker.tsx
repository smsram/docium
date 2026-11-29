'use client';

import React from 'react';
import { SlideShapeKind } from '@/lib/types';
import { SLIDE_SHAPE_CATEGORIES } from '@/lib/slides/slideCatalog';
import { SlideShapeSvg } from './SlideElementView';
import { Shapes } from 'lucide-react';

interface SlideShapesPickerProps {
  onSelectShape: (kind: SlideShapeKind) => void;
  onClose: () => void;
}

export function SlideShapesPicker({ onSelectShape, onClose }: SlideShapesPickerProps) {
  return (
    <div className="w-80 max-h-[420px] overflow-y-auto rounded-xl border border-[var(--border)] bg-[var(--surface)] p-3 shadow-2xl z-[110] text-xs select-none">
      <div className="flex items-center justify-between pb-2 mb-2 border-b border-[var(--border)]">
        <div className="flex items-center gap-1.5 font-semibold text-[var(--text)]">
          <Shapes className="h-4 w-4 text-[var(--primary)]" />
          <span>Insert MS Office Shape</span>
        </div>
        <button
          type="button"
          onClick={onClose}
          className="text-[10px] text-[var(--text-muted)] hover:text-[var(--text)] cursor-pointer"
        >
          Close
        </button>
      </div>

      <p className="text-[10px] text-[var(--text-muted)] mb-2.5">
        Click any shape to place it on the slide. Drag edges to resize or double-click to edit text inside.
      </p>

      <div className="space-y-3">
        {SLIDE_SHAPE_CATEGORIES.map((cat) => (
          <div key={cat.category}>
            <span className="text-[10px] font-semibold uppercase tracking-wider text-[var(--text-muted)] block mb-1.5">
              {cat.category}
            </span>
            <div className="grid grid-cols-4 gap-1.5">
              {cat.shapes.map((s) => (
                <button
                  key={s.kind}
                  type="button"
                  onClick={() => {
                    onSelectShape(s.kind);
                    onClose();
                  }}
                  title={s.label}
                  className="flex flex-col items-center justify-center rounded-lg border border-transparent p-1.5 hover:border-[var(--border)] hover:bg-[var(--accent)] transition-colors cursor-pointer"
                >
                  <div className="w-8 h-6 flex items-center justify-center">
                    <SlideShapeSvg kind={s.kind} fill="#EAF2ED" stroke="#245C45" strokeWidth={3} />
                  </div>
                  <span className="mt-1 text-[9px] text-[var(--text-muted)] truncate w-full text-center">
                    {s.label}
                  </span>
                </button>
              ))}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

