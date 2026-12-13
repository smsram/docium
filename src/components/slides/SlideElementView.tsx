'use client';

import React, { useMemo } from 'react';
import { SlideChartData, SlideClipShape, SlideElement, SlideShapeKind } from '@/lib/types';
import type { SlideThemeDefinition } from '@/lib/slides/slideCatalog';
import { resolveFontFamilyValue } from '@/lib/editor/fontCatalog';
import { renderLatexToHtml } from '@/components/editor/extensions/EquationNode';
import { Film, Play, Volume2 } from 'lucide-react';

export function getClipShapeStyle(
  clipShape?: SlideClipShape,
  borderRadius?: number
): React.CSSProperties {
  switch (clipShape) {
    case 'circle':
      return { borderRadius: '9999px', clipPath: 'circle(50% at 50% 50%)' };
    case 'pill':
      return { borderRadius: '9999px' };
    case 'arch':
      return { borderRadius: '999px 999px 14px 14px' };
    case 'diamond':
      return { clipPath: 'polygon(50% 0%, 100% 50%, 50% 100%, 0% 50%)' };
    case 'hexagon':
      return { clipPath: 'polygon(25% 3%, 75% 3%, 100% 50%, 75% 97%, 25% 97%, 0% 50%)' };
    case 'strip':
      return { borderRadius: `${borderRadius ?? 28}px` };
    case 'rounded':
    case 'rounded_frame':
      return { borderRadius: `${borderRadius ?? 22}px` };
    case 'slant_right':
      return { clipPath: 'polygon(10% 0%, 100% 0%, 90% 100%, 0% 100%)' };
    case 'slant_left':
      return { clipPath: 'polygon(0% 0%, 90% 0%, 100% 100%, 10% 100%)' };
    default:
      return borderRadius ? { borderRadius: `${borderRadius}px` } : {};
  }
}

export function getMediaEmbedInfo(src: string): {
  provider: 'youtube' | 'vimeo' | 'direct';
  embedUrl?: string;
  autoPosterUrl?: string;
} {
  const clean = (src || '').trim();
  const ytMatch = clean.match(
    /(?:youtube\.com\/(?:watch\?v=|embed\/|shorts\/)|youtu\.be\/)([A-Za-z0-9_-]{11})/i
  );
  if (ytMatch) {
    return {
      provider: 'youtube',
      embedUrl: `https://www.youtube.com/embed/${ytMatch[1]}?rel=0`,
      autoPosterUrl: `https://img.youtube.com/vi/${ytMatch[1]}/hqdefault.jpg`,
    };
  }
  const vimeoMatch = clean.match(/vimeo\.com\/(?:video\/)?(\d+)/i);
  if (vimeoMatch) {
    return {
      provider: 'vimeo',
      embedUrl: `https://player.vimeo.com/video/${vimeoMatch[1]}`,
    };
  }
  return { provider: 'direct' };
}

