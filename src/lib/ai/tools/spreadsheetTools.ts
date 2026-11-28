/**
 * Universal AI Agent — Spreadsheet Workspace Tools
 * Supports real attached XLSX, XLSM, XLS, ODS, CSV, and TSV files via sourceStorage
 * (sheet listing, specific sheet reading, A1 coordinate ranges, row pagination, and search).
 */

import { ToolDefinition, ToolExecutionContext } from './types';
import { SAMPLE_SHEETS } from '@/lib/sampleData';
import { getOriginalFile } from '@/lib/storage/sourceStorage';
import { assertWorkspaceBoundary } from '../security/workspaceBoundary';
import { parseSpreadsheetBuffer, querySpreadsheetBuffer } from '../ingestion/officeParser';

const SPREADSHEET_EXT_RE = /\.(xlsx?|xlsm|ods|csv|tsv)$/i;

function resolveSpreadsheetSource(targetRaw: string, context?: ToolExecutionContext) {
  const wsId = context?.workspaceId || '';
  const target = targetRaw.trim();
  if (target && context) {
    assertWorkspaceBoundary(target, context, 'read_sheet_cells');
  }

  let matchedSource = target
    ? (context?.attachedSources || []).find(
        (s) => s.id.toLowerCase() === target.toLowerCase() || s.title.toLowerCase().includes(target.toLowerCase())
      )
    : undefined;

  if (!matchedSource && !target) {
    matchedSource = (context?.attachedSources || []).find(
      (s) => s.type === 'xlsx' || SPREADSHEET_EXT_RE.test(s.title)
    );
  }

  const stored =
    (target && wsId ? getOriginalFile(wsId, target) : null) ||
    (matchedSource && wsId ? getOriginalFile(wsId, matchedSource.id) || getOriginalFile(wsId, matchedSource.title) : null);

  return { stored, matchedSource };
}

export const readSheetCellsTool: ToolDefinition = {
  name: 'read_sheet_cells',
  label: 'Read Spreadsheet Cells & Sheets',
  description:
    'Flexibly inspect attached Excel (XLSX/XLSM/XLS), ODS, CSV, or TSV files: list sheets with headers, read a specific sheet by name or index, read an A1 cell range (e.g. "A1:F25"), paginate rows, or search for matching rows across sheets.',
  activityLabel: 'Reading spreadsheet',
  parameters: {
    type: 'object',
    properties: {
      sourceId: {
        type: 'string',
        description: 'Optional source ID or filename of the attached spreadsheet. Auto-resolves if omitted.',
      },
      sheetName: {
        type: 'string',
        description: 'Specific worksheet/tab name to read (e.g. "Sales Q4").',
      },
      sheetIndex: {
        type: 'number',
        description: 'Optional 1-based sheet index if sheetName is unknown.',
      },
      range: {
        type: 'string',
        description: 'Optional A1 notation range (e.g. "A1:G20", "C5:E30").',
      },
      startRow: {
        type: 'number',
        description: 'Optional 1-based start row for pagination (defaults to 1).',
      },
      endRow: {
        type: 'number',
        description: 'Optional 1-based end row (max 100 rows per call).',
      },
      searchQuery: {
        type: 'string',
        description: 'Optional search string to filter matching rows across the selected sheet or all sheets.',
      },
      listSheetsOnly: {
        type: 'boolean',
        description: 'Set true to return only sheet names, row/col counts, and column headers.',
      },
    },
  },
  execute: async (args, context) => {
    const rawTarget = String(args.sourceId || args.spreadsheetId || '').trim();
    const { stored, matchedSource } = resolveSpreadsheetSource(rawTarget, context);

    if (stored && stored.buffer) {
      const res = await querySpreadsheetBuffer(stored.buffer, stored.filename, {
        sheetName: typeof args.sheetName === 'string' ? args.sheetName : undefined,
        sheetIndex: typeof args.sheetIndex === 'number' ? args.sheetIndex : undefined,
        range: typeof args.range === 'string' ? args.range : undefined,
        startRow: typeof args.startRow === 'number' ? args.startRow : undefined,
        endRow: typeof args.endRow === 'number' ? args.endRow : undefined,
        searchQuery: typeof args.searchQuery === 'string' ? args.searchQuery : undefined,
        listSheetsOnly: Boolean(args.listSheetsOnly),
      });

      if (!res.success) {
        return { success: false, error: res.error, data: { sheets: res.sheets } };
      }

      return {
        success: true,
        data: {
          sourceId: stored.sourceId,
          ...res,
        },
        activitySummary: args.listSheetsOnly
          ? `Listed ${res.sheets.length} sheet(s) in "${stored.filename}"`
          : args.searchQuery
          ? `Searched "${stored.filename}" for "${args.searchQuery}" (${res.matchingRows?.length || 0} matches)`
          : `Read "${res.selectedSheet || stored.filename}" (${res.range || ''})`,
      };
    }

    if (matchedSource?.extractedText) {
      const text = matchedSource.extractedText;
      const sheetName = typeof args.sheetName === 'string' ? args.sheetName.trim() : '';
      let snippet = text;
      if (sheetName) {
        const marker = `## Sheet: ${sheetName}`;
        const idx = text.toLowerCase().indexOf(marker.toLowerCase());
        if (idx !== -1) {
          const nextIdx = text.indexOf('\n## Sheet:', idx + marker.length);
          snippet = nextIdx !== -1 ? text.slice(idx, nextIdx) : text.slice(idx, idx + 6000);
        }
      }
      return {
        success: true,
        data: {
          sourceId: matchedSource.id,
          filename: matchedSource.title,
          sheets: matchedSource.sheetNames?.map((name, i) => ({ name, index: i + 1 })) || [],
          markdownPreview: snippet.slice(0, 6000),
        },
        activitySummary: `Read spreadsheet text from "${matchedSource.title}"`,
      };
    }

    if (rawTarget) {
      return { success: false, error: `Spreadsheet "${rawTarget}" not found in attached sources.` };
    }

    const sheetDoc = SAMPLE_SHEETS[0];
    return {
      success: true,
      data: {
        filename: sheetDoc.title,
        sheets: (sheetDoc.sheets || []).map((s, idx) => ({ name: s.name, index: idx + 1, totalRows: s.rowCount, totalCols: s.colCount })),
      },
      activitySummary: `Listed sample sheets from "${sheetDoc.title}"`,
    };
  },
};

