/**
 * Universal AI Agent — Active Presentation Workspace Editing, Layout, Vision, Animation & Export Tools
 */

import { ToolExecutionContext, ToolResult } from './types';
import { ToolCatalogEntry } from './catalog';
import { useWorkspaceStore } from '@/lib/store';
import {
  executeSlideActionOnDoc,
  slideRegistry,
  summarizePresentationDoc,
} from '@/lib/slides/slideRegistry';
import { slidesShareBackground } from '@/lib/slides/slideTransitionAnalyzer';
import { SLIDE_ANIMATION_CATALOG, SLIDE_MOTION_STYLES, SLIDE_TRANSITION_CATALOG } from '@/lib/slides/slideCatalog';
import {
  fetchAndVerifyRemoteImageAsDataUrl,
  resolveGeneratedImageAsset,
} from './imageGenTools';
import { getOriginalFile } from '@/lib/storage/sourceStorage';
import { renderActiveSlideToJpeg, estimateImageLuminance } from '@/lib/slides/slideCanvasRenderer';
import { ANIMATED_SEQUENCE_KINDS, SLIDE_ARCHETYPE_IDS } from '@/lib/slides/slideComposer';
import { MOTION_SCENE_ARCHETYPES } from '@/lib/slides/motionDesignEngine';
import { executeVisionInspection, VisionImageInput } from '../vision/visionRunner';
import type { PresentationItem, SlideElement, SlidePage } from '@/lib/types';

function genActionId(prefix = 'slide-act'): string {
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
}

// ─────────────────────────────────────────────────────────────────────────────
// Server-Side Live Shadow Deck Cache (keeps server & browser 100% synchronized)
// ─────────────────────────────────────────────────────────────────────────────

interface ShadowEntry {
  doc: PresentationItem;
  touchedAt: number;
}

function getShadowDeckMap(): Map<string, ShadowEntry> {
  const g = globalThis as unknown as { __dociumSlideShadowDecks?: Map<string, ShadowEntry> };
  if (!g.__dociumSlideShadowDecks) {
    g.__dociumSlideShadowDecks = new Map<string, ShadowEntry>();
  }
  return g.__dociumSlideShadowDecks;
}

function getShadowKey(slideDocId: string, context: ToolExecutionContext): string {
  const scope = context.requestId || context.conversationId || 'default';
  return `${scope}::${slideDocId}`;
}

function getOrHydrateShadowDeck(slideDocId: string, context: ToolExecutionContext): PresentationItem | null {
  const map = getShadowDeckMap();
  const key = getShadowKey(slideDocId, context);
  const existing = map.get(key);
  if (existing) {
    existing.touchedAt = Date.now();
    return existing.doc;
  }

  // Hydrate from activeDocument.content passed from browser client at request start
  if (context.activeDocument?.content) {
    try {
      const parsed = JSON.parse(context.activeDocument.content);
      if (parsed && Array.isArray(parsed.liveSlides)) {
        const hydrated: PresentationItem = {
          id: slideDocId,
          type: 'slide',
          title: parsed.title || context.activeDocument.title || 'Untitled Presentation',
          aspectRatio: parsed.aspectRatio || '16:9',
          theme: parsed.theme || 'docium_emerald',
          slideNumberConfig: parsed.slideNumberConfig,
          slides: parsed.liveSlides as SlidePage[],
          createdAt: parsed.createdAt || new Date().toISOString(),
          updatedAt: new Date().toISOString(),
          owner: parsed.owner || 'You',
        };
        if (map.size > 40) {
          const oldest = map.keys().next().value;
          if (oldest) map.delete(oldest);
        }
        map.set(key, { doc: hydrated, touchedAt: Date.now() });
        return hydrated;
      }
    } catch {
      // fall through
    }
  }

  // Fallback to store (e.g. unit tests or server fallback)
  const fromStore = useWorkspaceStore.getState().slides.find((s) => s.id === slideDocId);
  if (fromStore) {
    const cloned = JSON.parse(JSON.stringify(fromStore)) as PresentationItem;
    map.set(key, { doc: cloned, touchedAt: Date.now() });
    return cloned;
  }

  return null;
}

function saveShadowDeck(slideDocId: string, context: ToolExecutionContext, nextDoc: PresentationItem) {
  const map = getShadowDeckMap();
  const key = getShadowKey(slideDocId, context);
  map.set(key, { doc: nextDoc, touchedAt: Date.now() });
}

// ─────────────────────────────────────────────────────────────────────────────
// Image Resolution & Verification (generated: refs, attachments, sources, http(s))
// ─────────────────────────────────────────────────────────────────────────────

