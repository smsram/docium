'use client';

import React, { useMemo } from 'react';
import { SlideChartData, SlideElement, SlideShapeKind } from '@/lib/types';
import type { SlideThemeDefinition } from '@/lib/slides/slideCatalog';
import { resolveFontFamilyValue } from '@/lib/editor/fontCatalog';
import { renderLatexToHtml } from '@/components/editor/extensions/EquationNode';

export function SlideShapeSvg({
  kind = 'rectangle',
  fill,
  stroke,
  strokeWidth = 0,
}: {
  kind?: SlideShapeKind;
  fill: string;
  stroke?: string;
  strokeWidth?: number;
}) {
  const isLineKind =
    kind === 'line' ||
    kind === 'line_arrow' ||
    kind === 'line_left_arrow' ||
    kind === 'line_double_arrow' ||
    kind === 'connector';
  const sw = strokeWidth || (isLineKind ? 4 : 0);
  const sc = stroke || (isLineKind ? fill : 'transparent');
  const lineClr = stroke && stroke !== 'transparent' ? stroke : fill;

  const renderShape = () => {
    switch (kind) {
      case 'ellipse':
        return <ellipse cx="50" cy="50" rx="48" ry="48" fill={fill} stroke={sc} strokeWidth={sw} />;
      case 'rounded_rect':
      case 'badge':
        return <rect x="2" y="2" width="96" height="96" rx={kind === 'badge' ? 46 : 14} fill={fill} stroke={sc} strokeWidth={sw} />;
      case 'terminator':
        return <rect x="2" y="8" width="96" height="84" rx="42" ry="42" fill={fill} stroke={sc} strokeWidth={sw} />;
      case 'process':
        return <rect x="2" y="6" width="96" height="88" fill={fill} stroke={sc} strokeWidth={sw} />;
      case 'triangle':
        return <polygon points="50,3 97,95 3,95" fill={fill} stroke={sc} strokeWidth={sw} />;
      case 'right_triangle':
        return <polygon points="4,4 96,96 4,96" fill={fill} stroke={sc} strokeWidth={sw} />;
      case 'diamond':
      case 'decision':
        return <polygon points="50,2 98,50 50,98 2,50" fill={fill} stroke={sc} strokeWidth={sw} />;
      case 'pentagon':
        return <polygon points="50,2 97,36 79,95 21,95 3,36" fill={fill} stroke={sc} strokeWidth={sw} />;
      case 'hexagon':
        return <polygon points="24,4 76,4 98,50 76,96 24,96 2,50" fill={fill} stroke={sc} strokeWidth={sw} />;
      case 'octagon':
        return <polygon points="30,3 70,3 97,30 97,70 70,97 30,97 3,70 3,30" fill={fill} stroke={sc} strokeWidth={sw} />;
      case 'cross':
        return (
          <polygon
            points="35,4 65,4 65,35 96,35 96,65 65,65 65,96 35,96 35,65 4,65 4,35 35,35"
            fill={fill}
            stroke={sc}
            strokeWidth={sw}
          />
        );
      case 'heart':
        return (
          <path
            d="M 50 93 C 16 68, 3 34, 24 14 C 38 4, 48 16, 50 26 C 52 16, 62 4, 76 14 C 97 34, 84 68, 50 93 Z"
            fill={fill}
            stroke={sc}
            strokeWidth={sw}
          />
        );
      case 'cloud':
        return (
          <path
            d="M 24 78 H 78 C 90 78 97 66 97 54 C 97 42 88 34 77 34 C 73 16 56 8 41 18 C 29 14 17 24 17 38 C 6 40 3 52 5 64 C 7 73 14 78 24 78 Z"
            fill={fill}
            stroke={sc}
            strokeWidth={sw}
          />
        );
      case 'banner':
        return <polygon points="3,10 97,10 83,50 97,90 3,90 17,50" fill={fill} stroke={sc} strokeWidth={sw} />;
      case 'star':
        return (
          <polygon
            points="50,3 63,35 97,38 71,61 79,95 50,77 21,95 29,61 3,38 37,35"
            fill={fill}
            stroke={sc}
            strokeWidth={sw}
          />
        );
      case 'star_4':
        return (
          <polygon
            points="50,3 61,39 97,50 61,61 50,97 39,61 3,50 39,39"
            fill={fill}
            stroke={sc}
            strokeWidth={sw}
          />
        );
      case 'arrow_right':
        return <polygon points="3,30 62,30 62,10 97,50 62,90 62,70 3,70" fill={fill} stroke={sc} strokeWidth={sw} />;
      case 'arrow_left':
        return <polygon points="97,30 38,30 38,10 3,50 38,90 38,70 97,70" fill={fill} stroke={sc} strokeWidth={sw} />;
      case 'arrow_up':
        return <polygon points="30,97 30,38 10,38 50,3 90,38 70,38 70,97" fill={fill} stroke={sc} strokeWidth={sw} />;
      case 'arrow_down':
        return <polygon points="30,3 30,62 10,62 50,97 90,62 70,62 70,3" fill={fill} stroke={sc} strokeWidth={sw} />;
      case 'callout':
        return (
          <path
            d="M8,6 H92 A6,6 0 0 1 98,12 V68 A6,6 0 0 1 92,74 H40 L20,94 L24,74 H8 A6,6 0 0 1 2,68 V12 A6,6 0 0 1 8,6 Z"
            fill={fill}
            stroke={sc}
            strokeWidth={sw}
          />
        );
      case 'oval_callout':
        return (
          <path
            d="M 50 5 C 82 5, 97 22, 97 44 C 97 65, 78 78, 50 78 C 42 78, 36 77, 31 76 L 16 95 L 22 73 C 9 66, 3 56, 3 44 C 3 22, 18 5, 50 5 Z"
            fill={fill}
            stroke={sc}
            strokeWidth={sw}
          />
        );
      case 'document':
        return (
          <path
            d="M 4 5 L 96 5 L 96 76 Q 74 98 50 84 Q 26 70 4 88 Z"
            fill={fill}
            stroke={sc}
            strokeWidth={sw}
          />
        );
      case 'data':
        return <polygon points="22,6 96,6 78,94 4,94" fill={fill} stroke={sc} strokeWidth={sw} />;
      case 'database':
        return (
          <>
            <path d="M 8 22 L 8 78 A 42 15 0 0 0 92 78 L 92 22 Z" fill={fill} stroke={sc} strokeWidth={sw} />
            <ellipse cx="50" cy="22" rx="42" ry="15" fill={fill} stroke={sc} strokeWidth={Math.max(1.5, sw)} />
          </>
        );
      case 'line':
        return <line x1="2" y1="50" x2="98" y2="50" stroke={lineClr} strokeWidth={Math.max(4, sw * 2)} strokeLinecap="round" />;
      case 'line_arrow':
        return (
          <>
            <line x1="2" y1="50" x2="84" y2="50" stroke={lineClr} strokeWidth={Math.max(4, sw * 2)} strokeLinecap="round" />
            <polygon points="80,35 98,50 80,65" fill={lineClr} />
          </>
        );
      case 'line_left_arrow':
        return (
          <>
            <line x1="16" y1="50" x2="98" y2="50" stroke={lineClr} strokeWidth={Math.max(4, sw * 2)} strokeLinecap="round" />
            <polygon points="20,35 2,50 20,65" fill={lineClr} />
          </>
        );
      case 'line_double_arrow':
        return (
          <>
            <line x1="16" y1="50" x2="84" y2="50" stroke={lineClr} strokeWidth={Math.max(4, sw * 2)} strokeLinecap="round" />
            <polygon points="20,35 2,50 20,65" fill={lineClr} />
            <polygon points="80,35 98,50 80,65" fill={lineClr} />
          </>
        );
      case 'connector':
        return (
          <>
            <path
              d="M 4 18 H 50 V 82 H 86"
              fill="none"
              stroke={lineClr}
              strokeWidth={Math.max(4, sw * 2)}
              strokeLinecap="round"
              strokeLinejoin="round"
            />
            <polygon points="82,68 97,82 82,96" fill={lineClr} />
          </>
        );
      default:
        return <rect x="2" y="2" width="96" height="96" fill={fill} stroke={sc} strokeWidth={sw} />;
    }
  };

  return (
    <svg viewBox="0 0 100 100" preserveAspectRatio="none" className="w-full h-full pointer-events-none">
      {renderShape()}
    </svg>
  );
}

