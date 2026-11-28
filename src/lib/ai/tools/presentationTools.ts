/**
 * Universal AI Agent — Presentation & Slide Workspace Tools
 * Supports reading real attached PPTX, PPTM, PPSX, ODP, and PPT files:
 * listing slides, reading slide ranges, searching slide text/notes, and flagging visual slides for image inspection.
 */

import { ToolDefinition, ToolExecutionContext } from './types';
import { SAMPLE_SLIDES } from '@/lib/sampleData';
import { getOriginalFile } from '@/lib/storage/sourceStorage';
import { assertWorkspaceBoundary } from '../security/workspaceBoundary';
import { parsePresentationBuffer } from '../ingestion/officeParser';

const PRESENTATION_EXT_RE = /\.(pptx?|pptm|ppsx|odp)$/i;

function resolvePresentationSource(targetRaw: string, context?: ToolExecutionContext) {
  const wsId = context?.workspaceId || '';
  const target = targetRaw.trim();
  if (target && context) {
    assertWorkspaceBoundary(target, context, 'read_presentation_slide');
  }

  let matchedSource = target
    ? (context?.attachedSources || []).find(
        (s) => s.id.toLowerCase() === target.toLowerCase() || s.title.toLowerCase().includes(target.toLowerCase())
      )
    : undefined;

  if (!matchedSource && !target) {
    matchedSource = (context?.attachedSources || []).find(
      (s) => s.type === 'pptx' || PRESENTATION_EXT_RE.test(s.title)
    );
  }

  const stored =
    (target && wsId ? getOriginalFile(wsId, target) : null) ||
    (matchedSource && wsId ? getOriginalFile(wsId, matchedSource.id) || getOriginalFile(wsId, matchedSource.title) : null);

  return { stored, matchedSource };
}

