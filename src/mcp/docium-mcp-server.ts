#!/usr/bin/env node
import fs from 'node:fs';
import path from 'node:path';
import { Server } from '@modelcontextprotocol/sdk/server/index.js';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import {
  CallToolRequestSchema,
  ListToolsRequestSchema,
} from '@modelcontextprotocol/sdk/types.js';
import type {
  CellData,
  DocumentItem,
  PresentationItem,
  SheetData,
  SlidePage,
  SlideThemeId,
  SpreadsheetItem,
} from '@/lib/types';
import {
  deleteDiskItem,
  findDiskItemById,
  readDiskWorkspace,
  upsertDiskItem,
} from '@/lib/storage/workspaceDiskStore';
import { getSqliteDbPath, getStorageRootDir } from '@/lib/core/storagePaths';
import { evaluateWorkbook } from '@/lib/sheets/formulaEngine';
import { formatCoord, parseCoord } from '@/lib/sheets/cellUtils';
import { exportWorkbookToXlsx } from '@/lib/sheets/xlsxCodec';
import { exportPresentationToPptx } from '@/lib/slides/pptxCodec';
import {
  compileAnimatedSequence,
  compileSlideBlueprint,
  type AnimatedSequenceInput,
  type SlideBlueprintInput,
} from '@/lib/slides/slideComposer';
import { compileMotionDeck, type MotionDeckInput } from '@/lib/slides/motionDesignEngine';
import {
  ensureDociumServer,
  findBrowserExecutable,
  getProjectRoot,
  isDociumServerHealthy,
  markdownToSimpleHtml,
  parseCellCoordInput,
  renderDocxBase64ViaHeadlessBrowser,
  renderItemPdfViaHeadlessBrowser,
  resolveDefaultServerUrl,
} from './docium-mcp-helpers';

const server = new Server(
  {
    name: 'docium-mcp',
    version: '1.0.0',
  },
  {
    capabilities: {
      tools: {},
    },
  }
);

const DEFAULT_OWNER = {
  name: 'Docium Agent',
  email: 'agent@docium.local',
  avatar: '',
};

function okJson(data: unknown) {
  return {
    content: [
      {
        type: 'text' as const,
        text: JSON.stringify(data, null, 2),
      },
    ],
  };
}

function errText(message: string) {
  return {
    isError: true,
    content: [{ type: 'text' as const, text: message }],
  };
}

function evaluateSheetMap(doc: SpreadsheetItem): Map<string, string> {
  return evaluateWorkbook({ sheets: doc.sheets, activeSheetId: doc.activeSheetId });
}

function htmlToPlainMarkdown(html: string): string {
  return html
    .replace(/<h1[^>]*>(.*?)<\/h1>/gi, '# $1\n\n')
    .replace(/<h2[^>]*>(.*?)<\/h2>/gi, '## $1\n\n')
    .replace(/<h3[^>]*>(.*?)<\/h3>/gi, '### $1\n\n')
    .replace(/<strong[^>]*>(.*?)<\/strong>/gi, '**$1**')
    .replace(/<b[^>]*>(.*?)<\/b>/gi, '**$1**')
    .replace(/<em[^>]*>(.*?)<\/em>/gi, '*$1*')
    .replace(/<i[^>]*>(.*?)<\/i>/gi, '*$1*')
    .replace(/<li[^>]*>(.*?)<\/li>/gi, '- $1\n')
    .replace(/<p[^>]*>(.*?)<\/p>/gi, '$1\n\n')
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<[^>]+>/g, '')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&nbsp;/g, ' ')
    .trim();
}

