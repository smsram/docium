import { useWorkspaceStore } from '@/lib/store';
import {
  EditorActionResult,
  PresentationItem,
  SlideAnimationCategory,
  SlideAnimationConfig,
  SlideAnimationDirection,
  SlideAnimationEffect,
  SlideAspectRatio,
  SlideChartData,
  SlideClipShape,
  SlideElement,
  SlideLayoutType,
  SlideMediaData,
  SlideNumberConfig,
  SlidePage,
  SlideShapeKind,
  SlideTableData,
  SlideThemeId,
  SlideTransitionType,
  SlideVersionSnapshot,
} from '@/lib/types';
import {
  createBlankSlidePage,
  createElementsForLayout,
  getThemeDefinition,
  SLIDE_ANIMATION_CATALOG,
} from './slideCatalog';
import {
  AnimatedSequenceInput,
  compileAnimatedSequence,
  compileSlideBlueprint,
  SlideBlueprintInput,
} from './slideComposer';
import { compileMotionDeck, MotionDeckInput } from './motionDesignEngine';
import {
  analyzeSlidePair,
  autoFixDeckTransitionDirections,
  reconcileTransitionDirection,
  slidesShareBackground,
} from './slideTransitionAnalyzer';

export interface SlideLiveHooks {
  onBeforeMutation?: () => void;
  onAfterMutation?: () => void;
  onSelectSlide?: (idx: number) => void;
  onExport?: (format: 'pptx' | 'pdf' | 'html') => void;
}