export const readPresentationSlideTool: ToolDefinition = {
  name: 'read_presentation_slide',
  label: 'Read Presentation Slide',
  description:
    'Read text, bullet hierarchy, tables, charts, speaker notes, and visual/image flags from attached PPTX, PPT, PPSX, or ODP presentations. Supports reading specific slide numbers, slide ranges, listing all slide titles, or searching across slides. For slides flagged needsVisualInspection, follow up with inspect_source_image(slide=N) to view the slide as an image.',
  activityLabel: 'Reading presentation',
  parameters: {
    type: 'object',
    properties: {
      sourceId: {
        type: 'string',
        description: 'Optional source ID or filename of the attached presentation. Auto-resolves if omitted.',
      },
      slideNumber: {
        type: 'number',
        description: '1-based slide number to read (omit or set listSlidesOnly=true to inspect deck outline).',
      },
      endSlideNumber: {
        type: 'number',
        description: 'Optional inclusive end slide number (max 6 consecutive slides per call).',
      },
      searchQuery: {
        type: 'string',
        description: 'Optional keyword to search across all slide titles, text, tables, and speaker notes.',
      },
      listSlidesOnly: {
        type: 'boolean',
        description: 'Set true to return a compact outline of all slides with visual/image indicators.',
      },
      includeNotes: {
        type: 'boolean',
        description: 'Include speaker notes in response (defaults to true).',
      },
    },
  },
  execute: async (args, context) => {
    const rawTarget = String(args.sourceId || args.presentationId || '').trim();
    const { stored, matchedSource } = resolvePresentationSource(rawTarget, context);

    if (stored && stored.buffer) {
      const pres = await parsePresentationBuffer(stored.buffer, stored.filename);
      const outline = pres.slides.map((s) => ({
        slideNumber: s.slideNumber,
        title: s.title,
        textChars: s.textLines.join(' ').length,
        tableCount: s.tables.length,
        mediaCount: s.media.length,
        chartCount: s.chartSummaries.length,
        hasNotes: Boolean(s.notes),
        needsVisualInspection: s.needsVisualInspection,
      }));

      if (args.listSlidesOnly) {
        return {
          success: true,
          data: {
            sourceId: stored.sourceId,
            filename: stored.filename,
            totalSlides: pres.slides.length,
            visualSlides: pres.visualSlides,
            slides: outline,
          },
          activitySummary: `Listed ${pres.slides.length} slide(s) in "${stored.filename}"`,
        };
      }

      if (typeof args.searchQuery === 'string' && args.searchQuery.trim()) {
        const q = args.searchQuery.trim().toLowerCase();
        const matches = pres.slides
          .filter(
            (s) =>
              s.textLines.some((l) => l.toLowerCase().includes(q)) ||
              s.notes.toLowerCase().includes(q) ||
              s.chartSummaries.some((c) => c.toLowerCase().includes(q))
          )
          .slice(0, 15)
          .map((s) => ({
            slideNumber: s.slideNumber,
            title: s.title,
            textPreview: s.textLines.join(' | ').slice(0, 400),
            notes: args.includeNotes === false ? undefined : s.notes || undefined,
            needsVisualInspection: s.needsVisualInspection,
          }));
        return {
          success: true,
          data: {
            sourceId: stored.sourceId,
            filename: stored.filename,
            query: args.searchQuery,
            matchCount: matches.length,
            matches,
          },
          activitySummary: `Found ${matches.length} matching slide(s) in "${stored.filename}"`,
        };
      }

      const startSlide =
        typeof args.slideNumber === 'number' && args.slideNumber >= 1 ? Math.floor(args.slideNumber) : 1;
      const endSlide =
        typeof args.endSlideNumber === 'number' && args.endSlideNumber >= startSlide
          ? Math.min(Math.floor(args.endSlideNumber), startSlide + 5, pres.slides.length)
          : Math.min(startSlide, pres.slides.length);

      if (startSlide > pres.slides.length) {
        return {
          success: false,
          error: `Slide ${startSlide} out of range. "${stored.filename}" has ${pres.slides.length} slide(s).`,
        };
      }

      const selected = pres.slides.slice(startSlide - 1, endSlide).map((s) => ({
        slideNumber: s.slideNumber,
        title: s.title,
        textLines: s.textLines,
        tables: s.tables.length > 0 ? s.tables : undefined,
        chartSummaries: s.chartSummaries.length > 0 ? s.chartSummaries : undefined,
        notes: args.includeNotes === false ? undefined : s.notes || undefined,
        mediaFiles: s.media.map((m) => m.filename),
        needsVisualInspection: s.needsVisualInspection,
        visualInspectionHint: s.needsVisualInspection
          ? `Call inspect_source_image(sourceId="${stored.sourceId}", slide=${s.slideNumber}) to inspect this slide as an image.`
          : undefined,
      }));

      return {
        success: true,
        data: {
          sourceId: stored.sourceId,
          filename: stored.filename,
          totalSlides: pres.slides.length,
          visualSlides: pres.visualSlides,
          slides: selected,
        },
        activitySummary:
          endSlide > startSlide
            ? `Read Slides ${startSlide}-${endSlide} of "${stored.filename}"`
            : `Read Slide ${startSlide} of "${stored.filename}"`,
      };
    }

    if (matchedSource?.extractedText) {
      const startSlide = typeof args.slideNumber === 'number' && args.slideNumber >= 1 ? Math.floor(args.slideNumber) : 1;
      const marker = `--- Slide ${startSlide}`;
      const text = matchedSource.extractedText;
      const idx = text.indexOf(marker);
      const excerpt = idx !== -1 ? text.slice(idx, idx + 4500) : text.slice(0, 4500);
      return {
        success: true,
        data: {
          sourceId: matchedSource.id,
          filename: matchedSource.title,
          slideNumber: startSlide,
          totalSlides: matchedSource.slideCount || 1,
          text: excerpt,
        },
        activitySummary: `Read Slide ${startSlide} from "${matchedSource.title}"`,
      };
    }

    if (rawTarget) {
      return { success: false, error: `Presentation "${rawTarget}" not found in attached sources.` };
    }

    const pres = SAMPLE_SLIDES[0];
    const num = typeof args.slideNumber === 'number' ? args.slideNumber : 1;
    const slideIdx = Math.max(0, Math.min(num - 1, pres.slides.length - 1));
    const slide = pres.slides[slideIdx];
    return {
      success: true,
      data: {
        presentationTitle: pres.title,
        slideNumber: slideIdx + 1,
        title: slide.title,
        notes: slide.notes,
        elements: slide.elements,
      },
      activitySummary: `Read Slide ${slideIdx + 1}: "${slide.title}"`,
    };
  },
};

export const listSlidesTool: ToolDefinition = {
  name: 'list_slides',
  label: 'List Slides',
  description: 'List all slides, titles, speaker-note flags, and visual/image indicators in a presentation.',
  activityLabel: 'Listing presentation slides',
  parameters: {
    type: 'object',
    properties: {
      presentationId: { type: 'string', description: 'Optional presentation source ID or filename.' },
    },
  },
  execute: async (args, context) =>
    readPresentationSlideTool.execute({ sourceId: args.presentationId, listSlidesOnly: true }, context!),
};

export const readSlideContentTool: ToolDefinition = {
  name: 'read_slide_content',
  label: 'Read Slide Content',
  description: 'Read text, tables, speaker notes, and embedded media info for a specific slide number.',
  activityLabel: 'Reading slide details',
  parameters: {
    type: 'object',
    properties: {
      sourceId: { type: 'string', description: 'Optional presentation source ID or filename.' },
      slideNumber: { type: 'number', description: 'The 1-based slide number to read.' },
    },
    required: ['slideNumber'],
  },
  execute: async (args, context) =>
    readPresentationSlideTool.execute({ sourceId: args.sourceId, slideNumber: args.slideNumber }, context!),
};

export const presentationTools: ToolDefinition[] = [
  readPresentationSlideTool,
  listSlidesTool,
  readSlideContentTool,
];