async function resolveImageForSlide(
  rawUrl: unknown,
  rawSourceId: unknown,
  context: ToolExecutionContext
): Promise<{ ok: true; dataUrl: string } | { ok: false; error: string }> {
  const candidates = [typeof rawUrl === 'string' ? rawUrl : '', typeof rawSourceId === 'string' ? rawSourceId : '']
    .map((s) => s.trim())
    .filter(Boolean);

  for (const cand of candidates) {
    // 1. Generated image assetRef (`generated:...`)
    const fromGenerated = resolveGeneratedImageAsset(cand);
    if (fromGenerated && fromGenerated.startsWith('data:image/')) {
      return { ok: true, dataUrl: fromGenerated };
    }
    if (fromGenerated && /^https?:\/\//i.test(fromGenerated) && fromGenerated !== cand) {
      const verified = await fetchAndVerifyRemoteImageAsDataUrl(fromGenerated, context.abortSignal);
      if (verified.ok) return { ok: true, dataUrl: verified.dataUrl };
      return { ok: false, error: verified.error };
    }
    if (cand.startsWith('generated:') && (!fromGenerated || fromGenerated === cand)) {
      return {
        ok: false,
        error: `Generated image reference "${cand}" expired or was not found. Call generate_image first and immediately use its returned assetRef.`,
      };
    }

    // 2. Direct data URI
    if (/^data:image\//i.test(cand)) {
      return { ok: true, dataUrl: cand };
    }

    const stripped = cand
      .replace(/^source-storage:\/\/[^/]+\//i, '')
      .replace(/^(?:source|attachment):\/\//i, '')
      .trim();

    // 3. Current turn attachments
    for (const att of context.attachments || []) {
      const attId = ((att as any).id || '').trim();
      if (
        att.name?.toLowerCase() === stripped.toLowerCase() ||
        (attId && attId.toLowerCase() === stripped.toLowerCase()) ||
        att.url === cand
      ) {
        if (att.dataUrl && /^data:image\//i.test(att.dataUrl)) return { ok: true, dataUrl: att.dataUrl };
        if (att.url && /^data:image\//i.test(att.url)) return { ok: true, dataUrl: att.url };
        if (att.url && /^https?:\/\//i.test(att.url)) {
          const verified = await fetchAndVerifyRemoteImageAsDataUrl(att.url, context.abortSignal);
          if (verified.ok) return { ok: true, dataUrl: verified.dataUrl };
        }
      }
    }

    // 4. Attached workspace sources & binary storage
    const matchedSrc = (context.attachedSources || []).find(
      (s) =>
        s.id === cand ||
        s.id === stripped ||
        s.title.toLowerCase() === stripped.toLowerCase() ||
        s.sourceUrl === cand
    );
    if (matchedSrc) {
      if (matchedSrc.sourceUrl && /^data:image\//i.test(matchedSrc.sourceUrl)) {
        return { ok: true, dataUrl: matchedSrc.sourceUrl };
      }
      const embUrl = matchedSrc.extractedImages?.find((img) =>
        /^(?:data:image\/|https?:\/\/|\/api\/assets\/)/i.test(img.url || '')
      )?.url;
      if (embUrl) {
        if (embUrl.startsWith('data:image/')) return { ok: true, dataUrl: embUrl };
        const verified = await fetchAndVerifyRemoteImageAsDataUrl(embUrl, context.abortSignal);
        if (verified.ok) return { ok: true, dataUrl: verified.dataUrl };
      }
      const stored =
        getOriginalFile(context.workspaceId, matchedSrc.id) ||
        getOriginalFile(context.workspaceId, matchedSrc.title);
      if (stored && stored.buffer && stored.buffer.length > 0) {
        const mime = stored.mimeType?.startsWith('image/')
          ? stored.mimeType
          : matchedSrc.mimeType?.startsWith('image/')
          ? matchedSrc.mimeType
          : 'image/png';
        return { ok: true, dataUrl: `data:${mime};base64,${stored.buffer.toString('base64')}` };
      }
    }

    // 5. Direct binary lookup in storage
    const directStored =
      getOriginalFile(context.workspaceId, stripped) ||
      getOriginalFile(context.workspaceId, cand);
    if (directStored && directStored.buffer && directStored.buffer.length > 0) {
      const mime = directStored.mimeType?.startsWith('image/') ? directStored.mimeType : 'image/png';
      return { ok: true, dataUrl: `data:${mime};base64,${directStored.buffer.toString('base64')}` };
    }

    // 6. Local workspace asset or remote HTTP(S) image URL — verify binary image header and convert to data URI so it never renders broken/corrupted!
    if (/^(?:https?:\/\/|\/api\/assets\/)/i.test(cand)) {
      const verified = await fetchAndVerifyRemoteImageAsDataUrl(cand, context.abortSignal);
      if (verified.ok) {
        return { ok: true, dataUrl: verified.dataUrl };
      }
      return {
        ok: false,
        error: `Image URL "${cand}" failed validation (${verified.error}). Call search_web_images for another direct image URL or generate_image instead.`,
      };
    }
  }

  return {
    ok: false,
    error: 'Could not resolve a valid image source. Provide an assetRef from generate_image, a direct image URL from search_web_images, a data URI, or an attached workspace image sourceId.',
  };
}

// ─────────────────────────────────────────────────────────────────────────────
// Unified Deterministic Dispatcher
// ─────────────────────────────────────────────────────────────────────────────

function buildDeterministicPayload(action: string, payload: Record<string, unknown>, actionId: string): Record<string, unknown> {
  const next = { ...payload };
  const shortTag = actionId.replace(/[^a-zA-Z0-9-]/g, '').slice(-10);

  if (action === 'add_slide' || action === 'compose_slide') {
    if (!next.slideId) next.slideId = `slide-${shortTag}`;
    if (!next.elementIdPrefix) next.elementIdPrefix = `el-${shortTag}`;
  } else if (action === 'compose_animated_sequence' || action === 'compose_motion_deck') {
    if (!next.slideIdPrefix) next.slideIdPrefix = `slide-seq-${shortTag}`;
    if (!next.elementIdPrefix) next.elementIdPrefix = `el-seq-${shortTag}`;
  } else if (action === 'duplicate_slide') {
    if (!next.slideId) next.slideId = `slide-dup-${shortTag}`;
    if (!next.elementIdPrefix) next.elementIdPrefix = `el-dup-${shortTag}`;
  } else if (action === 'set_slide_layout') {
    if (!next.elementIdPrefix) next.elementIdPrefix = `el-lay-${shortTag}`;
  } else if (action === 'decorate_slide') {
    if (!next.elementIdPrefix) next.elementIdPrefix = `el-dec-${shortTag}`;
  } else if (
    action === 'add_slide_element' ||
    action === 'insert_slide_table' ||
    action === 'insert_slide_chart' ||
    action === 'insert_slide_image' ||
    action === 'insert_slide_media'
  ) {
    if (!next.elementId) next.elementId = `el-${shortTag}`;
  }

  return next;
}

async function dispatchSlideAction(
  action: string,
  payload: Record<string, unknown>,
  context: ToolExecutionContext
): Promise<ToolResult> {
  if (context.workspaceType && context.workspaceType !== 'slide') {
    return {
      success: false,
      error: `Presentation tools require an active presentation workspace (current: "${context.workspaceType}").`,
      activitySummary: 'Invalid workspace type',
    };
  }

  const slideDocId = context.activeDocument?.id || context.workspaceId;
  const actionId = genActionId();
  const preparedPayload = buildDeterministicPayload(action, payload, actionId);

  // Hydrate live server shadow deck and execute locally first to validate + maintain synced IDs/state
  let shadowDoc = getOrHydrateShadowDeck(slideDocId, context);
  let shadowRes: ReturnType<typeof executeSlideActionOnDoc> | null = null;

  if (shadowDoc) {
    shadowRes = executeSlideActionOnDoc(
      shadowDoc,
      action,
      preparedPayload,
      (updates) => {
        shadowDoc = {
          ...shadowDoc!,
          ...updates,
          updatedAt: new Date().toISOString(),
        };
        saveShadowDeck(slideDocId, context, shadowDoc);
      }
    );

    if (!shadowRes.success) {
      return {
        success: false,
        error: shadowRes.error || 'Presentation action failed validation.',
        activitySummary: shadowRes.error || 'Presentation action failed',
      };
    }
  }

  // Forward deterministic payload to client browser editor if SSE bridge is active
  if (context.onEditorAction) {
    await context.onEditorAction({
      actionId,
      action,
      payload: { ...preparedPayload, documentId: slideDocId },
    });
  } else {
    // Direct store mode (e.g. automated tests or client execution)
    const directRes = slideRegistry.executeSlideAction(action, preparedPayload, slideDocId);
    if (!directRes.success && !shadowRes?.success) {
      return {
        success: false,
        error: directRes.error || 'Presentation action failed.',
        activitySummary: directRes.error || 'Presentation action failed',
      };
    }
    return {
      success: true,
      data: directRes.data || shadowRes?.data || { applied: true, action },
      activitySummary: directRes.summary || shadowRes?.summary || `Applied ${action}`,
    };
  }

  return {
    success: true,
    data: shadowRes?.data || { applied: true, action, ...preparedPayload },
    activitySummary: shadowRes?.summary || `Applied ${action}`,
    editorAction: { actionId, action, payload: { ...preparedPayload, documentId: slideDocId } },
  };
}

// ─────────────────────────────────────────────────────────────────────────────
// Inspection & Visual Reading Tools
// ─────────────────────────────────────────────────────────────────────────────

export const getDeckOverviewTool: ToolCatalogEntry = {
  id: 'get_deck_overview',
  name: 'get_deck_overview',
  label: 'Get Deck Overview',
  description:
    'Inspect the active presentation deck: slide count, titles, sections, layouts, element IDs, transitions, slide number config, and themes.',
  category: 'presentation',
  workspace: ['slide'],
  risk: 'read_only',
  availability: 'implemented',
  parameters: { type: 'object', properties: {} },
  execute: async (_args, context) => {
    const id = context.activeDocument?.id || context.workspaceId;
    const shadow = getOrHydrateShadowDeck(id, context);
    if (shadow) {
      const summary = summarizePresentationDoc(shadow);
      return {
        success: true,
        data: summary,
        activitySummary: `Inspected "${summary.title}" (${summary.slideCount} slides)`,
      };
    }
    const summary = slideRegistry.summarizeActiveDeck(id);
    if (!summary) return { success: false, error: 'Active presentation not found.' };
    return {
      success: true,
      data: summary,
      activitySummary: `Inspected "${summary.title}" (${summary.slideCount} slides)`,
    };
  },
};

export const readSlideDetailsTool: ToolCatalogEntry = {
  id: 'read_slide_details',
  name: 'read_slide_details',
  label: 'Read Slide Details',
  description:
    'Read all elements (IDs, coordinates x/y/width/height, zIndex, typography, colors, shapes, animations), background, section, transition, and speaker notes of one or more slides. Pass slideNumbers (e.g. [1, 2]) or includeAll=true to inspect consecutive slides together before setting directional transitions.',
  category: 'presentation',
  workspace: ['slide'],
  risk: 'read_only',
  availability: 'implemented',
  parameters: {
    type: 'object',
    properties: {
      slideNumber: { type: 'number', description: '1-based slide number (default 1).' },
      slideNumbers: {
        type: 'array',
        items: { type: 'number' },
        description: 'Optional list of 1-based slide numbers to read together in one call (e.g. [1, 2, 3]).',
      },
      includeAll: {
        type: 'boolean',
        description: 'Set true to inspect all slides in the deck at once.',
      },
    },
  },
  execute: async (args, context) => {
    const id = context.activeDocument?.id || context.workspaceId;
    const shadow = getOrHydrateShadowDeck(id, context);
    const total = shadow?.slides.length ?? 0;
    if (!shadow || total === 0) {
      return { success: false, error: 'No slides found in active presentation.' };
    }

    const sanitizeSlide = (s: SlidePage): SlidePage => ({
      ...s,
      bgImage: s.bgImage?.startsWith('data:') ? `[embedded-bg-image:${s.bgImage.length}b]` : s.bgImage,
      elements: s.elements.map((el) => ({
        ...el,
        content:
          el.type === 'image' && el.content?.startsWith('data:')
            ? `[embedded-image:${el.imageAlt || el.id}:${el.content.length}b]`
            : el.content,
      })),
    });

    const requestedNumbers = Array.isArray(args.slideNumbers)
      ? args.slideNumbers.map((n) => Math.max(1, Math.min(total, Number(n) || 1)))
      : [];

    if (args.includeAll === true || requestedNumbers.length > 0) {
      const targetNums =
        args.includeAll === true
          ? Array.from({ length: total }, (_, idx) => idx + 1)
          : Array.from(new Set(requestedNumbers)).sort((a, b) => a - b);

      const slides = targetNums.map((n) => {
        const curr = shadow.slides[n - 1];
        const prev = n > 1 ? shadow.slides[n - 2] : undefined;
        return {
          slideNumber: n,
          sameBackgroundAsPrevious: prev ? slidesShareBackground(prev, curr) : false,
          ...sanitizeSlide(curr),
        };
      });

      return {
        success: true,
        data: {
          slideCount: total,
          slides,
        },
        activitySummary: `Read ${slides.length} slide${slides.length === 1 ? '' : 's'} (${targetNums.join(', ')})`,
      };
    }

    const num = Math.max(1, Number(args.slideNumber || 1));
    const s = shadow.slides[num - 1] || shadow.slides[0];
    if (s) {
      const sanitized = sanitizeSlide(s);
      return {
        success: true,
        data: sanitized,
        activitySummary: `Read slide ${num}: "${s.title}" (${s.elements.length} elements)`,
      };
    }
    return { success: false, error: `Slide ${num} not found.` };
  },
};

export const inspectActiveSlideTool: ToolCatalogEntry = {
  id: 'inspect_active_slide',
  name: 'inspect_active_slide',
  label: 'Inspect Slide Visually & Structurally',
  description:
    'Render a slide from the active presentation as an image for Vision analysis AND audit all element positions, overlaps, bounds, contrast, and embedded/background images.',
  category: 'presentation',
  workspace: ['slide'],
  risk: 'read_only',
  availability: 'implemented',
  parameters: {
    type: 'object',
    properties: {
      slideNumber: { type: 'number', description: '1-based slide number to inspect (default 1).' },
      prompt: {
        type: 'string',
        description: 'Visual inspection focus (e.g. "Check layout spacing, text contrast over background image, overlapping cards, and overall visual balance").',
      },
      includeVision: { type: 'boolean', description: 'Set true (default) to render slide to JPEG and run multimodal Vision inspection.' },
      inspectElementId: { type: 'string', description: 'Optional specific image element ID on the slide to inspect directly at full resolution.' },
    },
  },
  execute: async (args, context) => {
    const id = context.activeDocument?.id || context.workspaceId;
    const shadow = getOrHydrateShadowDeck(id, context);
    if (!shadow) return { success: false, error: 'Active presentation not found.' };

    const slideIdx = Math.max(0, Math.min(shadow.slides.length - 1, Number(args.slideNumber || 1) - 1));
    const slide = shadow.slides[slideIdx];
    if (!slide) return { success: false, error: 'Slide not found.' };

    // Structural overlap & bounds audit
    const warnings: string[] = [];
    const contentEls = slide.elements.filter((e) => !e.hidden && e.type !== 'shape');
    for (let i = 0; i < contentEls.length; i++) {
      const a = contentEls[i];
      if (a.x < 0 || a.y < 0 || a.x + a.width > 100.5 || a.y + a.height > 100.5) {
        warnings.push(`Element "${a.id}" (${a.type}) extends outside slide canvas bounds.`);
      }
      for (let j = i + 1; j < contentEls.length; j++) {
        const b = contentEls[j];
        const overlapX = Math.max(0, Math.min(a.x + a.width, b.x + b.width) - Math.max(a.x, b.x));
        const overlapY = Math.max(0, Math.min(a.y + a.height, b.y + b.height) - Math.max(a.y, b.y));
        if (overlapX > 3 && overlapY > 3) {
          warnings.push(`Elements "${a.id}" (${a.type}) and "${b.id}" (${b.type}) overlap by ~${Math.round(overlapX)}%×${Math.round(overlapY)}%.`);
        }
      }
    }

    const wantVision = args.includeVision !== false;
    let visionAnalysis: Record<string, unknown> | undefined;
    let renderedInfo: { width: number; height: number; byteLength: number } | undefined;

    if (wantVision) {
      const inputs: VisionImageInput[] = [];

      // If caller asked for a specific embedded image element or background image
      if (typeof args.inspectElementId === 'string' && args.inspectElementId.trim()) {
        const eid = args.inspectElementId.trim();
        const foundEl = slide.elements.find((e) => e.id === eid && e.type === 'image');
        if (foundEl?.content?.startsWith('data:image/')) {
          inputs.push({
            sourceId: `${id}:s${slideIdx + 1}:${foundEl.id}`,
            filename: foundEl.imageAlt || `Slide ${slideIdx + 1} Image`,
            mimeType: foundEl.content.match(/^data:(image\/[^;]+)/)?.[1] || 'image/jpeg',
            dataUrl: foundEl.content,
            byteLength: foundEl.content.length,
          });
        }
      }

      if (inputs.length === 0) {
        const rendered = await renderActiveSlideToJpeg(shadow, slideIdx);
        if (rendered.ok) {
          renderedInfo = { width: rendered.width, height: rendered.height, byteLength: rendered.byteLength };
          inputs.push({
            sourceId: `${id}:slide-${slideIdx + 1}-render`,
            filename: `${shadow.title} - Slide ${slideIdx + 1}`,
            mimeType: 'image/jpeg',
            dataUrl: rendered.dataUrl,
            byteLength: rendered.byteLength,
          });
        }
      }

      if (inputs.length > 0 && context.providerId && context.apiKey) {
        const prompt =
          typeof args.prompt === 'string' && args.prompt.trim()
            ? args.prompt.trim()
            : 'Inspect this presentation slide carefully. Describe all visual elements, embedded images, text readability/contrast, alignment, any overlaps or awkward spacing, and suggest specific visual improvements if needed.';
        const vis = await executeVisionInspection(inputs, prompt, {
          providerId: context.providerId,
          modelId: context.modelId || '@cf/qwen/qwen3.8-27b',
          apiKey: context.apiKey,
          baseUrl: context.baseUrl,
          accountId: context.accountId,
          workspaceId: context.workspaceId,
          requestId: context.requestId,
          toolCallId: context.toolCallId,
          signal: context.abortSignal,
        });
        if (vis.success && vis.analysis) {
          visionAnalysis = {
            visualDescription: vis.analysis.visualDescription,
            extractedText: vis.analysis.extractedText,
            observations: vis.analysis.observations,
          };
        }
      }
    }

    return {
      success: true,
      data: {
        slideNumber: slideIdx + 1,
        slideId: slide.id,
        title: slide.title,
        sectionName: slide.sectionName,
        layout: slide.layout,
        hasBgImage: Boolean(slide.bgImage),
        renderedImage: renderedInfo,
        visionAnalysis,
        layoutWarnings: warnings,
        elements: slide.elements.map((e, i) => ({
          index: i,
          id: e.id,
          type: e.type,
          shapeKind: e.shapeKind,
          content: e.type === 'image' ? e.imageAlt || '[image]' : e.content.slice(0, 120),
          x: e.x,
          y: e.y,
          width: e.width,
          height: e.height,
          zIndex: e.zIndex ?? 1,
          fontSize: e.fontSize,
          color: e.color,
          bgColor: e.bgColor,
          animation: e.animation,
        })),
      },
      activitySummary: visionAnalysis
        ? `Visually inspected Slide ${slideIdx + 1} (${warnings.length} layout warning(s))`
        : `Audited Slide ${slideIdx + 1} structure (${slide.elements.length} elements, ${warnings.length} warning(s))`,
    };
  },
};

// ─────────────────────────────────────────────────────────────────────────────
// Presentation Modification Tools
// ─────────────────────────────────────────────────────────────────────────────

export const addSlideTool: ToolCatalogEntry = {
  id: 'add_slide',
  name: 'add_slide',
  label: 'Add Slide',
  description:
    'Add a new slide with layout ("title", "title_content", "section_header", "two_content", "comparison", "title_only", "blank", "caption_picture", "big_number"), title, body, speaker notes, sectionName, background, custom elements (including shapes/cards/images/equations/inline animations), and transition.',
  category: 'presentation',
  workspace: ['slide'],
  risk: 'modifying',
  availability: 'implemented',
  parameters: {
    type: 'object',
    properties: {
      layout: { type: 'string', description: 'Slide layout template name.' },
      title: { type: 'string', description: 'Main heading on the slide.' },
      subtitle: { type: 'string', description: 'Subtitle text (when layout supports subtitle).' },
      body: { type: 'string', description: 'Main body copy or bullet points.' },
      notes: { type: 'string', description: 'Speaker notes for Presenter View.' },
      sectionName: { type: 'string', description: 'Optional PowerPoint section header starting at this slide.' },
      insertAt: { type: 'number', description: 'Optional 0-based index to insert the slide at.' },
      transition: { type: 'string', description: `Transition effect (${SLIDE_TRANSITION_CATALOG.map((t) => t.id).slice(0, 10).join(', ')}, etc.).` },
      bgColor: { type: 'string', description: 'Optional background hex color.' },
      bgGradient: { type: 'string', description: 'Optional CSS gradient string.' },
      bgImage: { type: 'string', description: 'Optional generated assetRef (`generated:...`), image URL, or data URI for full-bleed slide background.' },
      bgImageFit: { type: 'string', enum: ['cover', 'contain'], description: 'Background image scaling mode.' },
      bgImageOpacity: { type: 'number', description: 'Background image opacity 0.1 to 1.' },
      bgOverlayColor: { type: 'string', description: 'Optional translucent overlay scrim over bgImage (e.g. "rgba(15,23,42,0.55)") so text stays crisp.' },
      footerText: { type: 'string', description: 'Optional slide footer label.' },
      elements: { type: 'array', description: 'Optional custom array of SlideElement definitions (can include inline animation object).', items: { type: 'object' } },
    },
  },
  execute: async (args, context) => {
    const nextArgs = { ...args };
    if (typeof nextArgs.bgImage === 'string' && nextArgs.bgImage.trim()) {
      const resolved = await resolveImageForSlide(nextArgs.bgImage, undefined, context);
      if (!resolved.ok) return { success: false, error: resolved.error };
      nextArgs.bgImage = resolved.dataUrl;
    }
    if (Array.isArray(nextArgs.elements)) {
      const resolvedEls: Array<Record<string, unknown>> = [];
      for (const rawEl of nextArgs.elements as Array<Record<string, unknown>>) {
        if (rawEl && rawEl.type === 'image' && (rawEl.content || rawEl.src || rawEl.url)) {
          const resolved = await resolveImageForSlide(rawEl.content || rawEl.src || rawEl.url, rawEl.sourceId, context);
          if (!resolved.ok) return { success: false, error: resolved.error };
          resolvedEls.push({ ...rawEl, content: resolved.dataUrl });
        } else {
          resolvedEls.push(rawEl);
        }
      }
      nextArgs.elements = resolvedEls;
    }
    return dispatchSlideAction('add_slide', nextArgs, context);
  },
};

export const updateSlideTool: ToolCatalogEntry = {
  id: 'update_slide',
  name: 'update_slide',
  label: 'Update Slide',
  description: 'Update an existing slide title, primary text body, speaker notes, sectionName, background color/gradient/image, footer, or hidden status.',
  category: 'presentation',
  workspace: ['slide'],
  risk: 'modifying',
  availability: 'implemented',
  parameters: {
    type: 'object',
    properties: {
      slideNumber: { type: 'number', description: '1-based slide number to update.' },
      title: { type: 'string', description: 'New slide title.' },
      body: { type: 'string', description: 'New primary body text.' },
      notes: { type: 'string', description: 'Speaker notes text.' },
      sectionName: { type: 'string', description: 'PowerPoint section title (pass "" to clear).' },
      bgColor: { type: 'string', description: 'Hex background color.' },
      bgGradient: { type: 'string', description: 'CSS linear-gradient string.' },
      bgImage: { type: 'string', description: 'Generated assetRef, image URL, or data URI.' },
      bgImageFit: { type: 'string', enum: ['cover', 'contain'] },
      bgImageOpacity: { type: 'number' },
      bgOverlayColor: { type: 'string' },
      footerText: { type: 'string' },
      hidden: { type: 'boolean', description: 'Hide slide during Slide Show.' },
    },
    required: ['slideNumber'],
  },
  execute: async (args, context) => {
    const nextArgs = { ...args };
    if (typeof nextArgs.bgImage === 'string' && nextArgs.bgImage.trim()) {
      const resolved = await resolveImageForSlide(nextArgs.bgImage, undefined, context);
      if (!resolved.ok) return { success: false, error: resolved.error };
      nextArgs.bgImage = resolved.dataUrl;
    }
    return dispatchSlideAction('update_slide', nextArgs, context);
  },
};

export const deleteSlideTool: ToolCatalogEntry = {
  id: 'delete_slide',
  name: 'delete_slide',
  label: 'Delete Slide',
  description: 'Delete a slide from the deck by 1-based slideNumber.',
  category: 'presentation',
  workspace: ['slide'],
  risk: 'destructive',
  availability: 'implemented',
  parameters: {
    type: 'object',
    properties: { slideNumber: { type: 'number', description: '1-based slide number to delete.' } },
    required: ['slideNumber'],
  },
  execute: (args, context) => dispatchSlideAction('delete_slide', args, context),
};

export const duplicateSlideTool: ToolCatalogEntry = {
  id: 'duplicate_slide',
  name: 'duplicate_slide',
  label: 'Duplicate Slide',
  description: 'Duplicate a slide by 1-based slideNumber.',
  category: 'presentation',
  workspace: ['slide'],
  risk: 'modifying',
  availability: 'implemented',
  parameters: {
    type: 'object',
    properties: { slideNumber: { type: 'number', description: '1-based slide number to duplicate.' } },
    required: ['slideNumber'],
  },
  execute: (args, context) => dispatchSlideAction('duplicate_slide', args, context),
};

export const reorderSlidesTool: ToolCatalogEntry = {
  id: 'reorder_slides',
  name: 'reorder_slides',
  label: 'Reorder Slides',
  description: 'Move a slide from 0-based fromIndex to toIndex.',
  category: 'presentation',
  workspace: ['slide'],
  risk: 'modifying',
  availability: 'implemented',
  parameters: {
    type: 'object',
    properties: {
      fromIndex: { type: 'number', description: 'Current 0-based index.' },
      toIndex: { type: 'number', description: 'Target 0-based index.' },
    },
    required: ['fromIndex', 'toIndex'],
  },
  execute: (args, context) => dispatchSlideAction('reorder_slides', args, context),
};

export const setSlideLayoutTool: ToolCatalogEntry = {
  id: 'set_slide_layout',
  name: 'set_slide_layout',
  label: 'Set Slide Layout',
  description: 'Change a slide layout ("title", "title_content", "section_header", "two_content", "comparison", "title_only", "blank", "caption_picture", "big_number").',
  category: 'presentation',
  workspace: ['slide'],
  risk: 'modifying',
  availability: 'implemented',
  parameters: {
    type: 'object',
    properties: {
      slideNumber: { type: 'number', description: '1-based slide number.' },
      layout: { type: 'string', description: 'Layout ID.' },
      preserveContent: { type: 'boolean', description: 'Preserve existing text (default true).' },
    },
    required: ['slideNumber', 'layout'],
  },
  execute: (args, context) => dispatchSlideAction('set_slide_layout', args, context),
};

export const applyPresentationThemeTool: ToolCatalogEntry = {
  id: 'apply_presentation_theme',
  name: 'apply_presentation_theme',
  label: 'Apply Presentation Theme',
  description: 'Apply a unified PowerPoint/Google Slides design theme ("docium_emerald", "clean_light", "midnight_slate", "warm_editorial", "royal_indigo", "amber_horizon", "monochrome_noir") across the entire deck.',
  category: 'presentation',
  workspace: ['slide'],
  risk: 'modifying',
  availability: 'implemented',
  parameters: {
    type: 'object',
    properties: {
      theme: { type: 'string', description: 'Theme ID.' },
    },
    required: ['theme'],
  },
  execute: (args, context) => dispatchSlideAction('apply_presentation_theme', args, context),
};

export const setSlideBackgroundTool: ToolCatalogEntry = {
  id: 'set_slide_background',
  name: 'set_slide_background',
  label: 'Set Slide Background',
  description: 'Set slide background solid color, CSS gradient, OR verified image (`generated:...` from generate_image, direct imageUrl from search_web_images, or attached workspace sourceId) with optional opacity & dark/light scrim.',
  category: 'presentation',
  workspace: ['slide'],
  risk: 'modifying',
  availability: 'implemented',
  parameters: {
    type: 'object',
    properties: {
      slideNumber: { type: 'number', description: '1-based slide number.' },
      bgColor: { type: 'string', description: 'Background hex color.' },
      bgGradient: { type: 'string', description: 'Optional CSS gradient string.' },
      bgImage: { type: 'string', description: 'Generated assetRef (`generated:...`), image URL from search_web_images, or data:image/... URI.' },
      sourceId: { type: 'string', description: 'Optional workspace attached image sourceId.' },
      bgImageFit: { type: 'string', enum: ['cover', 'contain'], description: 'Background image fit mode (default "cover").' },
      bgImageOpacity: { type: 'number', description: 'Background image opacity between 0.1 and 1.' },
      bgOverlayColor: { type: 'string', description: 'Translucent overlay color over background image (e.g. "rgba(15,23,42,0.5)").' },
      clearBgImage: { type: 'boolean', description: 'Remove background image from slide.' },
      applyToAll: { type: 'boolean', description: 'Apply across every slide.' },
    },
  },
  execute: async (args, context) => {
    const nextArgs = { ...args };
    if (nextArgs.bgImage || nextArgs.sourceId) {
      const resolved = await resolveImageForSlide(nextArgs.bgImage, nextArgs.sourceId, context);
      if (!resolved.ok) return { success: false, error: resolved.error };
      nextArgs.bgImage = resolved.dataUrl;
    }
    return dispatchSlideAction('set_slide_background', nextArgs, context);
  },
};

export const addSlideElementTool: ToolCatalogEntry = {
  id: 'add_slide_element',
  name: 'add_slide_element',
  label: 'Add Slide Element',
  description: 'Add a positioned text box, title, subtitle, vector MS Office shape (33 kinds), LaTeX equation, code block, image, or hyperlink element to a slide using 0..100 percentage coordinates, shadows, rounded corners, gradients, opacity, rotation, zIndex, and optional inline animation.',
  category: 'presentation',
  workspace: ['slide'],
  risk: 'modifying',
  availability: 'implemented',
  parameters: {
    type: 'object',
    properties: {
      slideNumber: { type: 'number', description: '1-based slide number.' },
      type: { type: 'string', enum: ['title', 'subtitle', 'text', 'shape', 'link', 'code', 'equation', 'image'], description: 'Element type.' },
      shapeKind: { type: 'string', description: 'MS Office shape kind (rectangle, rounded_rect, ellipse, triangle, right_triangle, diamond, pentagon, hexagon, octagon, cross, heart, cloud, star, star_4, banner, badge, callout, oval_callout, line, line_arrow, line_left_arrow, line_double_arrow, connector, arrow_right, arrow_left, arrow_up, arrow_down, process, decision, terminator, document, data, database).' },
      content: { type: 'string', description: 'Text content, LaTeX expression, or image URL/assetRef.' },
      sourceId: { type: 'string', description: 'Optional attached image sourceId when type="image".' },
      x: { type: 'number', description: 'Left position % (0-95).' },
      y: { type: 'number', description: 'Top position % (0-95).' },
      width: { type: 'number', description: 'Width % (2-100).' },
      height: { type: 'number', description: 'Height % (1-100).' },
      zIndex: { type: 'number', description: 'Stack order (0 = behind content, 10+ = foreground).' },
      opacity: { type: 'number', description: '0..1 transparency.' },
      rotation: { type: 'number', description: 'Rotation degrees (-180..180).' },
      fontFamily: { type: 'string' },
      fontSize: { type: 'number', description: 'Font size px.' },
      bold: { type: 'boolean' },
      italic: { type: 'boolean' },
      color: { type: 'string', description: 'Hex text color.' },
      bgColor: { type: 'string', description: 'Hex fill color.' },
      gradient: { type: 'string', description: 'CSS linear-gradient fill.' },
      borderColor: { type: 'string' },
      borderWidth: { type: 'number' },
      borderRadius: { type: 'number' },
      shadow: { type: 'string', enum: ['none', 'sm', 'md', 'lg', 'glow'] },
      textAlign: { type: 'string', enum: ['left', 'center', 'right', 'justify'] },
      verticalAlign: { type: 'string', enum: ['top', 'middle', 'bottom'] },
      listType: { type: 'string', enum: ['none', 'bullet', 'numbered'] },
      href: { type: 'string', description: 'Optional hyperlink URL.' },
      animation: { type: 'object', description: 'Optional inline animation ({ effect, category, direction, trigger, durationMs, delayMs }).' },
    },
    required: ['slideNumber', 'type'],
  },
  execute: async (args, context) => {
    const nextArgs = { ...args };
    if (nextArgs.type === 'image') {
      const resolved = await resolveImageForSlide(nextArgs.content || nextArgs.src || nextArgs.url, nextArgs.sourceId, context);
      if (!resolved.ok) return { success: false, error: resolved.error };
      nextArgs.content = resolved.dataUrl;
    }
    return dispatchSlideAction('add_slide_element', nextArgs, context);
  },
};

export const updateSlideElementTool: ToolCatalogEntry = {
  id: 'update_slide_element',
  name: 'update_slide_element',
  label: 'Update Slide Element',
  description: 'Update content, geometry, typography, fill, border, rotation, animation, or hyperlink of any element on a slide. Matches elementId OR semantic role ("title", "subtitle", "body", "image", "chart", "table", "latest") OR elementIndex.',
  category: 'presentation',
  workspace: ['slide'],
  risk: 'modifying',
  availability: 'implemented',
  parameters: {
    type: 'object',
    properties: {
      slideNumber: { type: 'number', description: '1-based slide number.' },
      elementId: { type: 'string', description: 'Element ID or role ("title", "body", "image", etc.).' },
      elementIndex: { type: 'number', description: 'Optional 0-based index.' },
      elementType: { type: 'string', description: 'Optional element type hint.' },
      patch: { type: 'object', description: 'Fields to update on the element.' },
    },
    required: ['slideNumber', 'patch'],
  },
  execute: async (args, context) => {
    const patch = (args.patch && typeof args.patch === 'object' ? { ...(args.patch as Record<string, unknown>) } : {}) as Record<string, unknown>;
    if (typeof patch.content === 'string' && (/^generated:|^https?:\/\//i.test(patch.content) || args.elementType === 'image')) {
      const resolved = await resolveImageForSlide(patch.content, undefined, context);
      if (!resolved.ok) return { success: false, error: resolved.error };
      patch.content = resolved.dataUrl;
    }
    return dispatchSlideAction('update_slide_element', { ...args, patch }, context);
  },
};

export const deleteSlideElementTool: ToolCatalogEntry = {
  id: 'delete_slide_element',
  name: 'delete_slide_element',
  label: 'Delete Slide Element',
  description: 'Delete an element from a slide by elementId, role, or elementIndex.',
  category: 'presentation',
  workspace: ['slide'],
  risk: 'destructive',
  availability: 'implemented',
  parameters: {
    type: 'object',
    properties: {
      slideNumber: { type: 'number' },
      elementId: { type: 'string' },
      elementIndex: { type: 'number' },
    },
    required: ['slideNumber'],
  },
  execute: (args, context) => dispatchSlideAction('delete_slide_element', args, context),
};

export const arrangeSlideElementsTool: ToolCatalogEntry = {
  id: 'arrange_slide_elements',
  name: 'arrange_slide_elements',
  label: 'Arrange & Reposition Slide Elements',
  description: 'Align objects (left/center/right/top/middle/bottom), distribute objects evenly horizontally/vertically, reorder z-index layers (front/back/forward/backward), OR batch-adjust exact (x, y, width, height, zIndex, rotation) positions of multiple elements cleanly.',
  category: 'presentation',
  workspace: ['slide'],
  risk: 'modifying',
  availability: 'implemented',
  parameters: {
    type: 'object',
    properties: {
      slideNumber: { type: 'number', description: '1-based slide number.' },
      elementId: { type: 'string', description: 'Single target element ID or role.' },
      elementIds: { type: 'array', items: { type: 'string' }, description: 'Multiple element IDs for align/distribute.' },
      mode: {
        type: 'string',
        enum: [
          'front', 'back', 'forward', 'backward',
          'align_left', 'align_center', 'align_right',
          'align_top', 'align_middle', 'align_bottom',
          'distribute_h', 'distribute_v',
        ],
        description: 'Arrange / alignment / distribution mode.',
      },
      positions: {
        type: 'array',
        description: 'Explicit new coordinates/bounds per elementId/role to fix overlaps or lay out cards cleanly.',
        items: { type: 'object' },
      },
    },
    required: ['slideNumber'],
  },
  execute: (args, context) => dispatchSlideAction('arrange_slide_elements', args, context),
};

export const decorateSlideTool: ToolCatalogEntry = {
  id: 'decorate_slide',
  name: 'decorate_slide',
  label: 'Decorate Slide Design',
  description: 'Polish slide visuals and typography hierarchy by applying decorative accent bars, geometric corner graphics, modern elevated cards, KPI blocks, timeline tracks, glass overlays over background photos, or divider rules.',
  category: 'presentation',
  workspace: ['slide'],
  risk: 'modifying',
  availability: 'implemented',
  parameters: {
    type: 'object',
    properties: {
      slideNumber: { type: 'number', description: '1-based slide number.' },
      style: {
        type: 'string',
        enum: ['modern_cards', 'accent_bars', 'geometric_corners', 'timeline_track', 'stats_kpis', 'glass_overlay', 'minimal_divider'],
        description: 'Decoration style preset.',
      },
      accentColor: { type: 'string', description: 'Optional accent hex color.' },
      cardBg: { type: 'string', description: 'Optional card fill color.' },
      applyToAll: { type: 'boolean', description: 'Apply decoration style across every slide.' },
    },
    required: ['style'],
  },
  execute: (args, context) => dispatchSlideAction('decorate_slide', args, context),
};

export const setSlideTransitionTool: ToolCatalogEntry = {
  id: 'set_slide_transition',
  name: 'set_slide_transition',
  label: 'Set Slide Transition',
  description: `Set MS PowerPoint slide transition effect (${SLIDE_TRANSITION_CATALOG.map((t) => t.id).join(', ')}), duration, direction, content-only push mode for shared backgrounds, and auto-advance timing. Automatically verifies directional continuity against the previous slide unless forceDirection=true.`,
  category: 'presentation',
  workspace: ['slide'],
  risk: 'modifying',
  availability: 'implemented',
  parameters: {
    type: 'object',
    properties: {
      slideNumber: { type: 'number', description: '1-based slide number.' },
      transition: { type: 'string', description: 'Transition effect ID.' },
      durationMs: { type: 'number', description: 'Duration in ms (e.g. 500, 1200, 2000, 3000).' },
      direction: {
        type: 'string',
        enum: ['left', 'right', 'top', 'bottom'],
        description:
          'Direction the CONTENT moves toward, NOT the edge it enters from. "top" = content scrolls upward, bottom → top (same movement as PowerPoint "Push From Bottom"); "bottom" = content moves downward, top → bottom (PowerPoint "Push From Top"); "left" = content moves leftward, right → left (PowerPoint "Push From Right"); "right" = content moves rightward, left → right (PowerPoint "Push From Left"). Example: user asks for a transition moving bottom-to-top → use "top". This differs from element-animation directions (from_bottom, ...), which name the edge content enters from.',
      },
      contentOnly: {
        type: 'boolean',
        description:
          'When true on push transitions, keeps the shared background static and slides only the foreground content. Leave omitted to auto-detect shared backgrounds.',
      },
      autoFixAll: {
        type: 'boolean',
        description: 'When true, also auto-reconciles directional transitions across all consecutive slides in the deck.',
      },
      forceDirection: {
        type: 'boolean',
        description: 'Set true to force the exact direction without element-continuity auto-correction.',
      },
      advanceOnClick: { type: 'boolean', description: 'Advance slide on mouse click (default true).' },
      advanceAfterMs: { type: 'number', description: 'Optional auto-advance delay in ms (0 or omit to disable).' },
      applyToAll: { type: 'boolean', description: 'Apply transition to every slide in deck.' },
    },
    required: ['transition'],
  },
  execute: (args, context) => dispatchSlideAction('set_slide_transition', args, context),
};

export const analyzeSlideTransitionsTool: ToolCatalogEntry = {
  id: 'analyze_slide_transitions',
  name: 'analyze_slide_transitions',
  label: 'Analyze Slide Transitions',
  description:
    'Analyze consecutive slide pairs (elements, edge continuity, matched-object motion, and shared backgrounds) to recommend or verify directional transitions (left/right/top/bottom) and whether push transitions should keep the background static (content_push vs slide_push).',
  category: 'presentation',
  workspace: ['slide'],
  risk: 'read_only',
  availability: 'implemented',
  parameters: {
    type: 'object',
    properties: {
      slideNumber: {
        type: 'number',
        description: 'Optional 1-based target slide number (compares with previous slide). Omit to analyze the entire deck.',
      },
      slideNumbers: {
        type: 'array',
        items: { type: 'number' },
        description: 'Optional list of 1-based slide numbers to analyze.',
      },
      autoFix: {
        type: 'boolean',
        description: 'Set true to automatically fix mismatched directional transitions across the analyzed slides.',
      },
    },
  },
  execute: (args, context) => dispatchSlideAction('analyze_slide_transitions', args, context),
};

export const setElementAnimationTool: ToolCatalogEntry = {
  id: 'set_element_animation',
  name: 'set_element_animation',
  label: 'Set Element Animation',
  description: `Apply PowerPoint animations flexibly (${SLIDE_ANIMATION_CATALOG.map((a) => a.id).slice(0, 18).join(', ')}, emphasis pulse/spin/teeter/wave, exit fade_out/fly_out, motion paths path_right/path_arc/path_loop, etc.) to a single element (elementId or role like "title"/"body"/"image"), multiple elements (elementIds), or the entire slide (applyToSlide=true with stagger).`,
  category: 'presentation',
  workspace: ['slide'],
  risk: 'modifying',
  availability: 'implemented',
  parameters: {
    type: 'object',
    properties: {
      slideNumber: { type: 'number', description: '1-based slide number.' },
      elementId: { type: 'string', description: 'Element ID or role ("title", "subtitle", "body", "image", "chart", "table", "latest").' },
      elementIds: { type: 'array', items: { type: 'string' }, description: 'Multiple element IDs or roles to animate in sequence.' },
      applyToSlide: { type: 'boolean', description: 'Set true to animate every element on the slide cleanly.' },
      staggerAfterPrevious: { type: 'boolean', description: 'Chain multi-element animations with after_previous.' },
      staggerDelayMs: { type: 'number', description: 'Delay increment per element in ms.' },
      effect: { type: 'string', description: 'Animation effect ID.' },
      category: { type: 'string', enum: ['entrance', 'emphasis', 'exit', 'motion'] },
      direction: { type: 'string', description: 'Direction (from_bottom, from_left, from_right, from_top, etc.).' },
      trigger: { type: 'string', enum: ['on_click', 'with_previous', 'after_previous'] },
      durationMs: { type: 'number' },
      delayMs: { type: 'number' },
      motionX: { type: 'number', description: 'Horizontal motion path delta %.' },
      motionY: { type: 'number', description: 'Vertical motion path delta %.' },
      order: { type: 'number', description: 'Explicit animation sequence number.' },
      append: { type: 'boolean', description: 'Append animation instead of replacing existing.' },
      remove: { type: 'boolean', description: 'Remove animation from target element(s).' },
    },
    required: ['slideNumber'],
  },
  execute: (args, context) => dispatchSlideAction('set_element_animation', args, context),
};

export const insertSlideTableTool: ToolCatalogEntry = {
  id: 'insert_slide_table',
  name: 'insert_slide_table',
  label: 'Insert Slide Table',
  description: 'Insert a formatted table onto a slide.',
  category: 'presentation',
  workspace: ['slide'],
  risk: 'modifying',
  availability: 'implemented',
  parameters: {
    type: 'object',
    properties: {
      slideNumber: { type: 'number' },
      rows: { type: 'array', description: '2D array of string cell values.', items: { type: 'array', items: { type: 'string' } } },
      x: { type: 'number' },
      y: { type: 'number' },
      width: { type: 'number' },
      height: { type: 'number' },
      accentColor: { type: 'string' },
      animation: { type: 'object' },
    },
    required: ['slideNumber', 'rows'],
  },
  execute: (args, context) => dispatchSlideAction('insert_slide_table', args, context),
};

export const insertSlideChartTool: ToolCatalogEntry = {
  id: 'insert_slide_chart',
  name: 'insert_slide_chart',
  label: 'Insert Slide Chart',
  description: 'Insert an interactive bar, line, area, or pie chart onto a slide.',
  category: 'presentation',
  workspace: ['slide'],
  risk: 'modifying',
  availability: 'implemented',
  parameters: {
    type: 'object',
    properties: {
      slideNumber: { type: 'number' },
      chartType: { type: 'string', enum: ['bar', 'line', 'pie', 'area'] },
      title: { type: 'string' },
      categories: { type: 'array', items: { type: 'string' } },
      series: { type: 'array', items: { type: 'object' } },
      x: { type: 'number' },
      y: { type: 'number' },
      width: { type: 'number' },
      height: { type: 'number' },
      animation: { type: 'object' },
    },
    required: ['slideNumber', 'chartType', 'categories', 'series'],
  },
  execute: (args, context) => dispatchSlideAction('insert_slide_chart', args, context),
};

export const insertSlideImageTool: ToolCatalogEntry = {
  id: 'insert_slide_image',
  name: 'insert_slide_image',
  label: 'Insert Slide Image',
  description: 'Insert a verified image onto a slide from a generated `assetRef` (`generated:...` returned by generate_image), a verified direct imageUrl from `search_web_images`, a data URI, or an attached workspace `sourceId`.',
  category: 'presentation',
  workspace: ['slide'],
  risk: 'modifying',
  availability: 'implemented',
  parameters: {
    type: 'object',
    properties: {
      slideNumber: { type: 'number' },
      src: { type: 'string', description: 'Generated assetRef (`generated:...`), image URL from search_web_images, or data:image/... URI.' },
      sourceId: { type: 'string', description: 'Optional attached workspace image ID/filename.' },
      alt: { type: 'string' },
      fit: { type: 'string', enum: ['contain', 'cover', 'fill'] },
      x: { type: 'number' },
      y: { type: 'number' },
      width: { type: 'number' },
      height: { type: 'number' },
      borderRadius: { type: 'number' },
      opacity: { type: 'number' },
      rotation: { type: 'number' },
      zIndex: { type: 'number' },
      shadow: { type: 'string', enum: ['none', 'sm', 'md', 'lg', 'glow'] },
      animation: { type: 'object' },
    },
    required: ['slideNumber'],
  },
  execute: async (args, context) => {
    const resolved = await resolveImageForSlide(args.src || args.url, args.sourceId, context);
    if (!resolved.ok) {
      return { success: false, error: resolved.error };
    }
    const res = await dispatchSlideAction('insert_slide_image', { ...args, src: resolved.dataUrl }, context);
    const rawCandidate = String(args.src || args.url || '').trim();
    if (res.success && /^https?:\/\//i.test(rawCandidate)) {
      return {
        ...res,
        structuredBlock: {
          type: 'image' as const,
          image: {
            id: `slideimg-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
            url: rawCandidate,
            prompt: String(args.alt || 'Slide web image'),
            aspectRatio: '16:9' as const,
            provider: 'Web Image',
            createdAt: new Date().toISOString(),
          },
        },
      };
    }
    return res;
  },
};

export const configureSlideNumbersTool: ToolCatalogEntry = {
  id: 'configure_slide_numbers',
  name: 'configure_slide_numbers',
  label: 'Configure Slide Numbers & Footer',
  description: 'Enable or customize slide numbers across slides (position, format, custom template, startFrom, skipTitleSlide, fontSize, color) and slide footer text.',
  category: 'presentation',
  workspace: ['slide'],
  risk: 'modifying',
  availability: 'implemented',
  parameters: {
    type: 'object',
    properties: {
      enabled: { type: 'boolean', description: 'Show or hide slide numbers across the deck.' },
      position: { type: 'string', enum: ['bottom-right', 'bottom-center', 'bottom-left', 'top-right', 'top-left'] },
      format: { type: 'string', enum: ['number', 'number_of_total', 'slide_n', 'slide_n_of_total', 'custom'] },
      customTemplate: { type: 'string', description: 'Custom template using {n} and {total}.' },
      startFrom: { type: 'number' },
      skipTitleSlide: { type: 'boolean' },
      fontSize: { type: 'number' },
      color: { type: 'string' },
      footerText: { type: 'string' },
      slideNumber: { type: 'number', description: 'Optional 1-based slide number for perSlideShow or per-slide footer.' },
      perSlideShow: { type: 'boolean', description: 'Force show/hide on specific slideNumber.' },
    },
  },
  execute: (args, context) => dispatchSlideAction('configure_slide_numbers', args, context),
};

export const manageSlideSectionsTool: ToolCatalogEntry = {
  id: 'manage_slide_sections',
  name: 'manage_slide_sections',
  label: 'Manage Presentation Sections',
  description: 'Organize slides into named PowerPoint Sections (add section header starting at a slide, rename a section, assign slide, or remove section).',
  category: 'presentation',
  workspace: ['slide'],
  risk: 'modifying',
  availability: 'implemented',
  parameters: {
    type: 'object',
    properties: {
      action: { type: 'string', enum: ['add_section', 'rename_section', 'remove_section', 'assign_slide', 'clear_all'] },
      slideNumber: { type: 'number', description: '1-based starting slide number for the section.' },
      sectionName: { type: 'string', description: 'Section title.' },
      oldSectionName: { type: 'string', description: 'Existing section name when renaming.' },
    },
    required: ['action'],
  },
  execute: (args, context) => dispatchSlideAction('manage_slide_sections', args, context),
};

export const setSlideSizeTool: ToolCatalogEntry = {
  id: 'set_slide_size',
  name: 'set_slide_size',
  label: 'Set Slide Aspect Ratio',
  description: 'Switch presentation canvas aspect ratio between 16:9 widescreen, 4:3 standard, and 16:10.',
  category: 'presentation',
  workspace: ['slide'],
  risk: 'modifying',
  availability: 'implemented',
  parameters: {
    type: 'object',
    properties: {
      aspectRatio: { type: 'string', enum: ['16:9', '4:3', '16:10'] },
    },
    required: ['aspectRatio'],
  },
  execute: (args, context) => dispatchSlideAction('set_slide_size', args, context),
};

export const findAndReplaceSlidesTool: ToolCatalogEntry = {
  id: 'find_and_replace_slides',
  name: 'find_and_replace_slides',
  label: 'Find & Replace Across Deck',
  description: 'Search and replace text across all slides and speaker notes.',
  category: 'presentation',
  workspace: ['slide'],
  risk: 'modifying',
  availability: 'implemented',
  parameters: {
    type: 'object',
    properties: {
      query: { type: 'string' },
      replaceWith: { type: 'string' },
      caseSensitive: { type: 'boolean' },
    },
    required: ['query', 'replaceWith'],
  },
  execute: (args, context) => dispatchSlideAction('find_and_replace_slides', args, context),
};

export const manageSlideVersionsTool: ToolCatalogEntry = {
  id: 'manage_slide_versions',
  name: 'manage_slide_versions',
  label: 'Manage Deck Versions',
  description: 'Save a named presentation version snapshot or list saved checkpoints.',
  category: 'presentation',
  workspace: ['slide'],
  risk: 'modifying',
  availability: 'implemented',
  parameters: {
    type: 'object',
    properties: {
      action: { type: 'string', enum: ['save', 'list'] },
      label: { type: 'string' },
    },
    required: ['action'],
  },
  execute: (args, context) => dispatchSlideAction('manage_slide_versions', args, context),
};

export const exportPresentationTool: ToolCatalogEntry = {
  id: 'export_presentation',
  name: 'export_presentation',
  label: 'Export Presentation',
  description: 'Export the active presentation deck as .pptx (PowerPoint), .pdf (Print), or .html.',
  category: 'presentation',
  workspace: ['slide'],
  risk: 'read_only',
  availability: 'implemented',
  parameters: {
    type: 'object',
    properties: {
      format: { type: 'string', enum: ['pptx', 'pdf', 'html'] },
    },
    required: ['format'],
  },
  execute: (args, context) => dispatchSlideAction('export_presentation', args, context),
};

export const composeSlideTool: ToolCatalogEntry = {
  id: 'compose_slide',
  name: 'compose_slide',
  label: 'Compose Designer Slide',
  description:
    'PRIMARY SLIDE CREATION TOOL (Gamma / Beautiful.ai design-system engine). Composes a complete, balanced, high-contrast, theme-cohesive slide from a semantic blueprint in ONE call — automatically handling typography hierarchy, grid geometry, unified KPI/feature/milestone cards, theme-matched dark/light charts & tables, adaptive gradient image scrims (guaranteed WCAG text readability), and choreographed animations. Use this whenever creating a new slide or redesigning an existing slide.',
  category: 'presentation',
  workspace: ['slide'],
  risk: 'modifying',
  availability: 'implemented',
  parameters: {
    type: 'object',
    properties: {
      archetype: {
        type: 'string',
        enum: SLIDE_ARCHETYPE_IDS,
        description:
          'Visual layout archetype: "hero_cinematic" (cover with full-bleed scrimmed photo + left display typography), "hero_split" (55% clean typography + 45% cropped hero photo), "kpi_dashboard" (header + unified KPI cards + optional theme-matched chart/insights), "timeline_roadmap" (horizontal milestone track + date pills + detail cards), "bento_grid" (asymmetric modern Bento tiles), "data_table_spotlight" (theme-integrated table/chart + takeaway callout cards), "comparison_cards" (2-3 balanced columns), "image_feature" (framed rounded photo beside structured cards), "process_steps" (3-4 numbered steps with arrows), "quote_impact" (editorial quote card), "closing_cta" (impactful closing slide).',
      },
      mode: {
        type: 'string',
        enum: ['add', 'replace'],
        description: 'Use "replace" (with slideNumber: 1) to replace the default starter slide 1, or "add" to insert a new slide.',
      },
      slideNumber: {
        type: 'number',
        description: '1-based slide index when redesigning/replacing an existing slide.',
      },
      position: {
        type: 'number',
        description: 'Optional 1-based insertion index when mode is "add".',
      },
      theme: {
        type: 'string',
        enum: ['docium_emerald', 'clean_light', 'midnight_slate', 'warm_editorial', 'royal_indigo', 'amber_horizon', 'monochrome_noir'],
        description: 'Visual theme. Pick one cohesive theme for the deck (e.g. "midnight_slate" or "amber_horizon" for dark tech/space/pitch decks, "docium_emerald" / "clean_light" / "warm_editorial" / "royal_indigo" for clean editorial/executive decks).',
      },
      applyThemeToDeck: {
        type: 'boolean',
        description: 'Set true on Slide 1 to set the deck-wide theme automatically.',
      },
      deckTitle: {
        type: 'string',
        description: 'Optional presentation deck title (set on Slide 1 to rename "Untitled Presentation" to the deck title automatically).',
      },
      eyebrow: { type: 'string', description: 'Short uppercase kicker label (2-4 words, e.g. "Q4 EXECUTIVE BRIEF").' },
      title: { type: 'string', description: 'Crisp display headline for the slide.' },
      subtitle: { type: 'string', description: 'Concise supporting subtitle (1 short sentence).' },
      body: { type: 'string', description: 'Optional body paragraph when needed.' },
      bullets: {
        type: 'array',
        items: { type: 'string' },
        description: 'Concise bullet points (keep 3-5 max, scannable).',
      },
      metrics: {
        type: 'array',
        description: '2-4 KPI metrics for "kpi_dashboard", "data_table_spotlight", or "timeline_roadmap".',
        items: {
          type: 'object',
          properties: {
            value: { type: 'string', description: 'Big bold stat, e.g. "6,000+" or "$14.2M" or "42%".' },
            label: { type: 'string', description: 'Short metric title.' },
            detail: { type: 'string', description: 'Optional 1-line context.' },
            badge: { type: 'string', description: 'Optional trend pill, e.g. "+28% YoY".' },
            accentColor: { type: 'string' },
          },
          required: ['value', 'label'],
        },
      },
      items: {
        type: 'array',
        description: 'Structured cards/columns/steps/takeaways for "bento_grid", "comparison_cards", "image_feature", "process_steps", "kpi_dashboard", "data_table_spotlight", or "closing_cta" (up to 3 takeaway cards). Supports per-item "imageUrl" for photo-panel Bento Grids & Comparison Cards!',
        items: {
          type: 'object',
          properties: {
            eyebrow: { type: 'string' },
            title: { type: 'string' },
            body: { type: 'string' },
            bullets: { type: 'array', items: { type: 'string' } },
            badge: { type: 'string' },
            accentColor: { type: 'string' },
            imageUrl: {
              type: 'string',
              description: 'Optional verified photo URL (from search_web_images) or assetRef (generated:...) rendered directly inside this Bento tile or card with automatic dark scrim contrast!',
            },
            imageSourceId: { type: 'string' },
            imageAlt: { type: 'string' },
            imageLayout: {
              type: 'string',
              enum: ['top', 'background'],
              description: 'Photo placement inside card: "background" (full-bleed scrimmed photo card, default for 4-panel Bento Grid) or "top" (photo banner above text).',
            },
          },
          required: ['title'],
        },
      },
      transitionBadge: {
        type: 'string',
        description: 'Optional central glowing transition badge/arrow orb between 2 columns in "comparison_cards" (e.g. "→" or "AI").',
      },
      workflowNodes: {
        type: 'array',
        description: 'Optional 2–5 connected workflow diagram nodes rendered as a horizontal flow strip below "comparison_cards" (e.g. Data → AI Engine → Insight).',
        items: {
          type: 'object',
          properties: {
            label: { type: 'string' },
            sublabel: { type: 'string' },
            highlight: { type: 'boolean' },
          },
          required: ['label'],
        },
      },
      morphGroup: {
        type: 'string',
        description: 'Optional shared Morph ID prefix (e.g. "ai-deck") to auto-pair titles, eyebrows, images, and cards across consecutive compose_slide calls for smooth Morph transitions.',
      },
      milestones: {
        type: 'array',
        description: '3-5 chronological milestones for "timeline_roadmap".',
        items: {
          type: 'object',
          properties: {
            date: { type: 'string', description: 'Year or phase label, e.g. "2027–28" or "Q1 2026".' },
            title: { type: 'string' },
            detail: { type: 'string' },
            badge: { type: 'string' },
          },
          required: ['date', 'title'],
        },
      },
      table: {
        type: 'object',
        description: 'Theme-integrated data table for "data_table_spotlight" or "kpi_dashboard".',
        properties: {
          rows: { type: 'array', items: { type: 'array', items: { type: 'string' } } },
          headerRow: { type: 'boolean' },
          accentColor: { type: 'string' },
        },
        required: ['rows'],
      },
      chart: {
        type: 'object',
        description: 'Theme-integrated SVG chart for "kpi_dashboard" or "data_table_spotlight".',
        properties: {
          chartType: { type: 'string', enum: ['bar', 'line', 'pie', 'area'] },
          title: { type: 'string' },
          categories: { type: 'array', items: { type: 'string' } },
          series: {
            type: 'array',
            items: {
              type: 'object',
              properties: {
                name: { type: 'string' },
                values: { type: 'array', items: { type: 'number' } },
                color: { type: 'string' },
              },
              required: ['name', 'values'],
            },
          },
        },
        required: ['chartType', 'categories', 'series'],
      },
      imageUrl: {
        type: 'string',
        description: 'Optional verified image URL (from search_web_images) or assetRef (generated:...) for hero_cinematic, hero_split, bento_grid, image_feature, quote_impact, or closing_cta.',
      },
      imageSourceId: { type: 'string', description: 'Optional attached workspace image sourceId or filename.' },
      imageAlt: { type: 'string' },
      imagePosition: { type: 'string', enum: ['left', 'right'], description: 'Image side for hero_split or image_feature.' },
      clipShape: {
        type: 'string',
        enum: ['none', 'rounded', 'circle', 'pill', 'arch', 'hexagon', 'diamond', 'slant_right', 'slant_left'],
        description: 'Optional artistic shape mask for hero_split / image_feature photography (e.g. "arch", "circle", "hexagon", "slant_right").',
      },
      quote: { type: 'string', description: 'Quote text for "quote_impact".' },
      quoteAuthor: { type: 'string', description: 'Attribution for "quote_impact".' },
      ctaText: { type: 'string', description: 'Action badge/pill for "hero_cinematic", "hero_split", or "closing_cta".' },
      metadata: { type: 'string', description: 'Presenter/date metadata line for cover slide.' },
      motionStyle: {
        type: 'string',
        enum: SLIDE_MOTION_STYLES.map((m) => m.id),
        description:
          'Optional high-impact motion style from the 15-style catalogue (e.g. "morph", "zoom", "circular_reveal", "door_curtain", "flip_3d", "kinetic_typography", "timeline_sweep", "progressive_infographic", "parallax", "pan_scroll", "photo_crop", "card_stack", "split_merge"). Automatically selects matching transition and entrance choreography.',
      },
      animationPreset: {
        type: 'string',
        enum: ['cinematic_reveal', 'stagger_cards', 'data_build', 'subtle_fade', 'none'],
        description: 'Choreographed entrance animation cadence across elements (default: "stagger_cards").',
      },
      transition: {
        type: 'string',
        enum: SLIDE_TRANSITION_CATALOG.map((t) => t.id),
        description: 'Slide transition effect (e.g. "fade", "morph", "push", "wipe").',
      },
      notes: { type: 'string', description: 'Presenter View speaker notes.' },
      footerText: {
        type: 'string',
        description: 'Optional slide footer. Leave omitted/empty by default — ONLY set this if the user explicitly asks for a footer, copyright, or confidentiality notice.',
      },
      sectionName: { type: 'string', description: 'Optional PowerPoint Section name.' },
    },
    required: ['archetype', 'title'],
  },
  execute: async (args, context) => {
    const nextArgs: Record<string, unknown> = { ...args };
    const rawImage = typeof args.imageUrl === 'string' && args.imageUrl.trim() ? args.imageUrl.trim() : '';
    const rawSourceId = typeof args.imageSourceId === 'string' && args.imageSourceId.trim() ? args.imageSourceId.trim() : '';

    if (rawImage || rawSourceId) {
      const resolved = await resolveImageForSlide(rawImage, rawSourceId, context);
      if (resolved.ok) {
        nextArgs.imageUrl = resolved.dataUrl;
        // Calibrate adaptive gradient scrim opacity from actual pixel luminance for hero/quote/closing slides
        const lum = await estimateImageLuminance(resolved.dataUrl);
        if (lum) {
          nextArgs.imageLuminance = lum;
        }
      } else {
        // Gracefully proceed without broken external image rather than aborting slide creation
        delete nextArgs.imageUrl;
        delete nextArgs.imageSourceId;
      }
    }

    // Resolve per-item imageUrl / imageSourceId in parallel for Photo Bento Grids & Cards
    if (Array.isArray(args.items) && args.items.length > 0) {
      const resolvedItems = await Promise.all(
        (args.items as Record<string, unknown>[]).map(async (rawItem) => {
          const itemCopy = { ...rawItem };
          const itemImg = typeof itemCopy.imageUrl === 'string' && itemCopy.imageUrl.trim() ? itemCopy.imageUrl.trim() : '';
          const itemSrc = typeof itemCopy.imageSourceId === 'string' && itemCopy.imageSourceId.trim() ? itemCopy.imageSourceId.trim() : '';
          if (itemImg || itemSrc) {
            const res = await resolveImageForSlide(itemImg, itemSrc, context);
            if (res.ok) {
              itemCopy.imageUrl = res.dataUrl;
            } else {
              delete itemCopy.imageUrl;
              delete itemCopy.imageSourceId;
            }
          }
          return itemCopy;
        })
      );
      nextArgs.items = resolvedItems;
    }

    return dispatchSlideAction('compose_slide', nextArgs, context);
  },
};

export const composeAnimatedSequenceTool: ToolCatalogEntry = {
  id: 'compose_animated_sequence',
  name: 'compose_animated_sequence',
  label: 'Compose Animated Morph Sequence',
  description:
    'Generate a coordinated 2–5 slide PowerPoint-grade Morph transformation sequence with deterministic cross-slide morphIds, synchronized geometry, rotation, parallax, photo crop/masking, and presenter notes. Supports: "rotating_wheel" (concentric counter-rotating rings + orbiting nodes), "image_slider" (rounded vertical masked panels + active spotlight strip), "parallax_pan" (foreground/midground/background depth pan), "zoom_photo_crop" (cinematic zoom & crop shift into photography), "card_stack" (fanned rotating card deck), and "split_merge" (splitting & recombining geometry).',
  category: 'presentation',
  workspace: ['slide'],
  risk: 'modifying',
  availability: 'implemented',
  parameters: {
    type: 'object',
    properties: {
      sequenceKind: {
        type: 'string',
        enum: [...ANIMATED_SEQUENCE_KINDS],
        description: 'Multi-slide Morph choreography template.',
      },
      theme: {
        type: 'string',
        enum: ['docium_emerald', 'midnight_slate', 'warm_editorial', 'royal_indigo', 'amber_horizon', 'clean_light'],
        description: 'Visual design theme applied across the sequence.',
      },
      applyThemeToDeck: {
        type: 'boolean',
        description: 'Set true when starting a new deck so all slides share the same theme.',
      },
      deckTitle: {
        type: 'string',
        description: 'Optional presentation deck title to rename the active deck.',
      },
      replaceFromSlideNumber: {
        type: 'number',
        description: 'Optional 1-based slide index to start replacing existing slides (e.g. 1 on a fresh starter deck). Omit to append.',
      },
      position: {
        type: 'number',
        description: 'Optional 1-based insertion index when appending.',
      },
      sectionName: { type: 'string', description: 'Optional PowerPoint Section name placed on the first slide of the sequence.' },
      bgImage: {
        type: 'string',
        description: 'Optional shared background image URL (from search_web_images) or assetRef (generated:...) used for parallax/wheel backdrop.',
      },
      steps: {
        type: 'array',
        description: '2 to 5 linked sequence scenes/steps. Each step becomes a slide that morphs seamlessly from the previous step.',
        items: {
          type: 'object',
          properties: {
            eyebrow: { type: 'string', description: 'Short uppercase kicker label.' },
            title: { type: 'string', description: 'Headline for this step.' },
            subtitle: { type: 'string', description: 'Supporting 1–2 line insight.' },
            body: { type: 'string', description: 'Optional detailed description.' },
            badge: { type: 'string', description: 'Short metric or phase pill.' },
            imageUrl: {
              type: 'string',
              description: 'Optional verified image URL (from search_web_images) or assetRef (generated:...) for this step (especially powerful for image_slider & zoom_photo_crop).',
            },
            imageSourceId: { type: 'string', description: 'Optional workspace attached image sourceId.' },
            clipShape: {
              type: 'string',
              enum: ['none', 'rounded', 'circle', 'pill', 'arch', 'hexagon', 'diamond', 'slant_right', 'slant_left'],
            },
            accentColor: { type: 'string' },
            notes: { type: 'string', description: 'Speaker notes for Presenter View.' },
          },
          required: ['title'],
        },
      },
    },
    required: ['sequenceKind', 'steps'],
  },
  execute: async (args, context) => {
    const nextArgs: Record<string, unknown> = { ...args };

    if (typeof args.bgImage === 'string' && args.bgImage.trim()) {
      const resolvedBg = await resolveImageForSlide(args.bgImage.trim(), undefined, context);
      if (resolvedBg.ok) {
        nextArgs.bgImage = resolvedBg.dataUrl;
      } else {
        delete nextArgs.bgImage;
      }
    }

    if (Array.isArray(args.steps)) {
      const resolvedSteps: Record<string, unknown>[] = [];
      for (const rawStep of args.steps as Record<string, unknown>[]) {
        const stepCopy = { ...rawStep };
        const rawImg = typeof stepCopy.imageUrl === 'string' && stepCopy.imageUrl.trim() ? stepCopy.imageUrl.trim() : '';
        const rawSrc = typeof stepCopy.imageSourceId === 'string' && stepCopy.imageSourceId.trim() ? stepCopy.imageSourceId.trim() : '';
        if (rawImg || rawSrc) {
          const resolved = await resolveImageForSlide(rawImg, rawSrc, context);
          if (resolved.ok) {
            stepCopy.imageUrl = resolved.dataUrl;
          } else {
            delete stepCopy.imageUrl;
          }
        }
        resolvedSteps.push(stepCopy);
      }
      nextArgs.steps = resolvedSteps;
    }

    return dispatchSlideAction('compose_animated_sequence', nextArgs, context);
  },
};

export const insertSlideMediaTool: ToolCatalogEntry = {
  id: 'insert_slide_media',
  name: 'insert_slide_media',
  label: 'Insert Slide Video / Audio',
  description:
    'Insert a PowerPoint-compatible video or audio media element onto a slide. Supports YouTube/Vimeo links, direct MP4/WebM/MP3/WAV/OGG URLs, or embedded data URIs. Exports natively to .pptx (embedded binary media or clickable media card) and renders a styled visual media card in PDF & Print exports.',
  category: 'presentation',
  workspace: ['slide'],
  risk: 'modifying',
  availability: 'implemented',
  parameters: {
    type: 'object',
    properties: {
      slideNumber: { type: 'number', description: '1-based target slide number.' },
      mediaType: { type: 'string', enum: ['video', 'audio'], description: 'Type of media to insert.' },
      url: { type: 'string', description: 'YouTube/Vimeo URL, direct MP4/WebM/MP3/WAV URL, or data URI.' },
      title: { type: 'string', description: 'Display title shown on the player and in PDF/Print export.' },
      posterUrl: { type: 'string', description: 'Optional video poster/thumbnail image URL or assetRef (generated:...).' },
      x: { type: 'number', description: 'Left position in % (0–100).' },
      y: { type: 'number', description: 'Top position in % (0–100).' },
      width: { type: 'number', description: 'Width in % (default 60 for video, 36 for audio).' },
      height: { type: 'number', description: 'Height in % (default 58 for video, 16 for audio).' },
      autoplay: { type: 'boolean', description: 'Automatically start playback when entering slide in Presenter/Slideshow mode.' },
      loop: { type: 'boolean', description: 'Loop media continuously.' },
      muted: { type: 'boolean', description: 'Start muted.' },
      hideDuringShow: { type: 'boolean', description: 'Audio only: hide audio widget during Slideshow.' },
      playAcrossSlides: { type: 'boolean', description: 'Audio only: continue playing background track across slides during Slideshow.' },
      borderRadius: { type: 'number' },
      morphId: { type: 'string', description: 'Optional Morph pairing ID.' },
    },
    required: ['mediaType', 'url'],
  },
  execute: async (args, context) => {
    const nextArgs: Record<string, unknown> = { ...args };
    const rawPoster = typeof args.posterUrl === 'string' && args.posterUrl.trim() ? args.posterUrl.trim() : '';
    if (rawPoster) {
      const resolved = await resolveImageForSlide(rawPoster, undefined, context);
      if (resolved.ok) {
        nextArgs.posterUrl = resolved.dataUrl;
      } else {
        delete nextArgs.posterUrl;
      }
    }
    return dispatchSlideAction('insert_slide_media', nextArgs, context);
  },
};

export const renamePresentationTool: ToolCatalogEntry = {
  id: 'rename_presentation',
  name: 'rename_presentation',
  label: 'Rename Presentation Deck',
  description: 'Rename the active presentation deck title (e.g., changing "Untitled Presentation" to the deck title).',
  category: 'presentation',
  workspace: ['slide'],
  risk: 'modifying',
  availability: 'implemented',
  parameters: {
    type: 'object',
    properties: {
      title: { type: 'string', description: 'New title for the active presentation deck.' },
    },
    required: ['title'],
  },
  execute: async (args, context) => dispatchSlideAction('rename_presentation', args, context),
};

export const composeMotionDeckTool: ToolCatalogEntry = {
  id: 'compose_motion_deck',
  name: 'compose_motion_deck',
  label: 'Compose Motion-Designed Deck',
  description:
    'PRIMARY TOOL FOR CINEMATIC / MOTION-DESIGNER PRESENTATIONS. Compiles a complete mixed-archetype animated deck (2–12 slides) as a connected cross-slide scene graph with automatic Morph continuity, off-canvas entry/exit staging, concentric counter-rotating wheel rings, tall rounded vertical image-slider panels + circular destination thumbnails, custom shape-masked magazine photography, layer reveals, parallax depth stages, crop zooms, and native PowerPoint <p16:morph> + <p:timing> animation export. Use this whenever the user asks for cinematic Morph transitions, rotating circular compositions, creative vertical image sliders, layered photography, or motion-designer presentations!',
  category: 'presentation',
  workspace: ['slide'],
  risk: 'modifying',
  availability: 'implemented',
  parameters: {
    type: 'object',
    properties: {
      deckTitle: { type: 'string', description: 'Title of the presentation deck (renames the deck automatically).' },
      theme: {
        type: 'string',
        enum: ['midnight_slate', 'amber_horizon', 'royal_indigo', 'docium_emerald', 'warm_editorial', 'clean_light', 'monochrome_noir'],
        description: 'Cohesive deck visual theme (default: "midnight_slate" for cinematic dark decks).',
      },
      replaceDeck: {
        type: 'boolean',
        description: 'Set true when creating a fresh presentation from scratch so the default starter slide is cleanly replaced.',
      },
      replaceFromSlideNumber: { type: 'number', description: 'Optional 1-based slide index to start replacing existing slides.' },
      position: { type: 'number', description: 'Optional 1-based insertion index when appending.' },
      enableMorphContinuity: {
        type: 'boolean',
        description: 'Auto-inject off-canvas entry/exit Morph staging & shared morphIds across consecutive slides (default: true).',
      },
      slides: {
        type: 'array',
        description: 'Ordered array of mixed motion-designed scenes forming the deck.',
        items: {
          type: 'object',
          properties: {
            sceneType: {
              type: 'string',
              enum: [...MOTION_SCENE_ARCHETYPES],
              description:
                'Designer scene archetype (13 total): "cinematic_opener", "vertical_image_slider", "rotating_wheel_scene", "shape_mask_editorial", "layer_reveal_scene", "parallax_showcase", "photo_crop_zoom", "split_merge_diagram", "cinematic_closing", PLUS 4 directional Push-Pan continuous-canvas styles: "horizontal_timeline_pan" (horizontal track + numbered circles panning left), "vertical_scroll_canvas" (single tall photo scrolling upward with peeking bottom headline), "split_object_pan" (high-contrast Pro\'s yellow -> Cons dark with shared image across the slide seam), "winding_roadmap_path" (dark charcoal + continuous white path line & glowing yellow dots turning Down -> Right -> Down).',
            },
            eyebrow: { type: 'string' },
            title: { type: 'string' },
            subtitle: { type: 'string' },
            body: { type: 'string' },
            ctaText: { type: 'string' },
            metadata: { type: 'string' },
            bgImage: { type: 'string', description: 'Verified full-bleed background photo URL (from search_web_images) or generated:... ref.' },
            bgImageSourceId: { type: 'string' },
            heroImage: { type: 'string', description: 'Verified focal/hub photo URL (e.g. rotating wheel hub photo or parallax photo).' },
            heroImageSourceId: { type: 'string' },
            clipShape: {
              type: 'string',
              enum: ['none', 'rounded', 'circle', 'pill', 'arch', 'hexagon', 'diamond', 'strip', 'slant_right', 'slant_left'],
            },
            imageZoom: { type: 'number' },
            imageOffsetX: { type: 'number' },
            imageOffsetY: { type: 'number' },
            wheelAngleOffset: { type: 'number', description: 'Optional rotation angle offset in degrees for consecutive rotating wheels.' },
            activePanelIndex: { type: 'number', description: '0-based active spotlight panel index for vertical_image_slider.' },
            expandStates: {
              type: 'boolean',
              description:
                'Set true on "vertical_image_slider", "rotating_wheel_scene", "horizontal_timeline_pan", "vertical_scroll_canvas", "split_object_pan", or "winding_roadmap_path" to automatically expand each state/panel into its own linked Morph or directional Push continuation slide (in both Docium Presenter & exported .pptx!). Leave false/omitted ONLY when the user strictly locks the exact total slide count.',
            },
            splitSide: { type: 'string', enum: ['left_pros', 'right_cons'], description: 'For split_object_pan when specifying slides manually.' },
            pathTurnMode: {
              type: 'string',
              enum: ['opener_down', 'top_to_right', 'left_to_down', 'top_to_finish'],
              description: 'For winding_roadmap_path when specifying turns manually.',
            },
            peekNextHeading: { type: 'string', description: 'For vertical_scroll_canvas: next section heading peeking at bottom edge.' },
            panels: {
              type: 'array',
              description: '2–5 structured visual panels/destinations/experiences (with per-panel imageUrl for vertical_image_slider, rotating_wheel_scene, shape_mask_editorial, layer_reveal_scene, or split_merge_diagram).',
              items: {
                type: 'object',
                properties: {
                  eyebrow: { type: 'string' },
                  label: { type: 'string' },
                  sublabel: { type: 'string' },
                  body: { type: 'string' },
                  badge: { type: 'string' },
                  imageUrl: { type: 'string' },
                  imageSourceId: { type: 'string' },
                  accentColor: { type: 'string' },
                  active: { type: 'boolean' },
                  jumpToSlideNumber: { type: 'number' },
                },
                required: ['label'],
              },
            },
            transition: {
              type: 'string',
              enum: SLIDE_TRANSITION_CATALOG.map((t) => t.id),
            },
            transitionDirection: {
              type: 'string',
              enum: ['left', 'right', 'top', 'bottom'],
              description:
                'Direction the CONTENT moves toward: "top" = bottom → top, "bottom" = top → bottom, "left" = right → left, "right" = left → right (e.g. upward motion = "top", NOT "bottom").',
            },
            durationMs: { type: 'number' },
            notes: { type: 'string' },
            sectionName: { type: 'string' },
          },
          required: ['sceneType', 'title'],
        },
      },
    },
    required: ['slides'],
  },
  execute: async (args, context) => {
    const nextArgs: Record<string, unknown> = { ...args };
    if (Array.isArray(args.slides)) {
      const resolvedSlides = await Promise.all(
        (args.slides as Record<string, unknown>[]).map(async (rawSlide) => {
          const sl = { ...rawSlide };
          const resolvePair = async (urlKey: string, srcKey: string) => {
            const u = typeof sl[urlKey] === 'string' ? (sl[urlKey] as string).trim() : '';
            const s = typeof sl[srcKey] === 'string' ? (sl[srcKey] as string).trim() : '';
            if (!u && !s) return;
            const res = await resolveImageForSlide(u, s, context);
            if (res.ok) {
              sl[urlKey] = res.dataUrl;
            } else {
              delete sl[urlKey];
              delete sl[srcKey];
            }
          };

          await Promise.all([resolvePair('bgImage', 'bgImageSourceId'), resolvePair('heroImage', 'heroImageSourceId')]);

          if (Array.isArray(sl.panels)) {
            sl.panels = await Promise.all(
              (sl.panels as Record<string, unknown>[]).map(async (rawPanel) => {
                const p = { ...rawPanel };
                const pu = typeof p.imageUrl === 'string' ? p.imageUrl.trim() : '';
                const ps = typeof p.imageSourceId === 'string' ? p.imageSourceId.trim() : '';
                if (pu || ps) {
                  const res = await resolveImageForSlide(pu, ps, context);
                  if (res.ok) {
                    p.imageUrl = res.dataUrl;
                  } else {
                    delete p.imageUrl;
                    delete p.imageSourceId;
                  }
                }
                return p;
              })
            );
          }
          return sl;
        })
      );
      nextArgs.slides = resolvedSlides;
    }

    return dispatchSlideAction('compose_motion_deck', nextArgs, context);
  },
};

export const PRESENTATION_WORKSPACE_TOOLS: ToolCatalogEntry[] = [
  getDeckOverviewTool,
  readSlideDetailsTool,
  inspectActiveSlideTool,
  renamePresentationTool,
  composeMotionDeckTool,
  composeSlideTool,
  composeAnimatedSequenceTool,
  addSlideTool,
  updateSlideTool,
  deleteSlideTool,
  duplicateSlideTool,
  reorderSlidesTool,
  setSlideLayoutTool,
  applyPresentationThemeTool,
  setSlideBackgroundTool,
  addSlideElementTool,
  updateSlideElementTool,
  deleteSlideElementTool,
  arrangeSlideElementsTool,
  decorateSlideTool,
  setSlideTransitionTool,
  analyzeSlideTransitionsTool,
  setElementAnimationTool,
  insertSlideTableTool,
  insertSlideChartTool,
  insertSlideImageTool,
  insertSlideMediaTool,
  configureSlideNumbersTool,
  manageSlideSectionsTool,
  setSlideSizeTool,
  findAndReplaceSlidesTool,
  manageSlideVersionsTool,
  exportPresentationTool,
];