export function SlideEquationVisual({
  latex,
  color,
  fontSize = 24,
}: {
  latex: string;
  color?: string;
  fontSize?: number;
}) {
  const rendered = useMemo(() => renderLatexToHtml(latex || 'E = mc^2', true), [latex]);
  return (
    <div
      style={{ color: color || '#171C19', fontSize: `${fontSize}px` }}
      className="w-full h-full flex items-center justify-center overflow-hidden px-2"
      dangerouslySetInnerHTML={{ __html: rendered.html }}
    />
  );
}

export function SlideChartVisual({ chart }: { chart: SlideChartData }) {
  const series = chart.series?.[0] || { name: 'Data', values: [25, 50, 75, 100], color: '#245C45' };
  const cats = chart.categories || ['A', 'B', 'C', 'D'];
  const vals = series.values || [25, 50, 75, 100];
  const maxVal = Math.max(1, ...vals);
  const accent = series.color || '#245C45';
  const palette = ['#245C45', '#398568', '#2563EB', '#D97706', '#7C3AED', '#0D9488'];

  return (
    <div className="w-full h-full flex flex-col p-2.5 select-none">
      {chart.title && (
        <div className="text-xs font-bold text-[#171C19] text-center mb-1.5 truncate">{chart.title}</div>
      )}
      <div className="flex-1 min-h-0 flex items-center justify-center">
        {chart.chartType === 'pie' ? (
          <svg viewBox="0 0 220 120" className="w-full h-full">
            {(() => {
              const total = vals.reduce((a, b) => a + Math.max(0, b), 0) || 1;
              let accAngle = -Math.PI / 2;
              return vals.map((v, idx) => {
                const slice = (Math.max(0, v) / total) * Math.PI * 2;
                const x1 = 62 + 44 * Math.cos(accAngle);
                const y1 = 60 + 44 * Math.sin(accAngle);
                accAngle += slice;
                const x2 = 62 + 44 * Math.cos(accAngle);
                const y2 = 60 + 44 * Math.sin(accAngle);
                const largeArc = slice > Math.PI ? 1 : 0;
                const color = palette[idx % palette.length];
                return (
                  <g key={idx}>
                    <path d={`M62,60 L${x1},${y1} A44,44 0 ${largeArc},1 ${x2},${y2} Z`} fill={color} />
                    <rect x="122" y={16 + idx * 18} width="9" height="9" rx="2" fill={color} />
                    <text x="136" y={24 + idx * 18} fontSize="10" fill="#374151">
                      {(cats[idx] || `S${idx + 1}`).slice(0, 12)}: {v}
                    </text>
                  </g>
                );
              });
            })()}
          </svg>
        ) : chart.chartType === 'line' || chart.chartType === 'area' ? (
          <svg viewBox="0 0 260 130" className="w-full h-full">
            <line x1="28" y1="10" x2="28" y2="105" stroke="#CBD5E1" strokeWidth="1" />
            <line x1="28" y1="105" x2="248" y2="105" stroke="#CBD5E1" strokeWidth="1" />
            {(() => {
              const pts = vals.map((v, i) => {
                const x = 36 + (vals.length === 1 ? 100 : (i / (vals.length - 1)) * 200);
                const y = 100 - (Math.max(0, v) / maxVal) * 82;
                return { x, y, v, label: cats[i] || `${i + 1}` };
              });
              const polyPts = pts.map((p) => `${p.x},${p.y}`).join(' ');
              const areaPts = `${pts[0]?.x || 36},105 ${polyPts} ${pts[pts.length - 1]?.x || 236},105`;
              return (
                <>
                  {chart.chartType === 'area' && <polygon points={areaPts} fill={accent} fillOpacity="0.18" />}
                  <polyline fill="none" stroke={accent} strokeWidth="2.5" points={polyPts} />
                  {pts.map((p, idx) => (
                    <g key={idx}>
                      <circle cx={p.x} cy={p.y} r="3.5" fill={accent} />
                      <text x={p.x} y={p.y - 6} fontSize="8" textAnchor="middle" fill="#374151">{p.v}</text>
                      <text x={p.x} y="120" fontSize="9" textAnchor="middle" fill="#6B7280">{p.label.slice(0, 8)}</text>
                    </g>
                  ))}
                </>
              );
            })()}
          </svg>
        ) : (
          <svg viewBox="0 0 260 130" className="w-full h-full">
            <line x1="24" y1="10" x2="24" y2="105" stroke="#CBD5E1" strokeWidth="1" />
            <line x1="24" y1="105" x2="250" y2="105" stroke="#CBD5E1" strokeWidth="1" />
            {vals.map((v, i) => {
              const slotW = 216 / Math.max(1, vals.length);
              const bw = Math.min(36, slotW * 0.62);
              const x = 30 + i * slotW + (slotW - bw) / 2;
              const bh = Math.max(3, (Math.max(0, v) / maxVal) * 82);
              const y = 105 - bh;
              return (
                <g key={i}>
                  <rect x={x} y={y} width={bw} height={bh} rx="3" fill={palette[i % palette.length]} />
                  <text x={x + bw / 2} y={y - 4} fontSize="8.5" fontWeight="600" textAnchor="middle" fill="#1F2937">{v}</text>
                  <text x={x + bw / 2} y="120" fontSize="9" textAnchor="middle" fill="#6B7280">{(cats[i] || `C${i + 1}`).slice(0, 8)}</text>
                </g>
              );
            })}
          </svg>
        )}
      </div>
    </div>
  );
}

