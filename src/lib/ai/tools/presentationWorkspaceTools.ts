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
import { SLIDE_ANIMATION_CATALOG, SLIDE_TRANSITION_CATALOG } from '@/lib/slides/slideCatalog';
import {
  fetchAndVerifyRemoteImageAsDataUrl,
  resolveGeneratedImageAsset,
} from './imageGenTools';
import { getOriginalFile } from '@/lib/storage/sourceStorage';
import { renderActiveSlideToJpeg } from '@/lib/slides/slideCanvasRenderer';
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
        /^(?:data:image\/|https?:\/\/)/i.test(img.url || '')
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

    // 6. Remote HTTP(S) image URL — verify binary image header and convert to data URI so it never renders broken/corrupted!
    if (/^https?:\/\//i.test(cand)) {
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

  if (action === 'add_slide') {
    if (!next.slideId) next.slideId = `slide-${shortTag}`;
    if (!next.elementIdPrefix) next.elementIdPrefix = `el-${shortTag}`;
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
    action === 'insert_slide_image'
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
    'Read all elements (IDs, coordinates x/y/width/height, zIndex, typography, colors, shapes, animations), background, section, transition, and speaker notes of a specific slide (1-based slideNumber).',
  category: 'presentation',
  workspace: ['slide'],
  risk: 'read_only',
  availability: 'implemented',
  parameters: {
    type: 'object',
    properties: {
      slideNumber: { type: 'number', description: '1-based slide number (default 1).' },
    },
  },
  execute: async (args, context) => {
    const num = Math.max(1, Number(args.slideNumber || 1));
    const id = context.activeDocument?.id || context.workspaceId;
    const shadow = getOrHydrateShadowDeck(id, context);
    const s = shadow?.slides[num - 1] || shadow?.slides[0];
    if (s) {
      const sanitized: SlidePage = {
        ...s,
        bgImage: s.bgImage?.startsWith('data:') ? `[embedded-bg-image:${s.bgImage.length}b]` : s.bgImage,
        elements: s.elements.map((el) => ({
          ...el,
          content: el.type === 'image' && el.content?.startsWith('data:')
            ? `[embedded-image:${el.imageAlt || el.id}:${el.content.length}b]`
            : el.content,
        })),
      };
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
  description: `Set MS PowerPoint slide transition effect (${SLIDE_TRANSITION_CATALOG.map((t) => t.id).join(', ')}), duration, direction, and auto-advance timing.`,
  category: 'presentation',
  workspace: ['slide'],
  risk: 'modifying',
  availability: 'implemented',
  parameters: {
    type: 'object',
    properties: {
      slideNumber: { type: 'number', description: '1-based slide number.' },
      transition: { type: 'string', description: 'Transition effect ID.' },
      durationMs: { type: 'number', description: 'Duration in ms (e.g. 500).' },
      direction: { type: 'string', enum: ['left', 'right', 'top', 'bottom'] },
      advanceOnClick: { type: 'boolean', description: 'Advance slide on mouse click (default true).' },
      advanceAfterMs: { type: 'number', description: 'Optional auto-advance delay in ms (0 or omit to disable).' },
      applyToAll: { type: 'boolean', description: 'Apply transition to every slide in deck.' },
    },
    required: ['transition'],
  },
  execute: (args, context) => dispatchSlideAction('set_slide_transition', args, context),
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
    return dispatchSlideAction('insert_slide_image', { ...args, src: resolved.dataUrl }, context);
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

export const PRESENTATION_WORKSPACE_TOOLS: ToolCatalogEntry[] = [
  getDeckOverviewTool,
  readSlideDetailsTool,
  inspectActiveSlideTool,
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
  setElementAnimationTool,
  insertSlideTableTool,
  insertSlideChartTool,
  insertSlideImageTool,
  configureSlideNumbersTool,
  manageSlideSectionsTool,
  setSlideSizeTool,
  findAndReplaceSlidesTool,
  manageSlideVersionsTool,
  exportPresentationTool,
];