export const listSheetsTool: ToolDefinition = {
  name: 'list_sheets',
  label: 'List Sheets',
  description: 'List all available worksheet tabs, dimensions, and column headers in an attached spreadsheet.',
  activityLabel: 'Listing spreadsheet tabs',
  parameters: {
    type: 'object',
    properties: {
      spreadsheetId: { type: 'string', description: 'Optional spreadsheet source ID or filename.' },
    },
  },
  execute: async (args, context) =>
    readSheetCellsTool.execute({ sourceId: args.spreadsheetId, listSheetsOnly: true }, context!),
};

export const readSheetRangeTool: ToolDefinition = {
  name: 'read_sheet_range',
  label: 'Read Sheet Range',
  description: 'Read a specific rectangular cell range from a spreadsheet tab (e.g. A1:D10).',
  activityLabel: 'Reading sheet cells',
  parameters: {
    type: 'object',
    properties: {
      sourceId: { type: 'string', description: 'Optional spreadsheet source ID or filename.' },
      sheetName: { type: 'string', description: 'Tab name (e.g. "Financial Overview").' },
      range: { type: 'string', description: 'Cell range coordinates in A1 notation (e.g. "A1:D6").' },
    },
    required: ['range'],
  },
  execute: async (args, context) =>
    readSheetCellsTool.execute({ sourceId: args.sourceId, sheetName: args.sheetName, range: args.range }, context!),
};

export const calculateStatisticsTool: ToolDefinition = {
  name: 'calculate_statistics',
  label: 'Calculate Statistics',
  description: 'Calculate mean, median, sum, minimum, maximum, and standard deviation for a dataset.',
  activityLabel: 'Calculating dataset statistics',
  parameters: {
    type: 'object',
    properties: {
      values: {
        type: 'array',
        items: { type: 'number' },
        description: 'List of numbers to evaluate.',
      },
      label: {
        type: 'string',
        description: 'Name of the metric or column (e.g. "Quarterly Revenue").',
      },
    },
    required: ['values'],
  },
  execute: async (args) => {
    const nums = (args.values as number[]).filter((n) => typeof n === 'number' && !isNaN(n));
    if (nums.length === 0) {
      return { success: false, error: 'Provide at least one valid numeric value.' };
    }

    const sum = nums.reduce((acc, v) => acc + v, 0);
    const mean = sum / nums.length;
    const sorted = [...nums].sort((a, b) => a - b);
    const min = sorted[0];
    const max = sorted[sorted.length - 1];

    const mid = Math.floor(sorted.length / 2);
    const median = sorted.length % 2 !== 0 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;

    const variance = nums.reduce((acc, v) => acc + Math.pow(v - mean, 2), 0) / nums.length;
    const stdDev = Math.sqrt(variance);

    const stats = {
      label: args.label || 'Dataset',
      count: nums.length,
      sum: Math.round(sum * 100) / 100,
      mean: Math.round(mean * 100) / 100,
      median: Math.round(median * 100) / 100,
      min: Math.round(min * 100) / 100,
      max: Math.round(max * 100) / 100,
      stdDev: Math.round(stdDev * 100) / 100,
    };

    return {
      success: true,
      data: stats,
      activitySummary: `Calculated statistics for ${stats.count} values (Mean: ${stats.mean}, Sum: ${stats.sum})`,
    };
  },
};

export const spreadsheetTools: ToolDefinition[] = [
  readSheetCellsTool,
  listSheetsTool,
  readSheetRangeTool,
  calculateStatisticsTool,
];