export function formatSlideListContent(content: string, listType?: SlideElement['listType']): string {
  if (!listType || listType === 'none' || !content) return content;
  return content
    .split('\n')
    .map((line, i) => {
      const clean = line.replace(/^\s*(?:•|\d+\.)\s*/, '');
      return listType === 'numbered' ? `${i + 1}. ${clean}` : `• ${clean}`;
    })
    .join('\n');
}

export function getElementBoxStyle(el: SlideElement, theme: SlideThemeDefinition): React.CSSProperties {
  const shadowMap: Record<string, string> = {
    none: 'none',
    sm: '0 2px 6px rgba(0,0,0,0.08)',
    md: '0 6px 16px rgba(0,0,0,0.12)',
    lg: '0 14px 32px rgba(0,0,0,0.18)',
    glow: `0 0 18px ${theme.accentColor}55`,
  };

  return {
    fontFamily: resolveFontFamilyValue(el.fontFamily || (el.type === 'title' ? theme.fontTitle : theme.fontBody)),
    fontSize: `${el.fontSize || (el.type === 'title' ? 32 : el.type === 'subtitle' ? 18 : 16)}px`,
    color: el.color || (el.type === 'title' ? theme.titleColor : el.type === 'subtitle' ? theme.mutedColor : theme.bodyColor),
    background: el.type !== 'shape' ? el.gradient || el.bgColor || undefined : undefined,
    borderRadius: el.borderRadius ? `${el.borderRadius}px` : undefined,
    borderColor: el.type !== 'shape' ? el.borderColor : undefined,
    borderWidth: el.type !== 'shape' && el.borderWidth ? `${el.borderWidth}px` : undefined,
    borderStyle: el.type !== 'shape' && el.borderWidth ? el.borderStyle || 'solid' : undefined,
    textAlign: el.textAlign || 'left',
    fontWeight: el.bold ? 700 : el.type === 'title' ? 700 : 400,
    fontStyle: el.italic ? 'italic' : 'normal',
    textDecoration: [el.underline ? 'underline' : '', el.strikethrough ? 'line-through' : ''].filter(Boolean).join(' ') || undefined,
    opacity: el.opacity ?? 1,
    boxShadow: el.shadow ? shadowMap[el.shadow] : undefined,
    lineHeight: el.lineHeight || 1.38,
    letterSpacing: el.letterSpacing ? `${el.letterSpacing}px` : undefined,
  };
}