function makeDeterministicId(prefix: string, overrideId?: unknown, suffix?: string | number): string {
  if (typeof overrideId === 'string' && overrideId.trim()) {
    return suffix !== undefined ? `${overrideId.trim()}-${suffix}` : overrideId.trim();
  }
  const base = `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
  return suffix !== undefined ? `${base}-${suffix}` : base;
}

function normalizeAnimationInput(
  raw: unknown,
  existingMaxOrder: number,
  idPrefix = 'anim'
): SlideAnimationConfig | undefined {
  if (!raw || typeof raw !== 'object') return undefined;
  const r = raw as Record<string, unknown>;
  const effect = String(r.effect || 'fade') as SlideAnimationEffect;
  const catalogItem = SLIDE_ANIMATION_CATALOG.find((a) => a.id === effect);
  const category = (r.category as SlideAnimationCategory) || catalogItem?.category || 'entrance';
  return {
    id: typeof r.id === 'string' && r.id ? r.id : `${idPrefix}-${Date.now()}`,
    category,
    effect,
    direction: r.direction as SlideAnimationDirection | undefined,
    trigger: (r.trigger as SlideAnimationConfig['trigger']) || 'on_click',
    durationMs: typeof r.durationMs === 'number' ? r.durationMs : catalogItem?.defaultDurationMs || 500,
    delayMs: typeof r.delayMs === 'number' ? r.delayMs : 0,
    motionX: typeof r.motionX === 'number' ? r.motionX : undefined,
    motionY: typeof r.motionY === 'number' ? r.motionY : undefined,
    order: typeof r.order === 'number' ? r.order : existingMaxOrder + 1,
  };
}

/**
 * Resolves an element index robustly across exact IDs, numeric indices,
 * semantic roles (title, subtitle, body, text, image, chart, table, shape, equation, code, latest),
 * or partial content/alt matching — preventing spurious "Target element not found" failures.
 */
export function resolveSlideElementIndex(
  elements: SlideElement[],
  elementIdRaw?: unknown,
  elementIndexRaw?: unknown,
  elementTypeRaw?: unknown
): number {
  if (!elements || elements.length === 0) return -1;

  if (typeof elementIdRaw === 'string' && elementIdRaw.trim()) {
    const target = elementIdRaw.trim();
    const exact = elements.findIndex((e) => e.id === target);
    if (exact >= 0) return exact;

    if (/^\d+$/.test(target)) {
      const n = Number(target);
      if (n >= 0 && n < elements.length) return n;
    }

    const lower = target.toLowerCase();
    if (lower === 'latest' || lower === 'last') return elements.length - 1;
    if (lower === 'first') return 0;

    const roleToType: Record<string, SlideElement['type'][]> = {
      title: ['title'],
      heading: ['title'],
      subtitle: ['subtitle'],
      body: ['text', 'subtitle'],
      text: ['text', 'subtitle'],
      content: ['text', 'subtitle'],
      image: ['image'],
      picture: ['image'],
      photo: ['image'],
      img: ['image'],
      chart: ['chart'],
      graph: ['chart'],
      table: ['table'],
      shape: ['shape'],
      equation: ['equation'],
      math: ['equation'],
      code: ['code'],
      link: ['link'],
    };

    for (const [role, types] of Object.entries(roleToType)) {
      if (lower === role || lower.startsWith(`${role}_`) || lower.endsWith(`_${role}`)) {
        const matchByRole = elements.findIndex((e) => types.includes(e.type));
        if (matchByRole >= 0) return matchByRole;
      }
    }

    const byContent = elements.findIndex(
      (e) =>
        (e.content && e.content.toLowerCase().includes(lower)) ||
        (e.imageAlt && e.imageAlt.toLowerCase().includes(lower))
    );
    if (byContent >= 0) return byContent;
  }

  if (typeof elementIndexRaw === 'number' && Number.isFinite(elementIndexRaw)) {
    return Math.max(0, Math.min(elements.length - 1, Math.floor(elementIndexRaw)));
  }

  if (typeof elementTypeRaw === 'string' && elementTypeRaw.trim()) {
    const t = elementTypeRaw.trim().toLowerCase();
    const idx = elements.findIndex((e) => e.type.toLowerCase() === t);
    if (idx >= 0) return idx;
  }

  // Fallback when caller omitted ID: return 0 only if no explicit non-matching ID was forced, or last image/element
  if (elementIdRaw === undefined || elementIdRaw === '') {
    return 0;
  }

  return -1;
}

function summarizeSlideElements(elements: SlideElement[]) {
  return elements.map((e, i) => ({
    index: i,
    id: e.id,
    type: e.type,
    shapeKind: e.shapeKind,
    contentPreview: (e.type === 'image' ? e.imageAlt || '[image]' : e.content || '').slice(0, 60),
    x: e.x,
    y: e.y,
    width: e.width,
    height: e.height,
    zIndex: e.zIndex ?? 1,
    hasAnimation: Boolean(e.animation || (e.animations && e.animations.length > 0)),
  }));
}

export function summarizePresentationDoc(doc: PresentationItem) {
  return {
    title: doc.title,
    aspectRatio: doc.aspectRatio || '16:9',
    theme: doc.theme || 'docium_emerald',
    slideNumberConfig: doc.slideNumberConfig || { enabled: false },
    slideCount: doc.slides.length,
    slides: doc.slides.map((s, idx) => ({
      index: idx,
      slideNumber: idx + 1,
      id: s.id,
      title: s.title,
      sectionName: s.sectionName,
      layout: s.layout || 'title_content',
      hasBgImage: Boolean(s.bgImage),
      transition: s.transition?.type || 'none',
      transitionDirection: s.transition?.direction,
      transitionContentOnly: s.transition?.contentOnly,
      sameBackgroundAsPrevious: idx > 0 ? slidesShareBackground(doc.slides[idx - 1], s) : false,
      elementCount: s.elements.length,
      hasNotes: Boolean(s.notes?.trim()),
      elements: summarizeSlideElements(s.elements),
    })),
  };
}

/**
 * Pure presentation mutation engine that operates on any PresentationItem (client store OR server shadow deck).
 */
export function executeSlideActionOnDoc(
  doc: PresentationItem,
  action: string,
  payload: Record<string, unknown>,
  onCommitDoc: (updates: Partial<PresentationItem>) => void,
  beforeMutate?: () => void,
  hook?: SlideLiveHooks
): EditorActionResult {
  const resolveSlideIdx = (): number => {
    if (typeof payload.slideIndex === 'number') {
      return Math.max(0, Math.min(doc.slides.length - 1, payload.slideIndex));
    }
    if (typeof payload.slideNumber === 'number') {
      return Math.max(0, Math.min(doc.slides.length - 1, payload.slideNumber - 1));
    }
    if (typeof payload.slideId === 'string') {
      const idx = doc.slides.findIndex((s) => s.id === payload.slideId);
      if (idx >= 0) return idx;
    }
    return 0;
  };

  try {
    switch (action) {
      case 'compose_slide': {
        beforeMutate?.();
        const themeId = (typeof payload.theme === 'string' && payload.theme.trim()
          ? payload.theme.trim()
          : doc.theme || 'docium_emerald') as SlideThemeId;

        const blueprint: SlideBlueprintInput = {
          ...(payload as unknown as SlideBlueprintInput),
          theme: themeId,
        };
        const composed = compileSlideBlueprint(blueprint);

        const mode =
          payload.mode === 'replace' || payload.replaceSlide === true
            ? 'replace'
            : payload.mode === 'add'
            ? 'add'
            : typeof payload.slideNumber === 'number' && payload.slideNumber >= 1 && payload.slideNumber <= doc.slides.length
            ? 'replace'
            : 'add';

        const nextSlides = [...doc.slides];
        let targetIdx = nextSlides.length;

        if (mode === 'replace') {
          targetIdx = resolveSlideIdx();
          if (nextSlides[targetIdx]) {
            // Preserve existing slide id if replacing and no override was passed
            if (!payload.slideId && nextSlides[targetIdx].id) {
              composed.id = nextSlides[targetIdx].id;
            }
            nextSlides[targetIdx] = composed;
          } else {
            nextSlides.push(composed);
            targetIdx = nextSlides.length - 1;
          }
        } else {
          const pos = typeof payload.position === 'number'
            ? Math.max(0, Math.min(nextSlides.length, payload.position - 1))
            : nextSlides.length;
          nextSlides.splice(pos, 0, composed);
          targetIdx = pos;
        }

        const docUpdates: Partial<PresentationItem> = { slides: nextSlides };
        if (payload.applyThemeToDeck === true) {
          docUpdates.theme = themeId;
        }
        if (typeof payload.deckTitle === 'string' && payload.deckTitle.trim()) {
          docUpdates.title = payload.deckTitle.trim();
        }
        onCommitDoc(docUpdates);
        hook?.onSelectSlide?.(targetIdx);
        hook?.onAfterMutation?.();
        return {
          success: true,
          summary: `${mode === 'replace' ? 'Redesigned' : 'Composed'} slide ${targetIdx + 1} ("${composed.title}") using "${blueprint.archetype}" archetype (${composed.elements.length} cohesive elements).`,
          data: {
            slideId: composed.id,
            slideNumber: targetIdx + 1,
            slideIndex: targetIdx,
            slideCount: nextSlides.length,
            archetype: blueprint.archetype,
            theme: themeId,
            elements: summarizeSlideElements(composed.elements),
          },
        };
      }

      case 'compose_animated_sequence': {
        beforeMutate?.();
        const themeId = (typeof payload.theme === 'string' && payload.theme.trim()
          ? payload.theme.trim()
          : doc.theme || 'docium_emerald') as SlideThemeId;

        const resolvedSeqType =
          (typeof payload.sequenceType === 'string' && payload.sequenceType.trim()
            ? payload.sequenceType.trim()
            : typeof payload.sequenceKind === 'string' && payload.sequenceKind.trim()
            ? payload.sequenceKind.trim()
            : 'rotating_wheel') as AnimatedSequenceInput['sequenceType'];

        const seqInput: AnimatedSequenceInput = {
          ...(payload as unknown as AnimatedSequenceInput),
          sequenceType: resolvedSeqType,
          theme: themeId,
        };
        const generatedSlides = compileAnimatedSequence(seqInput);
        if (generatedSlides.length === 0) {
          return { success: false, error: 'Animated sequence generated zero slides.' };
        }

        const nextSlides = [...doc.slides];
        let startIdx = nextSlides.length;

        if (typeof payload.replaceFromSlideNumber === 'number' && payload.replaceFromSlideNumber >= 1) {
          startIdx = Math.max(0, Math.min(nextSlides.length, payload.replaceFromSlideNumber - 1));
          const replaceCount = Math.min(generatedSlides.length, Math.max(0, nextSlides.length - startIdx));
          nextSlides.splice(startIdx, replaceCount, ...generatedSlides);
        } else if (typeof payload.position === 'number') {
          startIdx = Math.max(0, Math.min(nextSlides.length, payload.position - 1));
          nextSlides.splice(startIdx, 0, ...generatedSlides);
        } else {
          nextSlides.push(...generatedSlides);
        }

        const docUpdates: Partial<PresentationItem> = { slides: nextSlides };
        if (payload.applyThemeToDeck === true) {
          docUpdates.theme = themeId;
        }
        if (typeof payload.deckTitle === 'string' && payload.deckTitle.trim()) {
          docUpdates.title = payload.deckTitle.trim();
        }
        onCommitDoc(docUpdates);
        hook?.onSelectSlide?.(startIdx);
        hook?.onAfterMutation?.();

        return {
          success: true,
          summary: `Composed ${generatedSlides.length}-slide "${resolvedSeqType}" Morph sequence (slides ${startIdx + 1}–${startIdx + generatedSlides.length}) with linked morphIds.`,
          data: {
            sequenceKind: resolvedSeqType,
            sequenceType: resolvedSeqType,
            theme: themeId,
            startSlideNumber: startIdx + 1,
            endSlideNumber: startIdx + generatedSlides.length,
            slideCount: nextSlides.length,
            slides: generatedSlides.map((s, idx) => ({
              slideId: s.id,
              slideNumber: startIdx + idx + 1,
              title: s.title,
              elementCount: s.elements.length,
              morphIds: s.elements.filter((e) => e.morphId).map((e) => e.morphId),
            })),
          },
        };
      }

      case 'rename_presentation': {
        const nextTitle = typeof payload.title === 'string' ? payload.title.trim() : '';
        if (!nextTitle) {
          return { success: false, error: 'Missing non-empty presentation title.' };
        }
        beforeMutate?.();
        onCommitDoc({ title: nextTitle });
        hook?.onAfterMutation?.();
        return {
          success: true,
          summary: `Renamed presentation deck to "${nextTitle}".`,
          data: { title: nextTitle },
        };
      }

      case 'compose_motion_deck': {
        beforeMutate?.();
        const themeId = (typeof payload.theme === 'string' && payload.theme.trim()
          ? payload.theme.trim()
          : doc.theme || 'midnight_slate') as SlideThemeId;

        const deckInput: MotionDeckInput = {
          ...(payload as unknown as MotionDeckInput),
          theme: themeId,
        };
        const generatedSlides = compileMotionDeck(deckInput);
        if (generatedSlides.length === 0) {
          return { success: false, error: 'Motion deck generated zero slides. Provide at least 1 slide in "slides".' };
        }

        const nextSlides = [...doc.slides];
        let startIdx = 0;

        if (payload.replaceDeck === true || (payload.replaceFromSlideNumber === 1 && doc.slides.length <= 1)) {
          nextSlides.splice(0, nextSlides.length, ...generatedSlides);
          startIdx = 0;
        } else if (typeof payload.replaceFromSlideNumber === 'number' && payload.replaceFromSlideNumber >= 1) {
          startIdx = Math.max(0, Math.min(nextSlides.length, payload.replaceFromSlideNumber - 1));
          const replaceCount = Math.min(generatedSlides.length, Math.max(0, nextSlides.length - startIdx));
          nextSlides.splice(startIdx, replaceCount, ...generatedSlides);
        } else if (typeof payload.position === 'number') {
          startIdx = Math.max(0, Math.min(nextSlides.length, payload.position - 1));
          nextSlides.splice(startIdx, 0, ...generatedSlides);
        } else {
          startIdx = nextSlides.length;
          nextSlides.push(...generatedSlides);
        }

        const docUpdates: Partial<PresentationItem> = { slides: nextSlides };
        if (payload.applyThemeToDeck !== false) {
          docUpdates.theme = themeId;
        }
        if (typeof payload.deckTitle === 'string' && payload.deckTitle.trim()) {
          docUpdates.title = payload.deckTitle.trim();
        }
        onCommitDoc(docUpdates);
        hook?.onSelectSlide?.(startIdx);
        hook?.onAfterMutation?.();

        return {
          success: true,
          summary: `Choreographed ${generatedSlides.length}-slide motion-designed deck (${deckInput.slides.map((s) => s.sceneType).join(' → ')}) with cross-slide Morph continuity and native animations.`,
          data: {
            deckTitle: docUpdates.title || doc.title,
            theme: themeId,
            startSlideNumber: startIdx + 1,
            endSlideNumber: startIdx + generatedSlides.length,
            slideCount: nextSlides.length,
            slides: generatedSlides.map((s, idx) => ({
              slideId: s.id,
              slideNumber: startIdx + idx + 1,
              title: s.title,
              motionStyle: s.motionStyle,
              transition: s.transition?.type,
              elementCount: s.elements.length,
              morphIds: Array.from(new Set(s.elements.map((e) => e.morphId).filter(Boolean))),
            })),
          },
        };
      }

      case 'add_slide': {
        beforeMutate?.();
        const layout = String(payload.layout || 'title_content') as SlideLayoutType;
        const theme = (doc.theme || 'docium_emerald') as SlideThemeId;
        const insertAt =
          typeof payload.insertAt === 'number'
            ? Math.max(0, Math.min(doc.slides.length, payload.insertAt))
            : doc.slides.length;

        const basePage = createBlankSlidePage(layout, theme, insertAt);
        if (typeof payload.slideId === 'string' && payload.slideId.trim()) {
          basePage.id = payload.slideId.trim();
        }
        if (typeof payload.elementIdPrefix === 'string' && payload.elementIdPrefix.trim()) {
          basePage.elements = basePage.elements.map((el, i) => ({
            ...el,
            id: `${String(payload.elementIdPrefix).trim()}-${i}`,
          }));
        }

        if (typeof payload.title === 'string' && payload.title.trim()) {
          basePage.title = payload.title.trim();
          const titleEl = basePage.elements.find((e) => e.type === 'title');
          if (titleEl) titleEl.content = payload.title.trim();
        }
        if (typeof payload.subtitle === 'string') {
          const subEl = basePage.elements.find((e) => e.type === 'subtitle');
          if (subEl) subEl.content = payload.subtitle;
        }
        if (typeof payload.body === 'string') {
          const bodyEl = basePage.elements.find((e) => e.type === 'text');
          if (bodyEl) bodyEl.content = payload.body;
        }
        if (typeof payload.notes === 'string') basePage.notes = payload.notes;
        if (typeof payload.sectionName === 'string') basePage.sectionName = payload.sectionName || undefined;
        if (typeof payload.bgColor === 'string') basePage.bgColor = payload.bgColor;
        if (typeof payload.bgGradient === 'string') basePage.bgGradient = payload.bgGradient;
        if (typeof payload.bgImage === 'string') basePage.bgImage = payload.bgImage;
        if (payload.bgImageFit === 'cover' || payload.bgImageFit === 'contain') basePage.bgImageFit = payload.bgImageFit;
        if (typeof payload.bgImageOpacity === 'number') basePage.bgImageOpacity = payload.bgImageOpacity;
        if (typeof payload.bgOverlayColor === 'string') basePage.bgOverlayColor = payload.bgOverlayColor;
        if (typeof payload.footerText === 'string') basePage.footerText = payload.footerText;
        if (typeof payload.showSlideNumber === 'boolean') basePage.showSlideNumber = payload.showSlideNumber;

        if (Array.isArray(payload.elements)) {
          let animOrd = 1;
          basePage.elements = (payload.elements as Array<Record<string, unknown>>).map((el, i) => {
            const anim = el.animation
              ? normalizeAnimationInput(el.animation, animOrd - 1, `anim-${basePage.id}-${i}`)
              : undefined;
            if (anim) animOrd = Math.max(animOrd + 1, anim.order + 1);
            return {
              ...el,
              id:
                (typeof el.id === 'string' && el.id) ||
                makeDeterministicId('el', payload.elementIdPrefix, i),
              type: (el.type as SlideElement['type']) || 'text',
              content: String(el.content ?? ''),
              x: typeof el.x === 'number' ? el.x : 8,
              y: typeof el.y === 'number' ? el.y : 15 + i * 20,
              width: typeof el.width === 'number' ? el.width : 84,
              height: typeof el.height === 'number' ? el.height : 18,
              fontSize: typeof el.fontSize === 'number' ? el.fontSize : el.type === 'title' ? 32 : 16,
              bold: el.bold !== undefined ? Boolean(el.bold) : el.type === 'title',
              color: (typeof el.color === 'string' ? el.color : undefined) || getThemeDefinition(theme).bodyColor,
              ...(anim ? { animation: anim, animations: [anim] } : {}),
            } as SlideElement;
          });
        }

        if (typeof payload.transition === 'string') {
          basePage.transition = {
            type: payload.transition as SlideTransitionType,
            durationMs: typeof payload.transitionDurationMs === 'number' ? payload.transitionDurationMs : 500,
            advanceOnClick: true,
          };
        }

        const nextSlides = [...doc.slides];
        nextSlides.splice(insertAt, 0, basePage);
        onCommitDoc({ slides: nextSlides });
        hook?.onSelectSlide?.(insertAt);
        hook?.onAfterMutation?.();
        return {
          success: true,
          summary: `Added slide ${insertAt + 1}: "${basePage.title}".`,
          data: {
            slideId: basePage.id,
            slideNumber: insertAt + 1,
            slideIndex: insertAt,
            slideCount: nextSlides.length,
            elements: summarizeSlideElements(basePage.elements),
          },
        };
      }

      case 'update_slide': {
        const idx = resolveSlideIdx();
        const cur = doc.slides[idx];
        if (!cur) return { success: false, error: 'Target slide not found.' };
        beforeMutate?.();

        const updated: SlidePage = {
          ...cur,
          ...(typeof payload.title === 'string' ? { title: payload.title } : {}),
          ...(typeof payload.notes === 'string' ? { notes: payload.notes } : {}),
          ...(payload.sectionName !== undefined ? { sectionName: payload.sectionName ? String(payload.sectionName) : undefined } : {}),
          ...(typeof payload.bgColor === 'string' ? { bgColor: payload.bgColor } : {}),
          ...(payload.bgGradient !== undefined ? { bgGradient: payload.bgGradient ? String(payload.bgGradient) : undefined } : {}),
          ...(payload.bgImage !== undefined ? { bgImage: payload.bgImage ? String(payload.bgImage) : undefined } : {}),
          ...(payload.bgImageFit === 'cover' || payload.bgImageFit === 'contain' ? { bgImageFit: payload.bgImageFit as 'cover' | 'contain' } : {}),
          ...(typeof payload.bgImageOpacity === 'number' ? { bgImageOpacity: payload.bgImageOpacity } : {}),
          ...(payload.bgOverlayColor !== undefined ? { bgOverlayColor: payload.bgOverlayColor ? String(payload.bgOverlayColor) : undefined } : {}),
          ...(typeof payload.footerText === 'string' ? { footerText: payload.footerText } : {}),
          ...(typeof payload.showSlideNumber === 'boolean' ? { showSlideNumber: payload.showSlideNumber } : {}),
          ...(typeof payload.hidden === 'boolean' ? { hidden: payload.hidden } : {}),
        };

        if (typeof payload.title === 'string') {
          const hasTitleEl = updated.elements.some((e) => e.type === 'title');
          if (hasTitleEl) {
            updated.elements = updated.elements.map((e) =>
              e.type === 'title' ? { ...e, content: String(payload.title) } : e
            );
          }
        }
        if (typeof payload.body === 'string') {
          const hasBodyEl = updated.elements.some((e) => e.type === 'text' || e.type === 'subtitle');
          if (hasBodyEl) {
            let done = false;
            updated.elements = updated.elements.map((e) => {
              if (!done && (e.type === 'text' || e.type === 'subtitle')) {
                done = true;
                return { ...e, content: String(payload.body) };
              }
              return e;
            });
          }
        }

        const nextSlides = [...doc.slides];
        nextSlides[idx] = updated;
        onCommitDoc({ slides: nextSlides });
        hook?.onSelectSlide?.(idx);
        hook?.onAfterMutation?.();
        return {
          success: true,
          summary: `Updated slide ${idx + 1} ("${updated.title}").`,
          data: { slideNumber: idx + 1, elements: summarizeSlideElements(updated.elements) },
        };
      }

      case 'delete_slide': {
        if (doc.slides.length <= 1) {
          return { success: false, error: 'Cannot delete the only remaining slide.' };
        }
        const idx = resolveSlideIdx();
        beforeMutate?.();
        const nextSlides = doc.slides.filter((_, i) => i !== idx);
        onCommitDoc({ slides: nextSlides });
        hook?.onSelectSlide?.(Math.min(idx, nextSlides.length - 1));
        hook?.onAfterMutation?.();
        return { success: true, summary: `Deleted slide ${idx + 1}.`, data: { slideCount: nextSlides.length } };
      }

      case 'duplicate_slide': {
        const idx = resolveSlideIdx();
        const target = doc.slides[idx];
        if (!target) return { success: false, error: 'Target slide not found.' };
        beforeMutate?.();
        const clone: SlidePage = {
          ...JSON.parse(JSON.stringify(target)),
          id: makeDeterministicId('slide', payload.slideId),
          title: `${target.title} (Copy)`,
          elements: target.elements.map((el, i) => ({
            ...JSON.parse(JSON.stringify(el)),
            id: makeDeterministicId('el', payload.elementIdPrefix, i),
          })),
        };
        const nextSlides = [...doc.slides];
        nextSlides.splice(idx + 1, 0, clone);
        onCommitDoc({ slides: nextSlides });
        hook?.onSelectSlide?.(idx + 1);
        hook?.onAfterMutation?.();
        return {
          success: true,
          summary: `Duplicated slide ${idx + 1}.`,
          data: { slideId: clone.id, slideNumber: idx + 2, elements: summarizeSlideElements(clone.elements) },
        };
      }

      case 'reorder_slides': {
        const fromIdx = Number(payload.fromIndex ?? 0);
        const toIdx = Number(payload.toIndex ?? 0);
        if (fromIdx < 0 || fromIdx >= doc.slides.length || toIdx < 0 || toIdx >= doc.slides.length) {
          return { success: false, error: 'Invalid slide reorder indices.' };
        }
        beforeMutate?.();
        const nextSlides = [...doc.slides];
        const [moved] = nextSlides.splice(fromIdx, 1);
        nextSlides.splice(toIdx, 0, moved);
        onCommitDoc({ slides: nextSlides });
        hook?.onSelectSlide?.(toIdx);
        hook?.onAfterMutation?.();
        return { success: true, summary: `Moved slide from ${fromIdx + 1} to ${toIdx + 1}.` };
      }

      case 'set_slide_layout': {
        const idx = resolveSlideIdx();
        const target = doc.slides[idx];
        if (!target) return { success: false, error: 'Slide not found.' };
        beforeMutate?.();
        const layout = String(payload.layout || 'title_content') as SlideLayoutType;
        const themeId = (target.theme || doc.theme || 'docium_emerald') as SlideThemeId;
        const preserveContent = payload.preserveContent !== false;
        let nextEls = createElementsForLayout(layout, themeId, idx);
        if (typeof payload.elementIdPrefix === 'string' && payload.elementIdPrefix.trim()) {
          nextEls = nextEls.map((el, i) => ({
            ...el,
            id: `${String(payload.elementIdPrefix).trim()}-${i}`,
          }));
        }
        if (preserveContent) {
          const exTitle = target.elements.find((e) => e.type === 'title')?.content;
          const exSub = target.elements.find((e) => e.type === 'subtitle')?.content;
          const exBodies = target.elements.filter((e) => e.type === 'text').map((e) => e.content);
          let bPtr = 0;
          nextEls = nextEls.map((el) => {
            if (el.type === 'title' && exTitle) return { ...el, content: exTitle };
            if (el.type === 'subtitle' && exSub) return { ...el, content: exSub };
            if (el.type === 'text' && exBodies[bPtr]) return { ...el, content: exBodies[bPtr++] };
            return el;
          });
        }
        const nextSlides = [...doc.slides];
        nextSlides[idx] = { ...target, layout, elements: nextEls };
        onCommitDoc({ slides: nextSlides });
        hook?.onSelectSlide?.(idx);
        hook?.onAfterMutation?.();
        return {
          success: true,
          summary: `Applied layout "${layout}" to slide ${idx + 1}.`,
          data: { slideNumber: idx + 1, elements: summarizeSlideElements(nextEls) },
        };
      }

      case 'apply_presentation_theme': {
        const themeId = String(payload.theme || 'docium_emerald') as SlideThemeId;
        const theme = getThemeDefinition(themeId);
        beforeMutate?.();
        const nextSlides = doc.slides.map((sl) => {
          const hasPhotoScrim = Boolean(sl.bgImage && (sl.bgOverlayGradient || sl.bgOverlayColor));
          return {
            ...sl,
            theme: themeId,
            bgColor: theme.bgColor,
            bgGradient: theme.bgGradient,
            elements: sl.elements.map((el) => {
              if (el.type === 'table' && el.tableData) {
                return {
                  ...el,
                  tableData: {
                    ...el.tableData,
                    accentColor: theme.tableHeaderBg,
                    headerTextColor: theme.tableHeaderText,
                    rowBg: theme.tableRowBg,
                    altRowBg: theme.tableRowAltBg,
                    textColor: theme.tableText,
                    borderColor: theme.tableBorder,
                    themeMode: theme.isDark ? ('dark' as const) : ('light' as const),
                  },
                };
              }
              if (el.type === 'chart' && el.chartData) {
                return {
                  ...el,
                  bgColor: theme.chartBg,
                  borderColor: theme.surfaceBorder,
                  chartData: {
                    ...el.chartData,
                    themeMode: theme.isDark ? ('dark' as const) : ('light' as const),
                    bgColor: theme.chartBg,
                    textColor: theme.chartTextColor,
                    gridColor: theme.chartGridColor,
                    palette: theme.chartPalette,
                  },
                };
              }
              if (el.type === 'card') {
                return {
                  ...el,
                  bgColor: hasPhotoScrim ? el.bgColor : theme.surfaceBg,
                  borderColor: hasPhotoScrim ? el.borderColor : theme.surfaceBorder,
                  color: hasPhotoScrim ? el.color : theme.titleColor,
                  fontFamily: theme.fontBody,
                };
              }
              return {
                ...el,
                color: hasPhotoScrim
                  ? el.color || '#FFFFFF'
                  : el.type === 'title'
                  ? theme.titleColor
                  : el.type === 'subtitle'
                  ? theme.mutedColor
                  : theme.bodyColor,
                fontFamily: el.type === 'title' ? theme.fontTitle : theme.fontBody,
              };
            }),
          };
        });
        onCommitDoc({ theme: themeId, slides: nextSlides });
        hook?.onAfterMutation?.();
        return { success: true, summary: `Applied "${theme.name}" theme across ${nextSlides.length} slide(s).` };
      }

      case 'set_slide_background': {
        const idx = resolveSlideIdx();
        beforeMutate?.();
        const applyAll = Boolean(payload.applyToAll);
        const bgImageVal = typeof payload.bgImage === 'string' && payload.bgImage.trim() ? payload.bgImage.trim() : undefined;
        const clearImg = Boolean(payload.clearBgImage);
        const nextSlides = doc.slides.map((sl, i) => {
          if (!applyAll && i !== idx) return sl;
          const slTheme = getThemeDefinition(sl.theme || doc.theme);
          const hasExplicitOverlay =
            typeof payload.bgOverlayColor === 'string' || typeof payload.bgOverlayGradient === 'string';
          return {
            ...sl,
            ...(typeof payload.bgColor === 'string' ? { bgColor: payload.bgColor } : {}),
            ...(payload.bgGradient !== undefined ? { bgGradient: payload.bgGradient ? String(payload.bgGradient) : undefined } : {}),
            ...(clearImg
              ? { bgImage: undefined, bgOverlayColor: undefined, bgOverlayGradient: undefined }
              : bgImageVal
              ? {
                  bgImage: bgImageVal,
                  bgImageFit: (payload.bgImageFit === 'contain' ? 'contain' : 'cover') as 'cover' | 'contain',
                  bgImageOpacity: typeof payload.bgImageOpacity === 'number' ? payload.bgImageOpacity : 1,
                  bgOverlayColor: typeof payload.bgOverlayColor === 'string' ? payload.bgOverlayColor : undefined,
                  bgOverlayGradient:
                    typeof payload.bgOverlayGradient === 'string'
                      ? payload.bgOverlayGradient
                      : !hasExplicitOverlay && payload.noScrim !== true
                      ? slTheme.scrimLeft
                      : undefined,
                }
              : {
                  ...(payload.bgImageFit === 'cover' || payload.bgImageFit === 'contain'
                    ? { bgImageFit: payload.bgImageFit as 'cover' | 'contain' }
                    : {}),
                  ...(typeof payload.bgImageOpacity === 'number' ? { bgImageOpacity: payload.bgImageOpacity } : {}),
                  ...(payload.bgOverlayColor !== undefined ? { bgOverlayColor: payload.bgOverlayColor ? String(payload.bgOverlayColor) : undefined } : {}),
                  ...(payload.bgOverlayGradient !== undefined
                    ? { bgOverlayGradient: payload.bgOverlayGradient ? String(payload.bgOverlayGradient) : undefined }
                    : {}),
                }),
          };
        });
        onCommitDoc({ slides: nextSlides });
        hook?.onSelectSlide?.(idx);
        hook?.onAfterMutation?.();
        return {
          success: true,
          summary: bgImageVal
            ? `Set background image${applyAll ? ' across all slides' : ` on slide ${idx + 1}`}.`
            : applyAll
            ? 'Updated background across all slides.'
            : `Updated slide ${idx + 1} background.`,
        };
      }

      case 'add_slide_element': {
        const idx = resolveSlideIdx();
        const target = doc.slides[idx];
        if (!target) return { success: false, error: 'Target slide not found.' };
        beforeMutate?.();
        const maxOrd = target.elements.reduce((m, el) => Math.max(m, el.animation?.order || 0), 0);
        const anim = normalizeAnimationInput(payload.animation, maxOrd, `anim-${idx}`);
        const newEl: SlideElement = {
          id: makeDeterministicId('el', payload.elementId),
          type: String(payload.type || 'text') as SlideElement['type'],
          shapeKind: payload.shapeKind as SlideShapeKind | undefined,
          content: String(payload.content ?? ''),
          x: typeof payload.x === 'number' ? payload.x : 15,
          y: typeof payload.y === 'number' ? payload.y : 30,
          width: typeof payload.width === 'number' ? payload.width : 50,
          height: typeof payload.height === 'number' ? payload.height : 25,
          rotation: typeof payload.rotation === 'number' ? payload.rotation : undefined,
          zIndex: typeof payload.zIndex === 'number' ? payload.zIndex : undefined,
          opacity: typeof payload.opacity === 'number' ? payload.opacity : undefined,
          fontFamily: typeof payload.fontFamily === 'string' ? payload.fontFamily : undefined,
          fontSize: typeof payload.fontSize === 'number' ? payload.fontSize : 18,
          bold: Boolean(payload.bold),
          italic: Boolean(payload.italic),
          underline: Boolean(payload.underline),
          color: typeof payload.color === 'string' ? payload.color : undefined,
          bgColor: typeof payload.bgColor === 'string' ? payload.bgColor : undefined,
          gradient: typeof payload.gradient === 'string' ? payload.gradient : undefined,
          borderColor: typeof payload.borderColor === 'string' ? payload.borderColor : undefined,
          borderWidth: typeof payload.borderWidth === 'number' ? payload.borderWidth : undefined,
          borderStyle: (payload.borderStyle as SlideElement['borderStyle']) || undefined,
          borderRadius: typeof payload.borderRadius === 'number' ? payload.borderRadius : undefined,
          shadow: (payload.shadow as SlideElement['shadow']) || undefined,
          textAlign: (payload.textAlign as SlideElement['textAlign']) || 'left',
          verticalAlign: (payload.verticalAlign as SlideElement['verticalAlign']) || undefined,
          lineHeight: typeof payload.lineHeight === 'number' ? payload.lineHeight : undefined,
          letterSpacing: typeof payload.letterSpacing === 'number' ? payload.letterSpacing : undefined,
          listType: (payload.listType as SlideElement['listType']) || undefined,
          tableData: payload.tableData as SlideTableData | undefined,
          chartData: payload.chartData as SlideChartData | undefined,
          href: typeof payload.href === 'string' ? payload.href : undefined,
          morphId: typeof payload.morphId === 'string' && payload.morphId.trim() ? payload.morphId.trim() : undefined,
          clipShape: (payload.clipShape as SlideClipShape | undefined) || undefined,
          ...(anim ? { animation: anim, animations: [anim] } : {}),
        };
        const nextSlides = [...doc.slides];
        nextSlides[idx] = { ...target, elements: [...target.elements, newEl] };
        onCommitDoc({ slides: nextSlides });
        hook?.onSelectSlide?.(idx);
        hook?.onAfterMutation?.();
        return {
          success: true,
          summary: `Added ${newEl.type} element (${newEl.id}) to slide ${idx + 1}.`,
          data: { elementId: newEl.id, slideNumber: idx + 1 },
        };
      }

      case 'update_slide_element': {
        const idx = resolveSlideIdx();
        const target = doc.slides[idx];
        if (!target) return { success: false, error: 'Target slide not found.' };
        const elIdx = resolveSlideElementIndex(
          target.elements,
          payload.elementId,
          payload.elementIndex,
          payload.elementType
        );
        if (elIdx < 0 || elIdx >= target.elements.length) {
          return {
            success: false,
            error: `Target element not found on slide ${idx + 1} (available IDs: ${target.elements.map((e) => `${e.id}[${e.type}]`).join(', ')}).`,
          };
        }
        beforeMutate?.();
        const patch = {
          ...(payload.patch && typeof payload.patch === 'object'
            ? (payload.patch as Record<string, unknown>)
            : payload),
        };
        delete patch.slideIndex;
        delete patch.slideNumber;
        delete patch.elementId;
        delete patch.elementIndex;
        delete patch.elementType;
        delete patch.documentId;

        const maxOrd = target.elements.reduce((m, el) => Math.max(m, el.animation?.order || 0), 0);
        if (patch.animation && typeof patch.animation === 'object') {
          const anim = normalizeAnimationInput(patch.animation, maxOrd, `anim-${idx}`);
          if (anim) {
            patch.animation = anim;
            patch.animations = [anim];
          }
        }

        const nextEls = [...target.elements];
        nextEls[elIdx] = { ...nextEls[elIdx], ...(patch as Partial<SlideElement>) };
        const nextSlides = [...doc.slides];
        nextSlides[idx] = { ...target, elements: nextEls };
        onCommitDoc({ slides: nextSlides });
        hook?.onSelectSlide?.(idx);
        hook?.onAfterMutation?.();
        return {
          success: true,
          summary: `Updated element ${nextEls[elIdx].id} on slide ${idx + 1}.`,
          data: { elementId: nextEls[elIdx].id, slideNumber: idx + 1 },
        };
      }

      case 'delete_slide_element': {
        const idx = resolveSlideIdx();
        const target = doc.slides[idx];
        if (!target) return { success: false, error: 'Target slide not found.' };
        const elIdx = resolveSlideElementIndex(
          target.elements,
          payload.elementId,
          payload.elementIndex,
          payload.elementType
        );
        if (elIdx < 0) return { success: false, error: 'Target element not found on slide.' };
        const removedId = target.elements[elIdx].id;
        beforeMutate?.();
        const nextSlides = [...doc.slides];
        nextSlides[idx] = { ...target, elements: target.elements.filter((_, i) => i !== elIdx) };
        onCommitDoc({ slides: nextSlides });
        hook?.onAfterMutation?.();
        return { success: true, summary: `Deleted element ${removedId} from slide ${idx + 1}.` };
      }

      case 'set_slide_transition': {
        const idx = resolveSlideIdx();
        const applyAll = Boolean(payload.applyToAll);
        const trType = String(payload.transition || 'fade') as SlideTransitionType;
        const durationMs = typeof payload.durationMs === 'number' ? payload.durationMs : 500;
        const requestedDirection = payload.direction as 'left' | 'right' | 'top' | 'bottom' | undefined;
        const contentOnly =
          typeof payload.contentOnly === 'boolean' ? (payload.contentOnly as boolean) : undefined;
        const forceDirection = payload.forceDirection === true;
        beforeMutate?.();

        const notes: string[] = [];
        let nextSlides = doc.slides.map((sl, i) => {
          if (!(applyAll || i === idx)) return sl;
          const candidate: SlidePage = {
            ...sl,
            transition: {
              type: trType,
              durationMs,
              direction: requestedDirection,
              contentOnly,
              advanceOnClick: payload.advanceOnClick !== undefined ? Boolean(payload.advanceOnClick) : true,
              advanceAfterMs: typeof payload.advanceAfterMs === 'number' ? payload.advanceAfterMs : undefined,
            },
          };
          // Read the neighbouring slide before committing a direction (never apply blindly)
          if (!forceDirection && i > 0) {
            const res = reconcileTransitionDirection(doc.slides[i - 1], candidate, i, i + 1);
            if (res.corrected && res.transition) {
              notes.push(
                `slide ${i + 1}: direction ${requestedDirection || 'unset'} → ${res.transition.direction} (${res.analysis?.reason})`
              );
              return { ...candidate, transition: res.transition };
            }
          }
          return candidate;
        });

        // Optional deck-wide re-check of every directional transition against real slide layout
        if (payload.autoFixAll === true) {
          const fixed = autoFixDeckTransitionDirections(nextSlides);
          nextSlides = fixed.slides;
          fixed.fixes.forEach((f) =>
            notes.push(`slide ${f.slideNumber}: direction ${f.from || 'unset'} → ${f.to} (${f.reason})`)
          );
        }

        onCommitDoc({ slides: nextSlides });
        hook?.onAfterMutation?.();
        return {
          success: true,
          summary: `Set "${trType}" transition (${durationMs}ms)${applyAll ? ' across all slides' : ` on slide ${idx + 1}`}.${
            notes.length ? ` Auto-corrected from slide layout: ${notes.join('; ')}` : ''
          }`,
          data: { autoCorrections: notes },
        };
      }

      case 'analyze_slide_transitions': {
        const analyses = doc.slides.slice(1).map((s, i) => ({
          ...analyzeSlidePair(doc.slides[i], s, i + 1, i + 2),
          currentTransition: s.transition?.type || 'none',
          currentDirection: s.transition?.direction,
          currentContentOnly: s.transition?.contentOnly,
        }));
        return {
          success: true,
          summary: `Analyzed ${analyses.length} slide transition(s) from actual element layout.`,
          data: { analyses },
        };
      }

      case 'set_element_animation': {
        const idx = resolveSlideIdx();
        const target = doc.slides[idx];
        if (!target) return { success: false, error: 'Target slide not found.' };
        if (target.elements.length === 0) return { success: false, error: `Slide ${idx + 1} has no elements to animate.` };

        let targetIndices: number[] = [];
        if (payload.applyToSlide === true) {
          targetIndices = target.elements.map((_, i) => i);
        } else if (Array.isArray(payload.elementIds) && payload.elementIds.length > 0) {
          for (const eid of payload.elementIds) {
            const ri = resolveSlideElementIndex(target.elements, eid);
            if (ri >= 0 && !targetIndices.includes(ri)) targetIndices.push(ri);
          }
        } else {
          const singleIdx = resolveSlideElementIndex(
            target.elements,
            payload.elementId,
            payload.elementIndex,
            payload.elementType
          );
          if (singleIdx >= 0) targetIndices = [singleIdx];
        }

        if (targetIndices.length === 0) {
          return {
            success: false,
            error: `Target element not found on slide ${idx + 1} (available IDs: ${target.elements.map((e) => `${e.id}[${e.type}]`).join(', ')}).`,
          };
        }
        beforeMutate?.();

        const nextEls = [...target.elements];
        if (payload.remove === true) {
          for (const ei of targetIndices) {
            nextEls[ei] = { ...nextEls[ei], animation: undefined, animations: undefined };
          }
          const nextSlides = [...doc.slides];
          nextSlides[idx] = { ...target, elements: nextEls };
          onCommitDoc({ slides: nextSlides });
          hook?.onSelectSlide?.(idx);
          hook?.onAfterMutation?.();
          return { success: true, summary: `Removed animation from ${targetIndices.length} element(s) on slide ${idx + 1}.` };
        }

        const effect = String(payload.effect || 'fade') as SlideAnimationEffect;
        const catalogItem = SLIDE_ANIMATION_CATALOG.find((a) => a.id === effect);
        const category = (payload.category as SlideAnimationCategory) || catalogItem?.category || 'entrance';
        let nextOrder =
          target.elements.reduce(
            (m, el) => Math.max(m, el.animation?.order || 0, ...(el.animations || []).map((a) => a.order || 0)),
            0
          ) + 1;

        for (let k = 0; k < targetIndices.length; k++) {
          const ei = targetIndices[k];
          const ord = typeof payload.order === 'number' ? payload.order + k : nextOrder++;
          const anim: SlideAnimationConfig = {
            id: `anim-${Date.now()}-${k}`,
            category,
            effect,
            direction: payload.direction as SlideAnimationDirection | undefined,
            trigger:
              k > 0 && payload.staggerAfterPrevious
                ? 'after_previous'
                : (payload.trigger as SlideAnimationConfig['trigger']) || 'on_click',
            durationMs: typeof payload.durationMs === 'number' ? payload.durationMs : catalogItem?.defaultDurationMs || 500,
            delayMs: typeof payload.delayMs === 'number' ? payload.delayMs : k * (typeof payload.staggerDelayMs === 'number' ? payload.staggerDelayMs : 0),
            motionX: typeof payload.motionX === 'number' ? payload.motionX : undefined,
            motionY: typeof payload.motionY === 'number' ? payload.motionY : undefined,
            order: ord,
          };
          nextEls[ei] = {
            ...nextEls[ei],
            animation: anim,
            animations: payload.append ? [...(nextEls[ei].animations || []), anim] : [anim],
          };
        }

        const nextSlides = [...doc.slides];
        nextSlides[idx] = { ...target, elements: nextEls };
        onCommitDoc({ slides: nextSlides });
        hook?.onSelectSlide?.(idx);
        hook?.onAfterMutation?.();
        return {
          success: true,
          summary: `Applied "${catalogItem?.name || effect}" (${category}) animation to ${targetIndices.length} element(s) on slide ${idx + 1}.`,
          data: { animatedElementIds: targetIndices.map((i) => nextEls[i].id) },
        };
      }

      case 'insert_slide_table': {
        const idx = resolveSlideIdx();
        const target = doc.slides[idx];
        if (!target) return { success: false, error: 'Target slide not found.' };
        const rows = Array.isArray(payload.rows) ? (payload.rows as string[][]) : [['Header 1', 'Header 2'], ['Row 1A', 'Row 1B']];
        beforeMutate?.();
        const maxOrd = target.elements.reduce((m, el) => Math.max(m, el.animation?.order || 0), 0);
        const anim = normalizeAnimationInput(payload.animation, maxOrd, `anim-tbl-${idx}`);
        const slTheme = getThemeDefinition(target.theme || doc.theme);
        const tableEl: SlideElement = {
          id: makeDeterministicId('el-tbl', payload.elementId),
          type: 'table',
          content: '',
          x: typeof payload.x === 'number' ? payload.x : 8,
          y: typeof payload.y === 'number' ? payload.y : 26,
          width: typeof payload.width === 'number' ? payload.width : 84,
          height: typeof payload.height === 'number' ? payload.height : 55,
          borderRadius: 10,
          tableData: {
            rows,
            headerRow: payload.headerRow !== false,
            accentColor: typeof payload.accentColor === 'string' ? payload.accentColor : slTheme.tableHeaderBg,
            headerTextColor: slTheme.tableHeaderText,
            rowBg: slTheme.tableRowBg,
            altRowBg: slTheme.tableRowAltBg,
            textColor: slTheme.tableText,
            borderColor: slTheme.tableBorder,
            themeMode: slTheme.isDark ? 'dark' : 'light',
            striped: true,
          },
          ...(anim ? { animation: anim, animations: [anim] } : {}),
        };
        const nextSlides = [...doc.slides];
        nextSlides[idx] = { ...target, elements: [...target.elements, tableEl] };
        onCommitDoc({ slides: nextSlides });
        hook?.onSelectSlide?.(idx);
        hook?.onAfterMutation?.();
        return {
          success: true,
          summary: `Inserted ${rows.length}×${rows[0]?.length || 0} table (${tableEl.id}) on slide ${idx + 1}.`,
          data: { elementId: tableEl.id, slideNumber: idx + 1 },
        };
      }

      case 'insert_slide_chart': {
        const idx = resolveSlideIdx();
        const target = doc.slides[idx];
        if (!target) return { success: false, error: 'Target slide not found.' };
        beforeMutate?.();
        const maxOrd = target.elements.reduce((m, el) => Math.max(m, el.animation?.order || 0), 0);
        const anim = normalizeAnimationInput(payload.animation, maxOrd, `anim-cht-${idx}`);
        const slTheme = getThemeDefinition(target.theme || doc.theme);
        const chartData: SlideChartData = {
          chartType: (payload.chartType as SlideChartData['chartType']) || 'bar',
          title: String(payload.title || 'Performance Metrics'),
          categories: Array.isArray(payload.categories) ? (payload.categories as string[]) : ['Q1', 'Q2', 'Q3', 'Q4'],
          series: Array.isArray(payload.series)
            ? (payload.series as SlideChartData['series'])
            : [{ name: 'Metric', values: [42, 68, 84, 96], color: slTheme.chartPalette[0] }],
          themeMode: slTheme.isDark ? 'dark' : 'light',
          bgColor: slTheme.chartBg,
          textColor: slTheme.chartTextColor,
          gridColor: slTheme.chartGridColor,
          palette: slTheme.chartPalette,
        };
        const chartEl: SlideElement = {
          id: makeDeterministicId('el-cht', payload.elementId),
          type: 'chart',
          content: chartData.title || 'Chart',
          x: typeof payload.x === 'number' ? payload.x : 10,
          y: typeof payload.y === 'number' ? payload.y : 26,
          width: typeof payload.width === 'number' ? payload.width : 80,
          height: typeof payload.height === 'number' ? payload.height : 60,
          bgColor: slTheme.chartBg,
          borderColor: slTheme.surfaceBorder,
          borderWidth: 1,
          borderRadius: 12,
          chartData,
          ...(anim ? { animation: anim, animations: [anim] } : {}),
        };
        const nextSlides = [...doc.slides];
        nextSlides[idx] = { ...target, elements: [...target.elements, chartEl] };
        onCommitDoc({ slides: nextSlides });
        hook?.onSelectSlide?.(idx);
        hook?.onAfterMutation?.();
        return {
          success: true,
          summary: `Inserted ${chartData.chartType} chart (${chartEl.id}) on slide ${idx + 1}.`,
          data: { elementId: chartEl.id, slideNumber: idx + 1 },
        };
      }

      case 'insert_slide_image': {
        const idx = resolveSlideIdx();
        const target = doc.slides[idx];
        if (!target) return { success: false, error: 'Target slide not found.' };
        const src = String(payload.src || payload.url || '');
        if (!src) return { success: false, error: 'Missing image src/url.' };
        beforeMutate?.();
        const maxOrd = target.elements.reduce((m, el) => Math.max(m, el.animation?.order || 0), 0);
        const anim = normalizeAnimationInput(payload.animation, maxOrd, `anim-img-${idx}`);
        const imgEl: SlideElement = {
          id: makeDeterministicId('el-img', payload.elementId),
          type: 'image',
          content: src,
          imageAlt: String(payload.alt || 'Slide image'),
          imageFit: (payload.fit as 'contain' | 'cover' | 'fill') || 'contain',
          x: typeof payload.x === 'number' ? payload.x : 48,
          y: typeof payload.y === 'number' ? payload.y : 22,
          width: typeof payload.width === 'number' ? payload.width : 44,
          height: typeof payload.height === 'number' ? payload.height : 62,
          borderRadius: typeof payload.borderRadius === 'number' ? payload.borderRadius : 8,
          opacity: typeof payload.opacity === 'number' ? payload.opacity : undefined,
          rotation: typeof payload.rotation === 'number' ? payload.rotation : undefined,
          zIndex: typeof payload.zIndex === 'number' ? payload.zIndex : undefined,
          shadow: (payload.shadow as SlideElement['shadow']) || undefined,
          morphId: typeof payload.morphId === 'string' && payload.morphId.trim() ? payload.morphId.trim() : undefined,
          clipShape: (payload.clipShape as SlideClipShape | undefined) || undefined,
          imageZoom: typeof payload.imageZoom === 'number' ? payload.imageZoom : undefined,
          imageOffsetX: typeof payload.imageOffsetX === 'number' ? payload.imageOffsetX : undefined,
          imageOffsetY: typeof payload.imageOffsetY === 'number' ? payload.imageOffsetY : undefined,
          ...(anim ? { animation: anim, animations: [anim] } : {}),
        };
        const nextSlides = [...doc.slides];
        nextSlides[idx] = { ...target, elements: [...target.elements, imgEl] };
        onCommitDoc({ slides: nextSlides });
        hook?.onSelectSlide?.(idx);
        hook?.onAfterMutation?.();
        return {
          success: true,
          summary: `Inserted image (${imgEl.id}) on slide ${idx + 1}.`,
          data: { elementId: imgEl.id, slideNumber: idx + 1 },
        };
      }

      case 'insert_slide_media': {
        const idx = resolveSlideIdx();
        const target = doc.slides[idx];
        if (!target) return { success: false, error: 'Target slide not found.' };
        const kind = payload.mediaType === 'audio' ? 'audio' : 'video';
        const src = String(payload.src || payload.url || '').trim();
        if (!src) return { success: false, error: 'Missing media src/url.' };
        beforeMutate?.();
        const maxOrd = target.elements.reduce((m, el) => Math.max(m, el.animation?.order || 0), 0);
        const anim = normalizeAnimationInput(payload.animation, maxOrd, `anim-${kind}-${idx}`);
        const mediaData: SlideMediaData = {
          kind,
          src,
          posterUrl: typeof payload.posterUrl === 'string' && payload.posterUrl.trim() ? payload.posterUrl.trim() : undefined,
          title: typeof payload.title === 'string' && payload.title.trim() ? payload.title.trim() : kind === 'video' ? 'Slide Video' : 'Slide Audio',
          mimeType: typeof payload.mimeType === 'string' ? payload.mimeType : undefined,
          autoplay: Boolean(payload.autoplay),
          loop: Boolean(payload.loop),
          muted: Boolean(payload.muted),
          controls: payload.controls !== false,
          hideDuringShow: Boolean(payload.hideDuringShow),
          playAcrossSlides: kind === 'audio' ? Boolean(payload.playAcrossSlides) : false,
        };
        const isVideo = kind === 'video';
        const mediaEl: SlideElement = {
          id: makeDeterministicId(`el-${kind}`, payload.elementId),
          type: kind,
          content: mediaData.title || src,
          x: typeof payload.x === 'number' ? payload.x : isVideo ? 20 : 32,
          y: typeof payload.y === 'number' ? payload.y : isVideo ? 20 : 74,
          width: typeof payload.width === 'number' ? payload.width : isVideo ? 60 : 36,
          height: typeof payload.height === 'number' ? payload.height : isVideo ? 58 : 16,
          borderRadius: typeof payload.borderRadius === 'number' ? payload.borderRadius : 12,
          opacity: typeof payload.opacity === 'number' ? payload.opacity : undefined,
          rotation: typeof payload.rotation === 'number' ? payload.rotation : undefined,
          zIndex: typeof payload.zIndex === 'number' ? payload.zIndex : undefined,
          shadow: (payload.shadow as SlideElement['shadow']) || 'md',
          morphId: typeof payload.morphId === 'string' && payload.morphId.trim() ? payload.morphId.trim() : undefined,
          clipShape: (payload.clipShape as SlideClipShape | undefined) || undefined,
          mediaData,
          ...(anim ? { animation: anim, animations: [anim] } : {}),
        };
        const nextSlides = [...doc.slides];
        nextSlides[idx] = { ...target, elements: [...target.elements, mediaEl] };
        onCommitDoc({ slides: nextSlides });
        hook?.onSelectSlide?.(idx);
        hook?.onAfterMutation?.();
        return {
          success: true,
          summary: `Inserted ${kind} "${mediaData.title}" (${mediaEl.id}) on slide ${idx + 1}.`,
          data: { elementId: mediaEl.id, slideNumber: idx + 1, mediaType: kind },
        };
      }

      case 'export_presentation': {
        const fmt = String(payload.format || 'pptx') as 'pptx' | 'pdf' | 'html';
        hook?.onExport?.(fmt);
        return { success: true, summary: `Triggered presentation export as ${fmt.toUpperCase()}.` };
      }

      case 'arrange_slide_elements': {
        const idx = resolveSlideIdx();
        const target = doc.slides[idx];
        if (!target) return { success: false, error: 'Target slide not found.' };
        beforeMutate?.();

        let curEls = target.elements.map((e) => ({ ...e }));

        if (Array.isArray(payload.positions)) {
          for (const item of payload.positions as Array<Record<string, unknown>>) {
            if (!item) continue;
            const eIdx = resolveSlideElementIndex(curEls, item.elementId, item.elementIndex, item.elementType);
            if (eIdx < 0) continue;
            curEls[eIdx] = {
              ...curEls[eIdx],
              ...(typeof item.x === 'number' ? { x: item.x } : {}),
              ...(typeof item.y === 'number' ? { y: item.y } : {}),
              ...(typeof item.width === 'number' ? { width: item.width } : {}),
              ...(typeof item.height === 'number' ? { height: item.height } : {}),
              ...(typeof item.zIndex === 'number' ? { zIndex: item.zIndex } : {}),
              ...(typeof item.rotation === 'number' ? { rotation: item.rotation } : {}),
            };
          }
        }

        const mode = typeof payload.mode === 'string' ? payload.mode : '';
        const targetIds = Array.isArray(payload.elementIds)
          ? (payload.elementIds as string[])
          : typeof payload.elementId === 'string'
          ? [payload.elementId]
          : [];

        if (mode === 'distribute_h' || mode === 'distribute_v') {
          const subset =
            targetIds.length >= 2
              ? targetIds.map((id) => resolveSlideElementIndex(curEls, id)).filter((i) => i >= 0).map((i) => curEls[i])
              : curEls.filter((e) => !e.hidden);
          if (subset.length >= 2) {
            if (mode === 'distribute_h') {
              const sorted = [...subset].sort((a, b) => a.x - b.x);
              const totalW = sorted.reduce((s, e) => s + e.width, 0);
              const gap = Math.max(2, (88 - totalW) / (sorted.length - 1));
              let cx = 6;
              const map = new Map<string, number>();
              for (const el of sorted) {
                map.set(el.id, Math.round(cx * 10) / 10);
                cx += el.width + gap;
              }
              curEls = curEls.map((e) => (map.has(e.id) ? { ...e, x: map.get(e.id)! } : e));
            } else {
              const sorted = [...subset].sort((a, b) => a.y - b.y);
              const totalH = sorted.reduce((s, e) => s + e.height, 0);
              const gap = Math.max(2, (84 - totalH) / (sorted.length - 1));
              let cy = 8;
              const map = new Map<string, number>();
              for (const el of sorted) {
                map.set(el.id, Math.round(cy * 10) / 10);
                cy += el.height + gap;
              }
              curEls = curEls.map((e) => (map.has(e.id) ? { ...e, y: map.get(e.id)! } : e));
            }
          }
        } else if (mode && targetIds.length > 0) {
          for (const rawId of targetIds) {
            const eIdx = resolveSlideElementIndex(curEls, rawId);
            if (eIdx < 0) continue;
            if (mode === 'front') {
              const [item] = curEls.splice(eIdx, 1);
              item.zIndex = curEls.length + 5;
              curEls.push(item);
            } else if (mode === 'back') {
              const [item] = curEls.splice(eIdx, 1);
              item.zIndex = 0;
              curEls.unshift(item);
            } else if (mode === 'forward' && eIdx < curEls.length - 1) {
              [curEls[eIdx], curEls[eIdx + 1]] = [curEls[eIdx + 1], curEls[eIdx]];
            } else if (mode === 'backward' && eIdx > 0) {
              [curEls[eIdx], curEls[eIdx - 1]] = [curEls[eIdx - 1], curEls[eIdx]];
            } else if (mode === 'align_left') curEls[eIdx] = { ...curEls[eIdx], x: 5 };
            else if (mode === 'align_center') curEls[eIdx] = { ...curEls[eIdx], x: Math.max(0, 50 - curEls[eIdx].width / 2) };
            else if (mode === 'align_right') curEls[eIdx] = { ...curEls[eIdx], x: Math.max(0, 95 - curEls[eIdx].width) };
            else if (mode === 'align_top') curEls[eIdx] = { ...curEls[eIdx], y: 6 };
            else if (mode === 'align_middle') curEls[eIdx] = { ...curEls[eIdx], y: Math.max(0, 50 - curEls[eIdx].height / 2) };
            else if (mode === 'align_bottom') curEls[eIdx] = { ...curEls[eIdx], y: Math.max(0, 94 - curEls[eIdx].height) };
          }
        }

        const nextSlides = [...doc.slides];
        nextSlides[idx] = { ...target, elements: curEls };
        onCommitDoc({ slides: nextSlides });
        hook?.onSelectSlide?.(idx);
        hook?.onAfterMutation?.();
        return {
          success: true,
          summary: `Arranged elements on slide ${idx + 1}.`,
          data: { elements: summarizeSlideElements(curEls) },
        };
      }

      case 'decorate_slide': {
        const idx = resolveSlideIdx();
        const applyAll = Boolean(payload.applyToAll);
        const style = String(payload.style || 'modern_cards');
        beforeMutate?.();

        const decorateOne = (sl: SlidePage, sIdx: number): SlidePage => {
          const theme = getThemeDefinition(sl.theme || doc.theme);
          const accent = typeof payload.accentColor === 'string' ? payload.accentColor : theme.accentColor;
          const cardBg = typeof payload.cardBg === 'string' ? payload.cardBg : theme.cardBg;
          const uid = (tag: string) =>
            typeof payload.elementIdPrefix === 'string' && payload.elementIdPrefix.trim()
              ? `${String(payload.elementIdPrefix).trim()}-s${sIdx}-${tag}`
              : `el-dec-${Date.now()}-${tag}-${Math.random().toString(36).slice(2, 5)}`;

          const decElements: SlideElement[] = [];
          if (style === 'accent_bars') {
            decElements.push(
              { id: uid('bar-top'), type: 'shape', shapeKind: 'rectangle', content: '', x: 0, y: 0, width: 100, height: 2.2, bgColor: accent, zIndex: 1 },
              { id: uid('bar-sub'), type: 'shape', shapeKind: 'rounded_rect', content: '', x: 6, y: 20.5, width: 10, height: 1.2, bgColor: accent, zIndex: 1 }
            );
          } else if (style === 'geometric_corners') {
            decElements.push(
              { id: uid('c1'), type: 'shape', shapeKind: 'ellipse', content: '', x: 84, y: -6, width: 22, height: 34, bgColor: accent, opacity: 0.14, zIndex: 0 },
              { id: uid('c2'), type: 'shape', shapeKind: 'ellipse', content: '', x: -6, y: 74, width: 20, height: 32, bgColor: accent, opacity: 0.12, zIndex: 0 },
              { id: uid('c3'), type: 'shape', shapeKind: 'rounded_rect', content: '', x: 0, y: 0, width: 1.2, height: 100, bgColor: accent, zIndex: 1 }
            );
          } else if (style === 'minimal_divider') {
            decElements.push(
              { id: uid('div'), type: 'shape', shapeKind: 'line', content: '', x: 6, y: 21, width: 88, height: 2, bgColor: accent, zIndex: 1 }
            );
          } else if (style === 'timeline_track') {
            decElements.push(
              { id: uid('trk'), type: 'shape', shapeKind: 'line_arrow', content: '', x: 8, y: 52, width: 84, height: 4, bgColor: accent, zIndex: 1 }
            );
          }

          const elevatedElements = sl.elements.map((el) => {
            const highZ = Math.max(el.zIndex ?? 4, 4);
            if (style === 'glass_overlay' && (el.type === 'text' || el.type === 'title' || el.type === 'subtitle')) {
              return {
                ...el,
                zIndex: highZ,
                bgColor: el.type === 'title' ? el.bgColor : cardBg,
                borderRadius: el.borderRadius ?? 12,
                shadow: el.shadow || ('md' as const),
                opacity: 0.94,
              };
            }
            if ((style === 'modern_cards' || style === 'stats_kpis') && el.type === 'text') {
              return {
                ...el,
                zIndex: highZ,
                bgColor: el.bgColor || cardBg,
                borderRadius: el.borderRadius ?? 12,
                shadow: el.shadow || ('sm' as const),
                borderColor: el.borderColor || accent,
                borderWidth: el.borderWidth ?? 1,
              };
            }
            return { ...el, zIndex: highZ };
          });

          return {
            ...sl,
            elements: [...decElements, ...elevatedElements],
          };
        };

        const nextSlides = doc.slides.map((sl, i) => (applyAll || i === idx ? decorateOne(sl, i) : sl));
        onCommitDoc({ slides: nextSlides });
        hook?.onSelectSlide?.(idx);
        hook?.onAfterMutation?.();
        return {
          success: true,
          summary: `Decorated ${applyAll ? 'all slides' : `slide ${idx + 1}`} with "${style}" style.`,
        };
      }

      case 'configure_slide_numbers': {
        beforeMutate?.();
        const curCfg = doc.slideNumberConfig || { enabled: false };
        const nextCfg: SlideNumberConfig = {
          ...curCfg,
          ...(typeof payload.enabled === 'boolean' ? { enabled: payload.enabled } : {}),
          ...(typeof payload.position === 'string' ? { position: payload.position as SlideNumberConfig['position'] } : {}),
          ...(typeof payload.format === 'string' ? { format: payload.format as SlideNumberConfig['format'] } : {}),
          ...(typeof payload.customTemplate === 'string' ? { customTemplate: payload.customTemplate } : {}),
          ...(typeof payload.startFrom === 'number' ? { startFrom: payload.startFrom } : {}),
          ...(typeof payload.skipTitleSlide === 'boolean' ? { skipTitleSlide: payload.skipTitleSlide } : {}),
          ...(typeof payload.fontSize === 'number' ? { fontSize: payload.fontSize } : {}),
          ...(typeof payload.color === 'string' ? { color: payload.color } : {}),
        };

        const targetIdx =
          typeof payload.slideNumber === 'number'
            ? Math.max(0, Math.min(doc.slides.length - 1, payload.slideNumber - 1))
            : -1;
        const nextSlides = doc.slides.map((sl, i) => ({
          ...sl,
          ...(typeof payload.footerText === 'string' && (targetIdx === -1 || targetIdx === i)
            ? { footerText: payload.footerText }
            : {}),
          ...(typeof payload.perSlideShow === 'boolean' && targetIdx === i
            ? { showSlideNumber: payload.perSlideShow }
            : {}),
        }));
        onCommitDoc({ slideNumberConfig: nextCfg, slides: nextSlides });
        hook?.onAfterMutation?.();
        return {
          success: true,
          summary: `Updated slide number settings (enabled=${nextCfg.enabled}, position=${nextCfg.position || 'bottom-right'}, format=${nextCfg.format || 'number'}).`,
        };
      }

      case 'manage_slide_sections': {
        const subAction = String(payload.action || 'add_section');
        const idx = resolveSlideIdx();
        beforeMutate?.();
        let nextSlides = [...doc.slides];

        if (subAction === 'add_section' || subAction === 'assign_slide') {
          const sectionName = String(payload.sectionName || 'New Section').trim() || 'Untitled Section';
          if (!nextSlides[idx]) return { success: false, error: 'Target slide not found.' };
          nextSlides[idx] = { ...nextSlides[idx], sectionName };
        } else if (subAction === 'rename_section') {
          const hasNewField = typeof payload.newSectionName === 'string' && String(payload.newSectionName).trim().length > 0;
          const oldName = String(payload.oldSectionName || (hasNewField ? payload.sectionName : '') || '').trim();
          const newName = String(payload.newSectionName || payload.sectionName || '').trim();
          if (!newName) return { success: false, error: 'Missing new sectionName.' };
          nextSlides = nextSlides.map((sl, i) =>
            (oldName && sl.sectionName === oldName) || (!oldName && i === idx)
              ? { ...sl, sectionName: newName }
              : sl
          );
        } else if (subAction === 'remove_section') {
          const targetName = String(payload.sectionName || '').trim();
          nextSlides = nextSlides.map((sl, i) =>
            (targetName && sl.sectionName === targetName) || (!targetName && i === idx)
              ? { ...sl, sectionName: undefined }
              : sl
          );
        } else if (subAction === 'clear_all') {
          nextSlides = nextSlides.map((sl) => ({ ...sl, sectionName: undefined }));
        }

        onCommitDoc({ slides: nextSlides });
        hook?.onAfterMutation?.();
        return {
          success: true,
          summary: `Updated presentation sections (${subAction}).`,
          data: { sections: nextSlides.map((s, i) => ({ slideNumber: i + 1, sectionName: s.sectionName })) },
        };
      }

      case 'set_slide_size': {
        const ratio = String(payload.aspectRatio || '16:9') as SlideAspectRatio;
        beforeMutate?.();
        onCommitDoc({ aspectRatio: ratio });
        hook?.onAfterMutation?.();
        return { success: true, summary: `Set presentation aspect ratio to ${ratio}.` };
      }

      case 'find_and_replace_slides': {
        const query = String(payload.query || '');
        const replaceWith = String(payload.replaceWith ?? '');
        if (!query) return { success: false, error: 'Missing search query.' };
        beforeMutate?.();
        const flags = payload.caseSensitive ? 'g' : 'gi';
        const re = new RegExp(query.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), flags);
        let count = 0;
        const nextSlides = doc.slides.map((sl) => ({
          ...sl,
          title: sl.title.replace(re, () => {
            count++;
            return replaceWith;
          }),
          notes: sl.notes
            ? sl.notes.replace(re, () => {
                count++;
                return replaceWith;
              })
            : sl.notes,
          elements: sl.elements.map((el) => ({
            ...el,
            content: el.content.replace(re, () => {
              count++;
              return replaceWith;
            }),
          })),
        }));
        onCommitDoc({ slides: nextSlides });
        hook?.onAfterMutation?.();
        return { success: true, summary: `Replaced ${count} occurrence(s) across presentation.`, data: { count } };
      }

      case 'manage_slide_versions': {
        const mode = String(payload.action || 'save');
        const snapshots = doc.versionHistory || [];
        if (mode === 'list') {
          return { success: true, summary: `Found ${snapshots.length} saved snapshot(s).`, data: { snapshots } };
        }
        const snap: SlideVersionSnapshot = {
          id: `sv-${Date.now()}`,
          timestamp: new Date().toISOString(),
          author: 'Docium AI',
          label: typeof payload.label === 'string' ? payload.label : `AI Checkpoint (${doc.slides.length} slides)`,
          slideCount: doc.slides.length,
          slides: JSON.parse(JSON.stringify(doc.slides)),
        };
        onCommitDoc({ versionHistory: [snap, ...snapshots].slice(0, 20) });
        return { success: true, summary: `Saved presentation snapshot: "${snap.label}".`, data: { snapshotId: snap.id } };
      }

      default:
        return { success: false, error: `Unknown slide action "${action}".` };
    }
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : 'Failed to execute presentation action.';
    return { success: false, error: msg };
  }
}

class PresentationEditorRegistry {
  private hooks = new Map<string, SlideLiveHooks>();
  private batchDepth = new Map<string, number>();
  private batchSnapshotTaken = new Map<string, boolean>();

  public register(slideDocId: string, hooks: SlideLiveHooks) {
    this.hooks.set(slideDocId, hooks);
  }

  public unregister(slideDocId: string) {
    this.hooks.delete(slideDocId);
  }

  public getHooks(slideDocId: string): SlideLiveHooks | undefined {
    return this.hooks.get(slideDocId);
  }

  public beginAiBatch(slideDocId: string) {
    const cur = this.batchDepth.get(slideDocId) || 0;
    if (cur === 0) {
      this.batchSnapshotTaken.set(slideDocId, false);
    }
    this.batchDepth.set(slideDocId, cur + 1);
  }

  public endAiBatch(slideDocId: string) {
    const cur = this.batchDepth.get(slideDocId) || 0;
    if (cur <= 1) {
      this.batchDepth.delete(slideDocId);
      this.batchSnapshotTaken.delete(slideDocId);
    } else {
      this.batchDepth.set(slideDocId, cur - 1);
    }
  }

  private beforeMutate(slideDocId: string, hook?: SlideLiveHooks) {
    const depth = this.batchDepth.get(slideDocId) || 0;
    if (depth > 0) {
      if (!this.batchSnapshotTaken.get(slideDocId)) {
        this.batchSnapshotTaken.set(slideDocId, true);
        hook?.onBeforeMutation?.();
      }
      return;
    }
    hook?.onBeforeMutation?.();
  }

  public executeSlideAction(
    action: string,
    payload: Record<string, unknown>,
    slideDocId: string
  ): EditorActionResult {
    const store = useWorkspaceStore.getState();
    const doc = store.slides.find((s) => s.id === slideDocId);
    if (!doc) {
      return { success: false, error: `Active presentation "${slideDocId}" not found.` };
    }

    const hook = this.hooks.get(slideDocId);
    return executeSlideActionOnDoc(
      doc,
      action,
      payload,
      (updates) => {
        if (Object.keys(updates).length === 1 && Array.isArray(updates.slides)) {
          store.replacePresentationSlides(doc.id, updates.slides);
        } else {
          store.updateSlide(doc.id, updates);
        }
      },
      () => this.beforeMutate(slideDocId, hook),
      hook
    );
  }

  public summarizeActiveDeck(slideDocId: string) {
    const doc = useWorkspaceStore.getState().slides.find((s) => s.id === slideDocId);
    if (!doc) return null;
    return summarizePresentationDoc(doc);
  }
}

export const slideRegistry = new PresentationEditorRegistry();
export type { PresentationItem };
