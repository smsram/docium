/**
 * Slide Transition Analyzer
 *
 * Reads TWO consecutive slides together (element geometry, edge continuity, matched objects,
 * background signature) so transitions are chosen from what is actually on the slides instead of
 * being applied blindly:
 *  - infers the correct directional Push/Wipe/Cover direction (left/right/top/bottom)
 *  - detects a shared background so only the CONTENT moves (stable background, no full-slide push)
 */

import type { SlideElement, SlidePage, SlideTransitionConfig, SlideTransitionType } from '@/lib/types';

export type SlideDirection = 'left' | 'right' | 'top' | 'bottom';

export const DIRECTIONAL_TRANSITIONS: SlideTransitionType[] = ['push', 'wipe', 'cover', 'uncover', 'reveal'];

export interface SlideTransitionAnalysis {
  fromSlide: number;
  toSlide: number;
  sameBackground: boolean;
  recommendedMode: 'content_push' | 'slide_push';
  matchedElements: number;
  edgeScores: Record<SlideDirection, number>;
  displacement: { dx: number; dy: number; samples: number };
  inferredDirection?: SlideDirection;
  confidence: 'high' | 'medium' | 'none';
  reason: string;
}

function bgSignature(s: SlidePage): string {
  const hasOwnBg = Boolean(s.bgColor || s.bgGradient || s.bgImage);
  return [
    s.bgImage || '',
    s.bgColor || '',
    s.bgGradient || '',
    s.bgOverlayColor || '',
    s.bgOverlayGradient || '',
    s.bgImageFit || '',
    String(s.bgImageOpacity ?? 1),
    hasOwnBg ? '' : String(s.theme || ''),
  ].join('|');
}

/** True when both slides render the exact same background (so only content should move). */
export function slidesShareBackground(a?: SlidePage | null, b?: SlidePage | null): boolean {
  if (!a || !b) return false;
  return bgSignature(a) === bgSignature(b);
}

function isVisible(e: SlideElement): boolean {
  return !e.hidden && e.opacity !== 0;
}

function isFullBleed(e: SlideElement): boolean {
  return e.width >= 96 && e.height >= 96;
}

function touchers(els: SlideElement[]) {
  const out = { left: 0, right: 0, top: 0, bottom: 0 };
  for (const e of els) {
    if (!isVisible(e) || isFullBleed(e)) continue;
    if (e.x <= 0.6) out.left++;
    if (e.x + e.width >= 99.4) out.right++;
    if (e.y <= 0.6) out.top++;
    if (e.y + e.height >= 99.4) out.bottom++;
  }
  return out;
}

function normText(e: SlideElement): string {
  return (e.content || '').trim().toLowerCase().replace(/\s+/g, ' ');
}

function median(values: number[]): number {
  if (!values.length) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
}

/**
 * Compares two consecutive slides and infers how content flows from `prev` to `next`.
 * Direction semantics match the Presenter/PPTX engine: "left" = content moves left
 * (outgoing slide exits left, incoming slide enters from the right).
 */