server.setRequestHandler(ListToolsRequestSchema, async () => {
  return {
    tools: [
      {
        name: 'get_docium_status',
        description:
          'Check Docium local server status, disk workspace item counts, and headless browser availability for PDF/DOCX export.',
        inputSchema: {
          type: 'object',
          properties: {
            port: { type: 'number', description: 'Optional local Next.js port (default 3000).' },
          },
        },
      },
      {
        name: 'ensure_docium_server',
        description:
          'Start the local Docium Next.js server automatically in the background if not already running and return its URL.',
        inputSchema: {
          type: 'object',
          properties: {
            port: { type: 'number', description: 'Port to run Docium on (default 3000).' },
            mode: {
              type: 'string',
              enum: ['auto', 'prod', 'dev'],
              description: 'Server mode: auto prefers built production server when available.',
            },
          },
        },
      },
      {
        name: 'list_workspace_items',
        description:
          'List all documents, spreadsheets, presentations, and PDFs in Docium disk workspace.',
        inputSchema: {
          type: 'object',
          properties: {
            type: { type: 'string', enum: ['all', 'doc', 'sheet', 'slide', 'pdf'] },
            includeTrashed: { type: 'boolean' },
          },
        },
      },
      {
        name: 'get_workspace_item',
        description: 'Read full contents and metadata of any workspace item by its ID.',
        inputSchema: {
          type: 'object',
          properties: {
            id: { type: 'string', description: 'Workspace item ID (e.g. doc-..., sheet-..., slide-...).' },
          },
          required: ['id'],
        },
      },
      {
        name: 'delete_workspace_item',
        description: 'Move a workspace item to Trash or permanently delete it.',
        inputSchema: {
          type: 'object',
          properties: {
            id: { type: 'string' },
            permanent: { type: 'boolean', description: 'If true, permanently delete.' },
          },
          required: ['id'],
        },
      },
      {
        name: 'create_document',
        description:
          'Create a new Docium rich-text document with HTML or Markdown content and full page setup.',
        inputSchema: {
          type: 'object',
          properties: {
            title: { type: 'string' },
            html: { type: 'string', description: 'Rich HTML body content.' },
            markdown: { type: 'string', description: 'Optional Markdown content (auto-converted to HTML if html omitted).' },
            pageSize: { type: 'string', enum: ['A4', 'Letter', 'Legal', 'A3', 'A5', 'Tabloid'] },
            orientation: { type: 'string', enum: ['portrait', 'landscape'] },
            margins: { type: 'string', enum: ['normal', 'narrow', 'moderate', 'wide'] },
            columns: { type: 'number', enum: [1, 2, 3] },
            headerText: { type: 'string' },
            footerText: { type: 'string' },
            showPageNumbers: { type: 'boolean' },
            watermarkText: { type: 'string' },
            tags: { type: 'array', items: { type: 'string' } },
          },
          required: ['title'],
        },
      },
      {
        name: 'update_document',
        description:
          'Edit an existing document (title, replace/append/prepend HTML or Markdown, find/replace, page setup).',
        inputSchema: {
          type: 'object',
          properties: {
            id: { type: 'string' },
            title: { type: 'string' },
            mode: {
              type: 'string',
              enum: ['replace', 'append', 'prepend', 'find_replace'],
              description: 'Content edit mode.',
            },
            html: { type: 'string' },
            markdown: { type: 'string' },
            findText: { type: 'string' },
            replaceText: { type: 'string' },
            pageSize: { type: 'string', enum: ['A4', 'Letter', 'Legal', 'A3', 'A5', 'Tabloid'] },
            orientation: { type: 'string', enum: ['portrait', 'landscape'] },
            margins: { type: 'string', enum: ['normal', 'narrow', 'moderate', 'wide'] },
            columns: { type: 'number', enum: [1, 2, 3] },
            headerText: { type: 'string' },
            footerText: { type: 'string' },
            showPageNumbers: { type: 'boolean' },
          },
          required: ['id'],
        },
      },
      {
        name: 'create_spreadsheet',
        description:
          'Create a new multi-sheet spreadsheet workbook with cells, formulas, formatting, and column widths.',
        inputSchema: {
          type: 'object',
          properties: {
            title: { type: 'string' },
            sheets: {
              type: 'array',
              description: 'Optional list of tabs. If omitted, single Sheet 1 is created using rows/cells.',
              items: {
                type: 'object',
                properties: {
                  name: { type: 'string' },
                  rows: {
                    type: 'array',
                    description: '2D array of values or formulas (e.g. [["Metric","Q1"],["Revenue","=SUM(B2:B4)"]]).',
                    items: { type: 'array', items: { type: ['string', 'number'] } },
                  },
                  cells: { type: 'object', description: 'Optional sparse cell map keyed by "A1" or "0:0".' },
                },
              },
            },
            rows: {
              type: 'array',
              description: 'Shorthand 2D array for Sheet 1.',
              items: { type: 'array', items: { type: ['string', 'number'] } },
            },
            tags: { type: 'array', items: { type: 'string' } },
          },
          required: ['title'],
        },
      },
      {
        name: 'update_spreadsheet',
        description:
          'Edit cells, formulas, formatting, or add/rename sheet tabs in an existing spreadsheet.',
        inputSchema: {
          type: 'object',
          properties: {
            id: { type: 'string' },
            title: { type: 'string' },
            sheetName: { type: 'string', description: 'Target tab name (defaults to active tab). Creates tab if createTab is true.' },
            createTab: { type: 'boolean' },
            cellUpdates: {
              type: 'object',
              description: 'Map of "A1" or "0:0" -> string | number | CellData object ({ value, bold, bg, color, format, align }).',
            },
            rows: {
              type: 'array',
              description: 'Optional 2D array starting at startRow/startCol.',
              items: { type: 'array', items: { type: ['string', 'number'] } },
            },
            startRow: { type: 'number' },
            startCol: { type: 'number' },
          },
          required: ['id'],
        },
      },
      {
        name: 'create_presentation',
        description:
          'Create a new presentation deck using raw slides, semantic blueprints (compose_slide), animated sequences, or agency-grade Morph motion scenes (compose_motion_deck).',
        inputSchema: {
          type: 'object',
          properties: {
            title: { type: 'string' },
            theme: {
              type: 'string',
              enum: [
                'midnight_slate',
                'amber_horizon',
                'royal_indigo',
                'monochrome_noir',
                'docium_emerald',
                'warm_editorial',
                'clean_light',
              ],
            },
            aspectRatio: { type: 'string', enum: ['16:9', '4:3', '16:10'] },
            slides: { type: 'array', description: 'Raw SlidePage[] objects.' },
            blueprints: {
              type: 'array',
              description: 'Structured SlideBlueprintInput[] items compiled via Docium compileSlideBlueprint.',
            },
            motionDeck: {
              type: 'object',
              description: 'MotionDeckInput object compiled via Docium compileMotionDeck (9 Morph designer scenes).',
            },
            animatedSequence: {
              type: 'object',
              description: 'AnimatedSequenceInput compiled via compileAnimatedSequence.',
            },
            tags: { type: 'array', items: { type: 'string' } },
          },
          required: ['title'],
        },
      },
      {
        name: 'update_presentation',
        description:
          'Update a presentation title, theme, slides, or append compiled blueprints / motion scenes.',
        inputSchema: {
          type: 'object',
          properties: {
            id: { type: 'string' },
            title: { type: 'string' },
            theme: { type: 'string' },
            replaceSlides: { type: 'array', description: 'Replace full slides array.' },
            appendBlueprints: { type: 'array', description: 'Compile and append SlideBlueprintInput[] slides.' },
            updateSlideAt: {
              type: 'object',
              properties: {
                index: { type: 'number' },
                patch: { type: 'object' },
              },
            },
          },
          required: ['id'],
        },
      },
      {
        name: 'export_item',
        description:
          'Export any Docium document, spreadsheet, or presentation to PDF, DOCX, PPTX, XLSX, CSV, HTML, Markdown, or TXT on disk without opening the project UI.',
        inputSchema: {
          type: 'object',
          properties: {
            id: { type: 'string', description: 'Workspace item ID.' },
            format: {
              type: 'string',
              enum: ['pdf', 'docx', 'pptx', 'xlsx', 'csv', 'html', 'md', 'txt'],
              description: 'Target export format.',
            },
            outputPath: {
              type: 'string',
              description: 'Destination file path (relative to project root or absolute).',
            },
            sheetId: {
              type: 'string',
              description: 'Optional sheet tab ID/name when exporting a single sheet to CSV/PDF.',
            },
            port: { type: 'number', description: 'Optional Next.js port (default 3000).' },
          },
          required: ['id', 'format', 'outputPath'],
        },
      },
    ],
  };
});