export function SlideMediaVisual({
  el,
  theme,
  mode = 'editor',
}: {
  el: SlideElement;
  theme: SlideThemeDefinition;
  mode?: 'editor' | 'presenter' | 'thumbnail';
}) {
  const media = el.mediaData || {
    kind: el.type === 'audio' ? 'audio' : 'video',
    src: el.content || '',
    title: el.type === 'audio' ? 'Audio Track' : 'Video Clip',
    controls: true,
  };

  if (media.kind === 'audio' || el.type === 'audio') {
    if (mode === 'presenter' && media.hideDuringShow) {
      return (
        <audio
          src={media.src}
          autoPlay={Boolean(media.autoplay)}
          loop={Boolean(media.loop)}
          muted={Boolean(media.muted)}
          className="hidden"
        />
      );
    }
    return (
      <div
        style={{
          background: el.bgColor || theme.surfaceBg,
          borderColor: el.borderColor || theme.surfaceBorder,
          borderRadius: `${el.borderRadius ?? 14}px`,
          color: el.color || theme.titleColor,
        }}
        className="w-full h-full border px-3.5 py-2.5 flex items-center gap-3 shadow-sm overflow-hidden"
      >
        <div
          style={{ backgroundColor: theme.accentSoft, color: theme.accentColor }}
          className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl"
        >
          <Volume2 className="h-5 w-5" />
        </div>
        <div className="flex-1 min-w-0 flex flex-col gap-1">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-bold truncate">{media.title || 'Audio Narration'}</span>
            <span
              style={{ backgroundColor: theme.accentSoft, color: theme.accentColor }}
              className="rounded px-1.5 py-0.5 text-[9px] font-bold uppercase tracking-wider shrink-0"
            >
              AUDIO
            </span>
          </div>
          {mode !== 'thumbnail' && media.src ? (
            <audio
              src={media.src}
              controls={media.controls !== false}
              autoPlay={mode === 'presenter' && Boolean(media.autoplay)}
              loop={Boolean(media.loop)}
              muted={Boolean(media.muted)}
              onMouseDown={(e) => e.stopPropagation()}
              className="w-full h-7"
            />
          ) : (
            <div style={{ color: theme.mutedColor }} className="text-[10px] truncate">
              {media.playAcrossSlides ? 'Plays across slides' : 'Embedded audio media'}
            </div>
          )}
        </div>
      </div>
    );
  }

  // Video element (direct MP4/WebM/Data URI or YouTube/Vimeo embed)
  const embed = getMediaEmbedInfo(media.src);
  const poster = media.posterUrl || embed.autoPosterUrl;
  const clipStyle = getClipShapeStyle(el.clipShape, el.borderRadius ?? 14);

  if (mode === 'thumbnail' || !media.src) {
    return (
      <div
        style={{
          background: '#0F172A',
          borderColor: el.borderColor || theme.surfaceBorder,
          ...clipStyle,
        }}
        className="relative w-full h-full border overflow-hidden flex items-center justify-center"
      >
        {poster && (
          /* eslint-disable-next-line @next/next/no-img-element */
          <img src={poster} alt={media.title || 'Video'} className="absolute inset-0 w-full h-full object-cover opacity-75" />
        )}
        <div className="relative z-10 flex flex-col items-center gap-1.5 text-white">
          <div className="flex h-12 w-12 items-center justify-center rounded-full bg-black/60 border border-white/30 shadow-lg">
            <Play className="h-5 w-5 fill-current ml-0.5" />
          </div>
          <span className="rounded-full bg-black/60 px-2.5 py-0.5 text-[10px] font-semibold truncate max-w-[85%]">
            {media.title || 'Video'}
          </span>
        </div>
      </div>
    );
  }

  return (
    <div
      style={{
        background: '#090D16',
        borderColor: el.borderColor || theme.surfaceBorder,
        ...clipStyle,
      }}
      onMouseDown={(e) => {
        if (mode === 'editor') e.stopPropagation();
      }}
      className="relative w-full h-full border overflow-hidden shadow-md"
    >
      {embed.embedUrl ? (
        <iframe
          src={
            mode === 'presenter' && media.autoplay
              ? `${embed.embedUrl}${embed.embedUrl.includes('?') ? '&' : '?'}autoplay=1${media.muted ? '&mute=1' : ''}`
              : embed.embedUrl
          }
          title={media.title || 'Embedded Video'}
          allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
          allowFullScreen
          className="w-full h-full border-0"
        />
      ) : (
        <video
          src={media.src}
          poster={poster}
          controls={media.controls !== false}
          autoPlay={mode === 'presenter' && Boolean(media.autoplay)}
          loop={Boolean(media.loop)}
          muted={Boolean(media.muted)}
          playsInline
          className="w-full h-full object-cover bg-black"
        />
      )}
      <div className="pointer-events-none absolute top-2 left-2 inline-flex items-center gap-1 rounded-full bg-black/55 px-2 py-0.5 text-[9px] font-semibold text-white/90 backdrop-blur-xs">
        <Film className="h-2.5 w-2.5" />
        <span className="truncate max-w-[140px]">{media.title || 'Video'}</span>
      </div>
    </div>
  );
}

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
  const hasStroke = sw > 0 && sc !== 'none' && sc !== 'transparent';
  // Round line caps extend sw/2 beyond the endpoint; inset the endpoints by
  // exactly that so the cap's outer edge touches the element bounding box.
  const lineHalf = Math.max(4, sw * 2) / 2;

  const renderShape = () => {
    switch (kind) {
      // Axis-aligned rect family + ellipse render edge-to-edge so the element's
      // bounding box is honored (matches the PPTX export and edge-to-edge bars,
      // divider lines and glow strips). Visible strokes may extend slightly
      // past the viewBox, which the svg's overflow: visible allows.
      case 'square':
        return <rect x="4" y="4" width="92" height="92" fill={fill} stroke={sc} strokeWidth={sw} />;
      case 'circle':
        return <circle cx="50" cy="50" r="47" fill={fill} stroke={sc} strokeWidth={sw} />;
      case 'ring':
        return (
          <path
            d="M 50 4 A 46 46 0 1 0 50 96 A 46 46 0 1 0 50 4 Z M 50 25 A 25 25 0 1 1 50 75 A 25 25 0 1 1 50 25 Z"
            fillRule="evenodd"
            fill={fill}
            stroke={sc}
            strokeWidth={sw}
          />
        );
      case 'equilateral_triangle':
        return <polygon points="50,8 96,88 4,88" fill={fill} stroke={sc} strokeWidth={sw} />;
      case 'ellipse':
        return <ellipse cx="50" cy="50" rx="50" ry="50" fill={fill} stroke={sc} strokeWidth={sw} />;
      case 'rounded_rect':
      case 'badge':
      case 'pill':
        return <rect x="0" y="0" width="100" height="100" rx={kind === 'badge' || kind === 'pill' ? 48 : 14} fill={fill} stroke={sc} strokeWidth={sw} />;
      case 'terminator':
        return <rect x="0" y="8" width="100" height="84" rx="42" ry="42" fill={fill} stroke={sc} strokeWidth={sw} />;
      case 'process':
        return <rect x="0" y="6" width="100" height="88" fill={fill} stroke={sc} strokeWidth={sw} />;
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
        return <line x1={lineHalf} y1="50" x2={100 - lineHalf} y2="50" stroke={lineClr} strokeWidth={Math.max(4, sw * 2)} strokeLinecap="round" />;
      case 'line_arrow':
        return (
          <>
            <line x1={lineHalf} y1="50" x2="84" y2="50" stroke={lineClr} strokeWidth={Math.max(4, sw * 2)} strokeLinecap="round" />
            <polygon points="82,35 100,50 82,65" fill={lineClr} />
          </>
        );
      case 'line_left_arrow':
        return (
          <>
            <line x1="16" y1="50" x2={100 - lineHalf} y2="50" stroke={lineClr} strokeWidth={Math.max(4, sw * 2)} strokeLinecap="round" />
            <polygon points="18,35 0,50 18,65" fill={lineClr} />
          </>
        );
      case 'line_double_arrow':
        return (
          <>
            <line x1="18" y1="50" x2="82" y2="50" stroke={lineClr} strokeWidth={Math.max(4, sw * 2)} strokeLinecap="round" />
            <polygon points="18,35 0,50 18,65" fill={lineClr} />
            <polygon points="82,35 100,50 82,65" fill={lineClr} />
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
      case 'donut_ring':
        return (
          <>
            <circle cx="50" cy="50" r="45" fill="none" stroke={sc !== 'none' ? sc : fill} strokeWidth={Math.min(2.4, Math.max(1.2, sw * 0.7))} />
            <circle cx="50" cy="50" r="38.5" fill="none" stroke={sc !== 'none' ? sc : fill} strokeWidth="0.65" strokeOpacity="0.4" />
          </>
        );
      case 'dashed_ring':
        return (
          <circle
            cx="50"
            cy="50"
            r="44.5"
            fill="none"
            stroke={sc !== 'none' ? sc : fill}
            strokeWidth={Math.min(2.0, Math.max(1.1, sw * 0.65))}
            strokeDasharray="5.5 4.5"
            strokeLinecap="round"
          />
        );
      case 'arc_segment':
        return (
          <>
            <path
              d="M 50 5 A 45 45 0 0 1 95 50"
              fill="none"
              stroke={sc !== 'none' ? sc : fill}
              strokeWidth={Math.min(3.2, Math.max(1.8, sw * 0.85))}
              strokeLinecap="round"
            />
            <path
              d="M 50 95 A 45 45 0 0 1 5 50"
              fill="none"
              stroke={sc !== 'none' ? sc : fill}
              strokeWidth={Math.min(1.8, Math.max(1.0, sw * 0.5))}
              strokeOpacity="0.45"
              strokeLinecap="round"
            />
          </>
        );
      case 'diagonal_band':
        return <polygon points="14,0 100,0 86,100 0,100" fill={fill} stroke={sc} strokeWidth={sw} />;
      case 'gradient_scrim':
        return <rect x="0" y="0" width="100" height="100" fill={fill} />;
      case 'parallelogram':
        return <polygon points="20,6 96,6 80,94 4,94" fill={fill} stroke={sc} strokeWidth={sw} />;
      case 'trapezoid':
        return <polygon points="22,6 78,6 96,94 4,94" fill={fill} stroke={sc} strokeWidth={sw} />;
      case 'chevron_right':
        return <polygon points="4,10 74,10 96,50 74,90 4,90 26,50" fill={fill} stroke={sc} strokeWidth={sw} />;
      case 'chevron_left':
        return <polygon points="26,10 96,10 74,50 96,90 26,90 4,50" fill={fill} stroke={sc} strokeWidth={sw} />;
      case 'heptagon':
        return <polygon points="50,3 87,21 96,61 71,94 29,94 4,61 13,21" fill={fill} stroke={sc} strokeWidth={sw} />;
      case 'star_6':
        return (
          <polygon
            points="50,3 62,28 90,27 75,50 90,73 62,72 50,97 38,72 10,73 25,50 10,27 38,28"
            fill={fill}
            stroke={sc}
            strokeWidth={sw}
          />
        );
      case 'star_8':
        return (
          <polygon
            points="50,3 59,28 83,17 72,41 97,50 72,59 83,83 59,72 50,97 41,72 17,83 28,59 3,50 28,41 17,17 41,28"
            fill={fill}
            stroke={sc}
            strokeWidth={sw}
          />
        );
      case 'burst_12':
        return (
          <polygon
            points="50,3 57,17 73,9 72,25 91,26 81,40 97,50 81,60 91,74 72,75 73,91 57,83 50,97 43,83 27,91 28,75 9,74 19,60 3,50 19,40 9,26 28,25 27,9 43,17"
            fill={fill}
            stroke={sc}
            strokeWidth={sw}
          />
        );
      case 'bolt':
        return <polygon points="56,3 24,54 48,54 40,97 76,44 52,44" fill={fill} stroke={sc} strokeWidth={sw} />;
      case 'crescent':
        return (
          <path
            d="M 64 10 A 42 42 0 1 0 64 90 A 32 32 0 1 1 64 10 Z"
            fill={fill}
            stroke={sc}
            strokeWidth={sw}
          />
        );
      case 'shield':
        return (
          <path
            d="M 50 4 L 94 22 V 54 C 94 78 50 96 50 96 C 50 96 6 78 6 54 V 22 Z"
            fill={fill}
            stroke={sc}
            strokeWidth={sw}
          />
        );
      case 'cube':
        return (
          <>
            <polygon points="8,24 26,8 92,8 92,76 74,92 8,92" fill={fill} stroke={sc} strokeWidth={sw} />
            <polyline points="8,24 74,24 92,8" fill="none" stroke={sc !== 'transparent' ? sc : '#ffffff'} strokeWidth={Math.max(1.5, sw)} />
            <line x1="74" y1="24" x2="74" y2="92" stroke={sc !== 'transparent' ? sc : '#ffffff'} strokeWidth={Math.max(1.5, sw)} />
          </>
        );
      case 'thought_cloud':
        return (
          <>
            <path
              d="M 26 68 H 76 C 88 68 96 56 96 45 C 96 34 86 26 75 26 C 70 12 52 4 38 14 C 24 14 14 24 16 36 C 5 40 4 54 12 62 C 16 66 20 68 26 68 Z"
              fill={fill}
              stroke={sc}
              strokeWidth={sw}
            />
            <circle cx="26" cy="80" r="5.5" fill={fill} stroke={sc} strokeWidth={sw} />
            <circle cx="16" cy="91" r="3.5" fill={fill} stroke={sc} strokeWidth={sw} />
          </>
        );
      case 'folded_note':
        return (
          <>
            <polygon points="8,6 92,6 92,74 72,94 8,94" fill={fill} stroke={sc} strokeWidth={sw} />
            <polyline points="72,94 72,74 92,74" fill="none" stroke={sc !== 'transparent' ? sc : '#ffffff'} strokeWidth={Math.max(1.5, sw)} />
          </>
        );
      default:
        return <rect x="0" y="0" width="100" height="100" fill={fill} stroke={sc} strokeWidth={sw} />;
    }
  };

  const keepCircular =
    kind === 'square' ||
    kind === 'circle' ||
    kind === 'ring' ||
    kind === 'equilateral_triangle' ||
    kind === 'donut_ring' ||
    kind === 'dashed_ring' ||
    kind === 'arc_segment';

  return (
    <svg
      viewBox="0 0 100 100"
      preserveAspectRatio={keepCircular ? 'xMidYMid meet' : 'none'}
      style={!keepCircular && hasStroke ? { overflow: 'visible' } : undefined}
      className="w-full h-full pointer-events-none"
    >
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

export function SlideCardVisual({
  el,
  theme,
}: {
  el: SlideElement;
  theme: SlideThemeDefinition;
}) {
  const card = el.cardData || {};
  const accent = card.accentColor || theme.accentColor;
  const align = card.align || (card.variant === 'kpi' ? 'left' : 'left');
  const alignClass = align === 'center' ? 'items-center text-center' : 'items-start text-left';
  const accentPos = card.accentPosition ?? (card.variant === 'kpi' ? 'top' : card.variant === 'quote' ? 'left' : 'none');

  const bg = el.gradient || el.bgColor || theme.surfaceBg;
  const borderClr = el.borderColor || theme.surfaceBorder;
  const titleClr = el.color || theme.titleColor;
  const bodyClr = theme.bodyColor;
  const mutedClr = theme.mutedColor;

  return (
    <div
      data-morph-card="true"
      style={{
        background: bg,
        backgroundClip: 'padding-box',
        borderColor: borderClr,
        borderWidth: `${el.borderWidth ?? 1}px`,
        borderStyle: el.borderStyle || 'solid',
        borderRadius: `${el.borderRadius ?? 14}px`,
        backdropFilter: el.backdropBlur ? `blur(${el.backdropBlur}px)` : undefined,
        WebkitBackdropFilter: el.backdropBlur ? `blur(${el.backdropBlur}px)` : undefined,
        isolation: 'isolate',
        transform: el.backdropBlur ? 'translateZ(0)' : undefined,
        boxShadow:
          el.shadow === 'none'
            ? 'none'
            : el.shadow === 'lg'
            ? '0 14px 32px rgba(0,0,0,0.22)'
            : '0 6px 20px rgba(0,0,0,0.12)',
        fontFamily: resolveFontFamilyValue(el.fontFamily || theme.fontBody),
      }}
      className="relative w-full h-full overflow-hidden flex flex-col justify-between"
    >
      {accentPos === 'top' && !card.imageUrl && (
        <div
          style={{ background: accent }}
          className="w-full h-[3px] shrink-0 opacity-95"
        />
      )}
      {accentPos === 'left' && !card.imageUrl && (
        <div
          style={{ background: accent }}
          className="absolute left-0 top-0 bottom-0 w-[4px] opacity-95"
        />
      )}

      {card.imageUrl && card.imageLayout === 'background' && (
        <>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={card.imageUrl}
            alt={card.imageAlt || card.title || 'Card visual'}
            className="absolute inset-0 w-full h-full object-cover z-0"
          />
          <div
            style={{
              background: 'linear-gradient(180deg, rgba(7,12,24,0.18) 0%, rgba(7,12,24,0.68) 52%, rgba(7,12,24,0.94) 100%)',
            }}
            className="absolute inset-0 z-0"
          />
        </>
      )}

      {card.imageUrl && card.imageLayout !== 'background' && (
        <div className="relative w-full h-[46%] shrink-0 overflow-hidden bg-slate-900">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={card.imageUrl}
            alt={card.imageAlt || card.title || 'Card visual'}
            className="w-full h-full object-cover"
          />
          <div
            style={{
              background: 'linear-gradient(180deg, rgba(0,0,0,0) 55%, rgba(7,12,24,0.65) 100%)',
            }}
            className="absolute inset-0"
          />
          {accentPos === 'top' && (
            <div style={{ background: accent }} className="absolute top-0 left-0 right-0 h-[3px] opacity-95" />
          )}
        </div>
      )}

      {card.variant === 'kpi' && card.badge && !card.eyebrow && (
        <span
          style={{
            backgroundColor: theme.accentSoft,
            color: accent,
            borderColor: `${accent}33`,
          }}
          className="absolute top-3 right-3.5 z-10 rounded-full border px-2 py-0.5 text-[10px] font-semibold leading-none"
        >
          {card.badge}
        </span>
      )}

      {(() => {
        const hasImg = Boolean(card.imageUrl);
        const isBgImg = hasImg && card.imageLayout === 'background';
        const hasLeftAccent = accentPos === 'left' && !hasImg;
        const basePad = typeof el.padding === 'number' ? el.padding : null;
        const isPill = card.variant === 'pill';
        const elW = typeof el.width === 'number' && el.width > 0 ? el.width : 30;
        const elH = typeof el.height === 'number' && el.height > 0 ? el.height : 30;
        const isNarrowW = !isPill && elW <= 14.5;
        const isCompactH = !isPill && elH <= 19;
        const isUltraCompactH = !isPill && elH <= 15.5;
        const isCompactPill = isPill && elH <= 6.8;

        const padTop = isPill
          ? isCompactPill
            ? 2
            : 4
          : isUltraCompactH
          ? Math.min(basePad ?? 8, 7)
          : isCompactH
          ? Math.min(basePad ?? 11, 10)
          : basePad !== null
          ? basePad
          : isBgImg
          ? 16
          : hasImg
          ? 13
          : 16;
        const padRight = isPill
          ? 14
          : isNarrowW
          ? basePad !== null
            ? Math.min(basePad, 10)
            : 10
          : basePad !== null
          ? Math.max(basePad, isCompactH ? 12 : 16)
          : isBgImg
          ? 20
          : 18;
        const padBottom = isPill
          ? isCompactPill
            ? 2
            : 4
          : isUltraCompactH
          ? Math.min(basePad ?? 8, 7)
          : isCompactH
          ? Math.min(basePad ?? 11, 10)
          : basePad !== null
          ? basePad
          : isBgImg
          ? 18
          : hasImg
          ? 15
          : 16;
        const padLeft =
          (isPill
            ? 14
            : isNarrowW
            ? basePad !== null
              ? Math.min(basePad, 10)
              : 10
            : basePad !== null
            ? Math.max(basePad, isCompactH ? 12 : 16)
            : isBgImg
            ? 20
            : 18) + (hasLeftAccent ? 6 : 0);

        const gapClass = isPill ? 'gap-0' : isCompactH ? 'gap-0.5' : 'gap-1.5';
        const titleSize =
          card.variant === 'kpi'
            ? '13px'
            : card.variant === 'quote'
            ? '18px'
            : isCompactPill
            ? '11.5px'
            : isPill
            ? el.fontSize
              ? `${el.fontSize}px`
              : '14px'
            : isUltraCompactH
            ? '13px'
            : isCompactH || isNarrowW
            ? '13.5px'
            : '15px';
        const bodySize =
          card.variant === 'kpi'
            ? '11.5px'
            : isUltraCompactH
            ? '11px'
            : isCompactH || isNarrowW
            ? '11.5px'
            : '12.5px';

        return (
          <div
            data-morph-card-content="true"
            style={{
              boxSizing: 'border-box',
              paddingTop: `${padTop}px`,
              paddingRight: `${padRight}px`,
              paddingBottom: `${padBottom}px`,
              paddingLeft: `${padLeft}px`,
            }}
            className={`relative z-10 flex-1 min-h-0 flex flex-col ${
              isBgImg ? 'justify-end' : 'justify-center'
            } ${gapClass} ${alignClass}`}
          >
        {(card.eyebrow || (card.badge && card.variant !== 'kpi')) && (
          <div className={`w-full min-w-0 flex items-center gap-1.5 ${align === 'center' ? 'justify-center' : 'justify-between'}`}>
            {card.eyebrow && (
              <span
                style={{ color: accent }}
                className={`${isUltraCompactH ? 'text-[9.5px]' : 'text-[10px]'} font-bold uppercase tracking-[0.12em] leading-tight truncate`}
              >
                {card.eyebrow}
              </span>
            )}
            {card.badge && (
              <span
                style={{
                  backgroundColor: theme.accentSoft,
                  color: accent,
                  borderColor: `${accent}33`,
                }}
                className="shrink-0 rounded-full border px-2 py-0.5 text-[10px] font-semibold leading-none"
              >
                {card.badge}
              </span>
            )}
          </div>
        )}

        {card.value && (
          <div
            style={{
              color: accent,
              fontFamily: resolveFontFamilyValue(el.fontFamily || theme.fontTitle),
              fontSize: `${el.fontSize || (card.variant === 'kpi' ? 34 : 26)}px`,
            }}
            className="w-full min-w-0 font-extrabold tracking-tight leading-none"
          >
            {card.value}
          </div>
        )}

        {card.title && (
          <div
            style={{
              color: card.imageUrl && card.imageLayout === 'background' ? '#FFFFFF' : titleClr,
              fontFamily: resolveFontFamilyValue(el.fontFamily || theme.fontTitle),
              fontSize: titleSize,
            }}
            className={`w-full min-w-0 break-words font-bold ${
              isUltraCompactH || isCompactH || isNarrowW ? 'leading-tight' : 'leading-snug'
            } ${card.variant === 'quote' ? 'italic font-semibold' : ''}`}
          >
            {card.title}
          </div>
        )}

        {(card.body || (!card.value && !card.title && !card.eyebrow && el.content)) && (
          <div
            style={{
              color:
                card.imageUrl && card.imageLayout === 'background'
                  ? '#E2E8F0'
                  : card.variant === 'kpi'
                  ? mutedClr
                  : bodyClr,
              fontSize: bodySize,
            }}
            className={`w-full min-w-0 break-words whitespace-pre-wrap ${
              isUltraCompactH ? 'leading-tight' : isCompactH || isNarrowW ? 'leading-snug' : 'leading-relaxed'
            } opacity-90 overflow-hidden`}
          >
            {card.body || el.content}
          </div>
        )}
          </div>
        );
      })()}
    </div>
  );
}

export function SlideChartVisual({
  chart,
  theme,
}: {
  chart: SlideChartData;
  theme?: SlideThemeDefinition;
}) {
  const isDark = chart.themeMode ? chart.themeMode === 'dark' : Boolean(theme?.isDark);
  const palette = chart.palette?.length
    ? chart.palette
    : theme?.chartPalette?.length
    ? theme.chartPalette
    : ['#245C45', '#398568', '#2563EB', '#D97706', '#7C3AED', '#0D9488'];
  const series = chart.series?.[0] || { name: 'Data', values: [25, 50, 75, 100], color: palette[0] };
  const cats = chart.categories || ['A', 'B', 'C', 'D'];
  const vals = series.values || [25, 50, 75, 100];
  const maxVal = Math.max(1, ...vals);
  const accent = series.color || palette[0];
  const titleClr = chart.textColor || theme?.chartTextColor || (isDark ? '#F8FAFC' : '#171C19');
  const mutedClr = theme?.chartMutedColor || (isDark ? '#94A3B8' : '#6B7280');
  const gridClr = chart.gridColor || theme?.chartGridColor || (isDark ? 'rgba(148,163,184,0.22)' : '#CBD5E1');

  return (
    <div className="w-full h-full flex flex-col p-3 select-none">
      {chart.title && (
        <div style={{ color: titleClr }} className="text-xs font-bold text-left mb-1.5 px-1 truncate">
          {chart.title}
        </div>
      )}
      <div className="flex-1 min-h-0 flex items-center justify-center">
        {chart.chartType === 'pie' ? (
          <svg viewBox="0 0 230 120" className="w-full h-full">
            {(() => {
              const total = vals.reduce((a, b) => a + Math.max(0, b), 0) || 1;
              let accAngle = -Math.PI / 2;
              return vals.map((v, idx) => {
                const slice = (Math.max(0, v) / total) * Math.PI * 2;
                const x1 = 60 + 44 * Math.cos(accAngle);
                const y1 = 60 + 44 * Math.sin(accAngle);
                accAngle += slice;
                const x2 = 60 + 44 * Math.cos(accAngle);
                const y2 = 60 + 44 * Math.sin(accAngle);
                const largeArc = slice > Math.PI ? 1 : 0;
                const color = palette[idx % palette.length];
                return (
                  <g key={idx}>
                    <path d={`M60,60 L${x1},${y1} A44,44 0 ${largeArc},1 ${x2},${y2} Z`} fill={color} />
                    <rect x="118" y={16 + idx * 18} width="9" height="9" rx="2.5" fill={color} />
                    <text x="132" y={24 + idx * 18} fontSize="9.5" fill={titleClr}>
                      {(cats[idx] || `S${idx + 1}`).slice(0, 12)}: {v}
                    </text>
                  </g>
                );
              });
            })()}
          </svg>
        ) : chart.chartType === 'line' || chart.chartType === 'area' ? (
          <svg viewBox="0 0 260 132" className="w-full h-full">
            {[25, 52, 79, 105].map((gy) => (
              <line key={gy} x1="26" y1={gy} x2="248" y2={gy} stroke={gridClr} strokeWidth="0.9" strokeDasharray={gy === 105 ? undefined : '3 3'} />
            ))}
            {(() => {
              const pts = vals.map((v, i) => {
                const x = 36 + (vals.length === 1 ? 100 : (i / (vals.length - 1)) * 200);
                const y = 100 - (Math.max(0, v) / maxVal) * 78;
                return { x, y, v, label: cats[i] || `${i + 1}` };
              });
              const polyPts = pts.map((p) => `${p.x},${p.y}`).join(' ');
              const areaPts = `${pts[0]?.x || 36},105 ${polyPts} ${pts[pts.length - 1]?.x || 236},105`;
              return (
                <>
                  {chart.chartType === 'area' && <polygon points={areaPts} fill={accent} fillOpacity="0.20" />}
                  <polyline fill="none" stroke={accent} strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" points={polyPts} />
                  {pts.map((p, idx) => (
                    <g key={idx}>
                      <circle cx={p.x} cy={p.y} r="3.5" fill={accent} />
                      <text x={p.x} y={p.y - 7} fontSize="8.5" fontWeight="600" textAnchor="middle" fill={titleClr}>{p.v}</text>
                      <text x={p.x} y="121" fontSize="8.5" textAnchor="middle" fill={mutedClr}>{p.label.slice(0, 10)}</text>
                    </g>
                  ))}
                </>
              );
            })()}
          </svg>
        ) : (
          <svg viewBox="0 0 260 132" className="w-full h-full">
            {[25, 52, 79, 105].map((gy) => (
              <line key={gy} x1="22" y1={gy} x2="250" y2={gy} stroke={gridClr} strokeWidth="0.9" strokeDasharray={gy === 105 ? undefined : '3 3'} />
            ))}
            {vals.map((v, i) => {
              const slotW = 220 / Math.max(1, vals.length);
              const bw = Math.min(34, slotW * 0.56);
              const x = 26 + i * slotW + (slotW - bw) / 2;
              const bh = Math.max(4, (Math.max(0, v) / maxVal) * 78);
              const y = 105 - bh;
              return (
                <g key={i}>
                  <rect x={x} y={y} width={bw} height={bh} rx="4" fill={palette[i % palette.length]} />
                  <text x={x + bw / 2} y={y - 5} fontSize="8.5" fontWeight="700" textAnchor="middle" fill={titleClr}>{v}</text>
                  <text x={x + bw / 2} y="121" fontSize="8.5" textAnchor="middle" fill={mutedClr}>{(cats[i] || `C${i + 1}`).slice(0, 10)}</text>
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
    backdropFilter: el.backdropBlur ? `blur(${el.backdropBlur}px)` : undefined,
    WebkitBackdropFilter: el.backdropBlur ? `blur(${el.backdropBlur}px)` : undefined,
    padding: typeof el.padding === 'number' ? `${el.padding}px` : undefined,
    lineHeight: el.lineHeight || 1.38,
    letterSpacing: el.letterSpacing ? `${el.letterSpacing}px` : undefined,
  };
}