export function analyzeSlidePair(
  prev: SlidePage,
  next: SlidePage,
  prevNumber = 1,
  nextNumber = 2
): SlideTransitionAnalysis {
  const sameBackground = slidesShareBackground(prev, next);

  // 1. Edge continuity: an object leaving one edge of `prev` and entering the opposite edge of `next`
  const pt = touchers(prev.elements);
  const nt = touchers(next.elements);
  const edgeScores: Record<SlideDirection, number> = {
    left: Math.min(pt.right, nt.left),
    right: Math.min(pt.left, nt.right),
    top: Math.min(pt.bottom, nt.top),
    bottom: Math.min(pt.top, nt.bottom),
  };

  // 2. Matched-object displacement (morphId first, then identical text/image content)
  const nextVisible = next.elements.filter(isVisible);
  const prevVisible = prev.elements.filter(isVisible);
  const usedNext = new Set<string>();
  const dxs: number[] = [];
  const dys: number[] = [];
  let matched = 0;

  for (const pel of prevVisible) {
    let nel: SlideElement | undefined;
    if (pel.morphId) {
      nel = nextVisible.find((e) => e.morphId === pel.morphId && !usedNext.has(e.id));
    }
    if (!nel) {
      const txt = normText(pel);
      if (txt.length >= 3 && pel.type !== 'image') {
        nel = nextVisible.find((e) => e.type === pel.type && normText(e) === txt && !usedNext.has(e.id));
      } else if (pel.type === 'image' && pel.content) {
        nel = nextVisible.find((e) => e.type === 'image' && e.content === pel.content && !usedNext.has(e.id));
      }
    }
    if (!nel) continue;
    usedNext.add(nel.id);
    matched++;
    const dx = nel.x + nel.width / 2 - (pel.x + pel.width / 2);
    const dy = nel.y + nel.height / 2 - (pel.y + pel.height / 2);
    if (Math.abs(dx) >= 2 || Math.abs(dy) >= 2) {
      dxs.push(dx);
      dys.push(dy);
    }
  }
  const mdx = median(dxs);
  const mdy = median(dys);

  let inferredDirection: SlideDirection | undefined;
  let confidence: SlideTransitionAnalysis['confidence'] = 'none';
  let reason = 'No clear directional continuity between these slides.';

  const ranked = (Object.entries(edgeScores) as [SlideDirection, number][]).sort((a, b) => b[1] - a[1]);
  if (ranked[0][1] >= 1 && ranked[0][1] > ranked[1][1]) {
    inferredDirection = ranked[0][0];
    confidence = 'high';
    reason = `An object leaves slide ${prevNumber}'s ${
      inferredDirection === 'left' ? 'right' : inferredDirection === 'right' ? 'left' : inferredDirection === 'top' ? 'bottom' : 'top'
    } edge and continues from slide ${nextNumber}'s ${
      inferredDirection === 'left' ? 'left' : inferredDirection === 'right' ? 'right' : inferredDirection === 'top' ? 'top' : 'bottom'
    } edge, so content must move ${inferredDirection}.`;
  } else if (dxs.length > 0 && Math.max(Math.abs(mdx), Math.abs(mdy)) >= 8) {
    if (Math.abs(mdx) >= Math.abs(mdy)) {
      inferredDirection = mdx < 0 ? 'left' : 'right';
    } else {
      inferredDirection = mdy < 0 ? 'top' : 'bottom';
    }
    confidence = 'medium';
    reason = `Matched objects shift ${Math.round(mdx)}% horizontally / ${Math.round(mdy)}% vertically from slide ${prevNumber} to ${nextNumber}, so content moves ${inferredDirection}.`;
  }

  return {
    fromSlide: prevNumber,
    toSlide: nextNumber,
    sameBackground,
    recommendedMode: sameBackground ? 'content_push' : 'slide_push',
    matchedElements: matched,
    edgeScores,
    displacement: { dx: Math.round(mdx * 10) / 10, dy: Math.round(mdy * 10) / 10, samples: dxs.length },
    inferredDirection,
    confidence,
    reason,
  };
}

/**
 * Corrects a directional transition's direction (Push/Wipe/Cover/Reveal) from the actual slide layout.
 * Returns the (possibly corrected) transition + analysis so callers can report the fix.
 */
export function reconcileTransitionDirection(
  prev: SlidePage | undefined,
  slide: SlidePage,
  prevNumber = 1,
  nextNumber = 2
): { transition: SlideTransitionConfig | undefined; corrected: boolean; analysis?: SlideTransitionAnalysis } {
  const tr = slide.transition;
  if (!prev || !tr || !DIRECTIONAL_TRANSITIONS.includes(tr.type)) {
    return { transition: tr, corrected: false };
  }
  const analysis = analyzeSlidePair(prev, slide, prevNumber, nextNumber);
  if (!analysis.inferredDirection || analysis.confidence === 'none') {
    return { transition: tr, corrected: false, analysis };
  }
  if (tr.direction === analysis.inferredDirection) {
    return { transition: tr, corrected: false, analysis };
  }
  return {
    transition: { ...tr, direction: analysis.inferredDirection },
    corrected: true,
    analysis,
  };
}

/** Re-checks every directional transition across a deck and fixes mismatched directions. */
export function autoFixDeckTransitionDirections(slides: SlidePage[]): {
  slides: SlidePage[];
  fixes: Array<{ slideNumber: number; from?: SlideDirection; to: SlideDirection; reason: string }>;
} {
  const fixes: Array<{ slideNumber: number; from?: SlideDirection; to: SlideDirection; reason: string }> = [];
  const out = slides.map((s, i) => {
    if (i === 0) return s;
    const res = reconcileTransitionDirection(slides[i - 1], s, i, i + 1);
    if (res.corrected && res.transition && res.analysis?.inferredDirection) {
      fixes.push({
        slideNumber: i + 1,
        from: s.transition?.direction,
        to: res.analysis.inferredDirection,
        reason: res.analysis.reason,
      });
      return { ...s, transition: res.transition };
    }
    return s;
  });
  return { slides: out, fixes };
}