server.setRequestHandler(CallToolRequestSchema, async (request) => {
  const { name, arguments: rawArgs } = request.params;
  const args = (rawArgs || {}) as Record<string, any>;

  try {
    switch (name) {
      case 'get_docium_status': {
        const port = typeof args.port === 'number' ? args.port : undefined;
        const url = resolveDefaultServerUrl(port);
        const running = await isDociumServerHealthy(url);
        const snap = readDiskWorkspace();
        return okJson({
          serverUrl: url,
          serverRunning: running,
          projectRoot: getProjectRoot(),
          storageRoot: getStorageRootDir(),
          databasePath: getSqliteDbPath(),
          browserExecutable: findBrowserExecutable(),
          revision: snap.revision,
          counts: {
            documents: snap.documents.filter((d) => !d.trashed).length,
            sheets: snap.sheets.filter((s) => !s.trashed).length,
            slides: snap.slides.filter((s) => !s.trashed).length,
            pdfs: snap.pdfs.filter((p) => !p.trashed).length,
          },
        });
      }

      case 'ensure_docium_server': {
        const res = await ensureDociumServer({
          port: typeof args.port === 'number' ? args.port : undefined,
          mode: args.mode as 'auto' | 'prod' | 'dev' | undefined,
        });
        return okJson(res);
      }

      case 'list_workspace_items': {
        const snap = readDiskWorkspace();
        const type = (args.type || 'all') as string;
        const includeTrashed = Boolean(args.includeTrashed);
        const filterItems = <T extends { trashed?: boolean; id: string; title: string; updatedAt: string; type: string }>(
          arr: T[]
        ) =>
          arr
            .filter((x) => includeTrashed || !x.trashed)
            .map((x) => ({
              id: x.id,
              title: x.title,
              type: x.type,
              updatedAt: x.updatedAt,
              trashed: Boolean(x.trashed),
            }));

        const items = [
          ...(type === 'all' || type === 'doc' ? filterItems(snap.documents) : []),
          ...(type === 'all' || type === 'sheet' ? filterItems(snap.sheets) : []),
          ...(type === 'all' || type === 'slide' ? filterItems(snap.slides) : []),
          ...(type === 'all' || type === 'pdf' ? filterItems(snap.pdfs) : []),
        ];
        return okJson({ count: items.length, items });
      }

      case 'get_workspace_item': {
        const item = findDiskItemById(String(args.id || ''));
        if (!item) return errText(`Workspace item "${args.id}" not found.`);
        return okJson({ item });
      }

      case 'delete_workspace_item': {
        const id = String(args.id || '');
        const existing = findDiskItemById(id);
        if (!existing) return errText(`Workspace item "${id}" not found.`);
        const snap = deleteDiskItem(id, Boolean(args.permanent));
        return okJson({ deleted: true, id, permanent: Boolean(args.permanent), updatedAt: snap.updatedAt });
      }

      case 'create_document': {
        const now = new Date().toISOString();
        const id = `doc-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
        const html = args.html
          ? String(args.html)
          : args.markdown
          ? markdownToSimpleHtml(String(args.markdown))
          : '<p></p>';
        const words = html.replace(/<[^>]+>/g, ' ').trim().split(/\s+/).filter(Boolean).length;
        const doc: DocumentItem = {
          id,
          type: 'doc',
          title: String(args.title || 'Untitled Document').trim(),
          content: html,
          wordCount: words,
          readingTime: Math.max(1, Math.ceil(words / 200)),
          pageSize: args.pageSize || 'A4',
          orientation: args.orientation || 'portrait',
          margins: args.margins || 'normal',
          columns: args.columns,
          headerText: args.headerText,
          footerText: args.footerText,
          showPageNumbers: args.showPageNumbers ?? true,
          watermarkText: args.watermarkText,
          createdAt: now,
          updatedAt: now,
          starred: false,
          trashed: false,
          owner: DEFAULT_OWNER,
          tags: Array.isArray(args.tags) ? args.tags : ['MCP'],
          size: `${Math.max(1, Math.ceil(html.length / 1024))} KB`,
        };
        upsertDiskItem(doc);
        return okJson({ id: doc.id, title: doc.title, type: doc.type, wordCount: doc.wordCount });
      }

      case 'update_document': {
        const existing = findDiskItemById(String(args.id || ''));
        if (!existing || existing.type !== 'doc') {
          return errText(`Document "${args.id}" not found.`);
        }
        const doc = { ...existing } as DocumentItem;
        const incomingHtml = args.html
          ? String(args.html)
          : args.markdown
          ? markdownToSimpleHtml(String(args.markdown))
          : undefined;
        const mode = args.mode || 'replace';

        if (incomingHtml !== undefined) {
          if (mode === 'append') doc.content = `${doc.content}\n${incomingHtml}`;
          else if (mode === 'prepend') doc.content = `${incomingHtml}\n${doc.content}`;
          else doc.content = incomingHtml;
        }
        if (mode === 'find_replace' && typeof args.findText === 'string') {
          doc.content = doc.content.split(args.findText).join(String(args.replaceText ?? ''));
        }
        if (typeof args.title === 'string') doc.title = args.title.trim();
        if (args.pageSize) doc.pageSize = args.pageSize;
        if (args.orientation) doc.orientation = args.orientation;
        if (args.margins) doc.margins = args.margins;
        if (args.columns) doc.columns = args.columns;
        if (args.headerText !== undefined) doc.headerText = args.headerText;
        if (args.footerText !== undefined) doc.footerText = args.footerText;
        if (typeof args.showPageNumbers === 'boolean') doc.showPageNumbers = args.showPageNumbers;

        const words = doc.content.replace(/<[^>]+>/g, ' ').trim().split(/\s+/).filter(Boolean).length;
        doc.wordCount = words;
        doc.readingTime = Math.max(1, Math.ceil(words / 200));
        doc.updatedAt = new Date().toISOString();
        upsertDiskItem(doc);
        return okJson({ id: doc.id, title: doc.title, wordCount: doc.wordCount, updatedAt: doc.updatedAt });
      }

      case 'create_spreadsheet': {
        const now = new Date().toISOString();
        const id = `sheet-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;

        const buildSheetTab = (
          name: string,
          idx: number,
          rows?: Array<Array<string | number>>,
          rawCells?: Record<string, string | number | CellData>
        ): SheetData => {
          const cells: Record<string, CellData> = {};
          if (Array.isArray(rows)) {
            rows.forEach((row, r) => {
              row.forEach((val, c) => {
                cells[formatCoord(c, r + 1)] = {
                  value: String(val ?? ''),
                  bold: r === 0 ? true : undefined,
                };
              });
            });
          }
          if (rawCells && typeof rawCells === 'object') {
            for (const [k, v] of Object.entries(rawCells)) {
              const coord = parseCellCoordInput(k);
              cells[coord] =
                typeof v === 'object' && v !== null
                  ? { ...v, value: String(v.value ?? '') }
                  : { value: String(v ?? '') };
            }
          }
          return {
            id: `s${idx + 1}`,
            name: name || `Sheet ${idx + 1}`,
            rowCount: 100,
            colCount: 26,
            gridlinesVisible: true,
            headingsVisible: true,
            cells,
          };
        };

        const sheetsInput = Array.isArray(args.sheets) && args.sheets.length > 0
          ? args.sheets
          : [{ name: 'Sheet 1', rows: args.rows || [] }];

        const builtSheets = sheetsInput.map((s: any, idx: number) =>
          buildSheetTab(s.name || `Sheet ${idx + 1}`, idx, s.rows, s.cells)
        );

        const item: SpreadsheetItem = {
          id,
          type: 'sheet',
          title: String(args.title || 'Untitled Spreadsheet').trim(),
          activeSheetId: builtSheets[0].id,
          sheets: builtSheets,
          createdAt: now,
          updatedAt: now,
          starred: false,
          trashed: false,
          owner: DEFAULT_OWNER,
          tags: Array.isArray(args.tags) ? args.tags : ['MCP'],
          size: '16 KB',
        };
        upsertDiskItem(item);
        return okJson({
          id: item.id,
          title: item.title,
          type: item.type,
          sheetNames: builtSheets.map((s: SheetData) => s.name),
        });
      }

      case 'update_spreadsheet': {
        const existing = findDiskItemById(String(args.id || ''));
        if (!existing || existing.type !== 'sheet') {
          return errText(`Spreadsheet "${args.id}" not found.`);
        }
        const doc = { ...existing, sheets: existing.sheets.map((s) => ({ ...s, cells: { ...s.cells } })) };
        if (typeof args.title === 'string') doc.title = args.title.trim();

        let targetTab = args.sheetName
          ? doc.sheets.find((s) => s.name === args.sheetName || s.id === args.sheetName)
          : doc.sheets.find((s) => s.id === doc.activeSheetId) || doc.sheets[0];

        if (!targetTab && args.sheetName && args.createTab) {
          targetTab = {
            id: `s${doc.sheets.length + 1}`,
            name: String(args.sheetName),
            rowCount: 100,
            colCount: 26,
            gridlinesVisible: true,
            headingsVisible: true,
            cells: {},
          };
          doc.sheets.push(targetTab);
        }
        if (!targetTab) return errText(`Target sheet tab not found.`);

        if (args.cellUpdates && typeof args.cellUpdates === 'object') {
          for (const [k, v] of Object.entries(args.cellUpdates as Record<string, any>)) {
            const coord = parseCellCoordInput(k);
            targetTab.cells[coord] =
              typeof v === 'object' && v !== null
                ? { ...(targetTab.cells[coord] || {}), ...v, value: String(v.value ?? targetTab.cells[coord]?.value ?? '') }
                : { ...(targetTab.cells[coord] || {}), value: String(v ?? '') };
          }
        }
        if (Array.isArray(args.rows)) {
          const r0 = typeof args.startRow === 'number' ? args.startRow : 0;
          const c0 = typeof args.startCol === 'number' ? args.startCol : 0;
          args.rows.forEach((row: any[], ri: number) => {
            row.forEach((val, ci) => {
              const coord = formatCoord(c0 + ci, r0 + ri + 1);
              targetTab!.cells[coord] = {
                ...(targetTab!.cells[coord] || {}),
                value: String(val ?? ''),
              };
            });
          });
        }

        doc.updatedAt = new Date().toISOString();
        upsertDiskItem(doc);
        const evalMap = evaluateSheetMap(doc);
        const prefix = `${targetTab.id}::`;
        const sampleEntries = Array.from(evalMap.entries())
          .filter(([k]) => k.startsWith(prefix))
          .slice(0, 20)
          .map(([k, v]) => [k.slice(prefix.length), v]);
        return okJson({
          id: doc.id,
          title: doc.title,
          tab: targetTab.name,
          cellCount: Object.keys(targetTab.cells).length,
          sampleEvaluated: Object.fromEntries(sampleEntries),
        });
      }

      case 'create_presentation': {
        const now = new Date().toISOString();
        const id = `slide-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
        const theme = (args.theme || 'midnight_slate') as SlideThemeId;
        let slides: SlidePage[] = [];

        if (args.motionDeck) {
          slides = compileMotionDeck({
            ...(args.motionDeck as MotionDeckInput),
            theme: (args.motionDeck.theme || theme) as SlideThemeId,
          });
        } else if (args.animatedSequence) {
          slides = compileAnimatedSequence({
            ...(args.animatedSequence as AnimatedSequenceInput),
            theme: (args.animatedSequence.theme || theme) as SlideThemeId,
          });
        } else if (Array.isArray(args.blueprints)) {
          slides = (args.blueprints as SlideBlueprintInput[]).map((bp, idx) =>
            compileSlideBlueprint({
              ...bp,
              theme: (bp.theme || theme) as SlideThemeId,
              slideId: bp.slideId || `sp-${Date.now()}-${idx + 1}`,
              elementIdPrefix: bp.elementIdPrefix || `el-${idx + 1}`,
            })
          );
        } else if (Array.isArray(args.slides)) {
          slides = args.slides as SlidePage[];
        } else {
          slides = [
            compileSlideBlueprint({
              archetype: 'hero_cinematic',
              theme,
              title: String(args.title || 'New Presentation'),
              subtitle: 'Created with Docium MCP',
              slideId: `sp-${Date.now()}-1`,
              elementIdPrefix: 'el-1',
            }),
          ];
        }

        const deck: PresentationItem = {
          id,
          type: 'slide',
          title: String(args.title || 'Untitled Presentation').trim(),
          theme,
          aspectRatio: args.aspectRatio || '16:9',
          slides,
          createdAt: now,
          updatedAt: now,
          starred: false,
          trashed: false,
          owner: DEFAULT_OWNER,
          tags: Array.isArray(args.tags) ? args.tags : ['MCP'],
          size: `${Math.max(12, slides.length * 8)} KB`,
        };
        upsertDiskItem(deck);
        return okJson({
          id: deck.id,
          title: deck.title,
          type: deck.type,
          theme: deck.theme,
          slideCount: deck.slides.length,
        });
      }

      case 'update_presentation': {
        const existing = findDiskItemById(String(args.id || ''));
        if (!existing || existing.type !== 'slide') {
          return errText(`Presentation "${args.id}" not found.`);
        }
        const deck: PresentationItem = {
          ...existing,
          slides: existing.slides.map((s) => ({ ...s, elements: [...s.elements] })),
        };
        if (typeof args.title === 'string') deck.title = args.title.trim();
        if (args.theme) deck.theme = args.theme as SlideThemeId;
        if (Array.isArray(args.replaceSlides)) {
          deck.slides = args.replaceSlides as SlidePage[];
        }
        if (Array.isArray(args.appendBlueprints)) {
          const added = (args.appendBlueprints as SlideBlueprintInput[]).map((bp, idx) =>
            compileSlideBlueprint({
              ...bp,
              theme: (bp.theme || deck.theme || 'midnight_slate') as SlideThemeId,
              slideId: bp.slideId || `sp-${Date.now()}-${deck.slides.length + idx + 1}`,
              elementIdPrefix: bp.elementIdPrefix || `el-${deck.slides.length + idx + 1}`,
            })
          );
          deck.slides.push(...added);
        }
        if (args.updateSlideAt && typeof args.updateSlideAt.index === 'number') {
          const i = args.updateSlideAt.index;
          if (deck.slides[i]) {
            deck.slides[i] = { ...deck.slides[i], ...(args.updateSlideAt.patch || {}) };
          }
        }
        deck.updatedAt = new Date().toISOString();
        upsertDiskItem(deck);
        return okJson({
          id: deck.id,
          title: deck.title,
          slideCount: deck.slides.length,
          updatedAt: deck.updatedAt,
        });
      }

      case 'export_item': {
        const id = String(args.id || '');
        const format = String(args.format || '').toLowerCase();
        const rawOut = String(args.outputPath || '');
        if (!id || !format || !rawOut) {
          return errText('export_item requires id, format, and outputPath.');
        }

        const item = findDiskItemById(id);
        if (!item) return errText(`Workspace item "${id}" not found.`);

        const outPath = path.isAbsolute(rawOut)
          ? rawOut
          : path.resolve(getProjectRoot(), rawOut);
        fs.mkdirSync(path.dirname(outPath), { recursive: true });

        if (format === 'pdf') {
          const res = await renderItemPdfViaHeadlessBrowser({
            itemId: id,
            outputPath: outPath,
            sheetId: typeof args.sheetId === 'string' ? args.sheetId : undefined,
            port: typeof args.port === 'number' ? args.port : undefined,
          });
          return okJson({ exported: true, format: 'pdf', outputPath: outPath, ...res });
        }

        if (item.type === 'doc') {
          const doc = item as DocumentItem;
          if (format === 'docx') {
            const res = await renderDocxBase64ViaHeadlessBrowser({
              itemId: id,
              outputPath: outPath,
              port: typeof args.port === 'number' ? args.port : undefined,
            });
            return okJson({ exported: true, format: 'docx', outputPath: outPath, ...res });
          }
          if (format === 'html') {
            const html = `<!DOCTYPE html><html><head><meta charset="utf-8"><title>${doc.title}</title></head><body>${doc.content}</body></html>`;
            fs.writeFileSync(outPath, html, 'utf8');
            return okJson({ exported: true, format: 'html', outputPath: outPath, bytesWritten: Buffer.byteLength(html) });
          }
          if (format === 'md') {
            const md = htmlToPlainMarkdown(doc.content);
            fs.writeFileSync(outPath, md, 'utf8');
            return okJson({ exported: true, format: 'md', outputPath: outPath, bytesWritten: Buffer.byteLength(md) });
          }
          if (format === 'txt') {
            const txt = doc.content.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
            fs.writeFileSync(outPath, txt, 'utf8');
            return okJson({ exported: true, format: 'txt', outputPath: outPath, bytesWritten: Buffer.byteLength(txt) });
          }
          return errText(`Unsupported export format "${format}" for document.`);
        }

        if (item.type === 'slide') {
          const deck = item as PresentationItem;
          if (format === 'pptx') {
            const blob = await exportPresentationToPptx(deck);
            const buf = Buffer.from(await blob.arrayBuffer());
            fs.writeFileSync(outPath, buf);
            return okJson({ exported: true, format: 'pptx', outputPath: outPath, bytesWritten: buf.byteLength });
          }
          if (format === 'html') {
            const html = `<!DOCTYPE html><html><head><meta charset="utf-8"><title>${deck.title}</title></head><body><h1>${deck.title}</h1><p>${deck.slides.length} slides</p></body></html>`;
            fs.writeFileSync(outPath, html, 'utf8');
            return okJson({ exported: true, format: 'html', outputPath: outPath, bytesWritten: Buffer.byteLength(html) });
          }
          return errText(`Unsupported export format "${format}" for presentation. Use pdf, pptx, or html.`);
        }

        if (item.type === 'sheet') {
          const sheetDoc = item as SpreadsheetItem;
          const evalMap = evaluateSheetMap(sheetDoc);
          if (format === 'xlsx') {
            const blob = await exportWorkbookToXlsx(sheetDoc, evalMap);
            const buf = Buffer.from(await blob.arrayBuffer());
            fs.writeFileSync(outPath, buf);
            return okJson({ exported: true, format: 'xlsx', outputPath: outPath, bytesWritten: buf.byteLength });
          }
          if (format === 'csv') {
            const tab =
              sheetDoc.sheets.find((s) => s.id === args.sheetId || s.name === args.sheetId) ||
              sheetDoc.sheets[0];
            let maxRow = 1;
            let maxCol = 0;
            for (const k of Object.keys(tab.cells)) {
              const p = parseCoord(k);
              if (p) {
                if (p.row > maxRow) maxRow = p.row;
                if (p.col > maxCol) maxCol = p.col;
              }
            }
            const lines: string[] = [];
            for (let r = 1; r <= maxRow; r++) {
              const row: string[] = [];
              for (let c = 0; c <= maxCol; c++) {
                const coord = formatCoord(c, r);
                const raw = evalMap.get(`${tab.id}::${coord}`) ?? tab.cells[coord]?.value ?? '';
                row.push(raw.includes(',') || raw.includes('"') ? `"${raw.replace(/"/g, '""')}"` : raw);
              }
              lines.push(row.join(','));
            }
            const csv = lines.join('\n');
            fs.writeFileSync(outPath, csv, 'utf8');
            return okJson({ exported: true, format: 'csv', outputPath: outPath, bytesWritten: Buffer.byteLength(csv) });
          }
          return errText(`Unsupported export format "${format}" for spreadsheet. Use pdf, xlsx, or csv.`);
        }

        return errText(`Cannot export item of type "${item.type}".`);
      }

      default:
        return errText(`Unknown MCP tool: ${name}`);
    }
  } catch (err) {
    return errText(err instanceof Error ? err.message : String(err));
  }
});

async function main() {
  const transport = new StdioServerTransport();
  await server.connect(transport);
  console.error('[docium-mcp] MCP server running on stdio');
}

main().catch((err) => {
  console.error('[docium-mcp] Fatal error:', err);
  process.exit(1);
});
