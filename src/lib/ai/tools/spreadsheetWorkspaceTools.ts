/**
 * Universal AI Agent — Active Spreadsheet Workspace Editing & Analytics Tools
 * Exposes every MS Excel / Google Sheets ribbon & grid capability directly to the AI Agent.
 */

import { ToolExecutionContext, ToolResult } from './types';
import { ToolCatalogEntry } from './catalog';
import { useWorkspaceStore } from '@/lib/store';
import { sheetRegistry } from '@/lib/sheets/sheetRegistry';
import { evaluateWorkbook } from '@/lib/sheets/formulaEngine';
import { formatCoord, normalizeRange, parseRange } from '@/lib/sheets/cellUtils';
import { formatCellValue } from '@/lib/sheets/numberFormat';
import { resolveGeneratedImageAsset, fetchAndVerifyRemoteImageAsDataUrl } from './imageGenTools';

function generateActionId(prefix = 'sheet-act'): string {
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
}

async function dispatchSheetAction(
  action: string,
  payload: Record<string, unknown>,
  context: ToolExecutionContext
): Promise<ToolResult> {
  if (context.workspaceType && context.workspaceType !== 'sheet') {
    return {
      success: false,
      error: `Spreadsheet workspace tools require an active spreadsheet workspace (current: "${context.workspaceType}").`,
      activitySummary: 'Invalid workspace type',
    };
  }

  const sheetDocId = context.activeDocument?.id || context.workspaceId;
  const actionId = generateActionId();

  // If browser client hook is present via onEditorAction, also emit event so live UI updates + records undo
  if (context.onEditorAction) {
    await context.onEditorAction({
      actionId,
      action,
      payload: { ...payload, documentId: sheetDocId },
    });
  }

  // Also execute canonically when on server or store-accessible
  const res = sheetRegistry.executeSheetAction(action, payload, sheetDocId);
  if (!res.success && !context.onEditorAction) {
    return {
      success: false,
      error: res.error || 'Spreadsheet action failed.',
      activitySummary: res.error || 'Spreadsheet action failed',
    };
  }

  return {
    success: true,
    data: res.data || { applied: true, action, ...payload },
    activitySummary: res.summary || `Applied ${action}`,
    editorAction: context.onEditorAction
      ? { actionId, action, payload: { ...payload, documentId: sheetDocId } }
      : undefined,
  };
}

// 1. Workbook & Range Reading
export const getWorkbookOverviewTool: ToolCatalogEntry = {
  id: 'get_workbook_overview',
  name: 'get_workbook_overview',
  label: 'Get Workbook Overview',
  description: 'Inspect the active Excel/Sheets workbook: sheet tab names, row1 headers, populated cell counts, charts, frozen panes, named ranges, and filters.',
  category: 'spreadsheet',
  workspace: ['sheet'],
  risk: 'read_only',
  availability: 'implemented',
  keywords: ['workbook', 'sheets', 'overview', 'tabs', 'structure', 'headers'],
  parameters: { type: 'object', properties: {} },
  execute: async (_args, context) => {
    const id = context.activeDocument?.id || context.workspaceId;
    const storeOverview = sheetRegistry.summarizeActiveWorkbook(id);
    if (storeOverview) {
      return {
        success: true,
        data: storeOverview,
        activitySummary: `Inspected workbook "${storeOverview.title}" (${storeOverview.sheets.length} sheet(s))`,
      };
    }
    // Fallback to serialized activeDocument.content passed from browser client
    if (context.activeDocument?.content) {
      try {
        const parsed = JSON.parse(context.activeDocument.content);
        const { liveSheets: _omit, ...overviewOnly } = parsed;
        return {
          success: true,
          data: overviewOnly,
          activitySummary: `Inspected active workbook "${context.activeDocument.title}"`,
        };
      } catch {
        return { success: true, data: { summary: context.activeDocument.content }, activitySummary: 'Inspected active workbook' };
      }
    }
    return { success: false, error: 'No active spreadsheet found.' };
  },
};

export const readActiveSheetRangeTool: ToolCatalogEntry = {
  id: 'read_active_sheet_range',
  name: 'read_active_sheet_range',
  label: 'Read Active Sheet Range',
  description: 'Read raw values, Excel formulas, evaluated values, and formatting from a cell range (e.g. "A1:F20") in the active workbook.',
  category: 'spreadsheet',
  workspace: ['sheet'],
  risk: 'read_only',
  availability: 'implemented',
  keywords: ['read', 'cells', 'range', 'formulas', 'values', 'inspect'],
  parameters: {
    type: 'object',
    properties: {
      sheetName: { type: 'string', description: 'Optional worksheet tab name (defaults to active sheet).' },
      range: { type: 'string', description: 'Cell range in A1 notation (default "A1:M30").' },
    },
  },
  execute: async (args, context) => {
    const id = context.activeDocument?.id || context.workspaceId;
    if (context.activeDocument?.content) {
      try {
        const parsed = JSON.parse(context.activeDocument.content);
        const sheetsList: any[] = parsed.liveSheets || [];
        const targetName = typeof args.sheetName === 'string' ? args.sheetName.trim().toLowerCase() : '';
        const targetSheet =
          (targetName ? sheetsList.find((s) => s.name?.toLowerCase() === targetName || s.id === targetName) : undefined) ||
          sheetsList.find((s) => s.id === parsed.activeSheetId) ||
          sheetsList[0];

        if (targetSheet && targetSheet.cells) {
          const rangeStr = String(args.range || 'A1:M40');
          const rangeObj = parseRange(rangeStr) || { start: { col: 0, row: 1 }, end: { col: 12, row: 40 } };
          const norm = normalizeRange(rangeObj.start, rangeObj.end);
          const cells: Record<string, { raw: string; display: string; format?: string }> = {};
          for (let r = norm.start.row; r <= Math.min(norm.end.row, norm.start.row + 150); r++) {
            for (let c = norm.start.col; c <= Math.min(norm.end.col, norm.start.col + 40); c++) {
              const coord = formatCoord(c, r);
              const entry = targetSheet.cells[coord];
              if (entry) {
                cells[coord] = { raw: entry.v ?? '', display: entry.d ?? '', format: entry.f };
              }
            }
          }
          return {
            success: true,
            data: { sheetName: targetSheet.name, range: rangeStr, populatedCount: Object.keys(cells).length, cells },
            activitySummary: `Read ${Object.keys(cells).length} cell(s) from "${targetSheet.name}" (${rangeStr})`,
          };
        }
      } catch {
        // fall through to canonical store lookup
      }
    }

    const store = useWorkspaceStore.getState();
    const doc = store.sheets.find((s) => s.id === id);
    if (!doc) {
      return { success: false, error: 'Active spreadsheet not found.' };
    }
    const targetName = typeof args.sheetName === 'string' ? args.sheetName.trim().toLowerCase() : '';
    const sheet =
      (targetName ? doc.sheets.find((s) => s.name.toLowerCase() === targetName || s.id === targetName) : undefined) ||
      doc.sheets.find((s) => s.id === doc.activeSheetId) ||
      doc.sheets[0];
    if (!sheet) return { success: false, error: 'Worksheet not found.' };

    const rangeStr = String(args.range || 'A1:M40');
    const parsed = parseRange(rangeStr) || { start: { col: 0, row: 1 }, end: { col: 12, row: 40 } };
    const norm = normalizeRange(parsed.start, parsed.end);
    const evalMap = evaluateWorkbook({ sheets: doc.sheets, activeSheetId: sheet.id, namedRanges: doc.namedRanges });

    const cells: Record<string, { raw: string; display: string; format?: string; bold?: boolean }> = {};
    for (let r = norm.start.row; r <= Math.min(norm.end.row, norm.start.row + 150); r++) {
      for (let c = norm.start.col; c <= Math.min(norm.end.col, norm.start.col + 40); c++) {
        const coord = formatCoord(c, r);
        const cell = sheet.cells[coord];
        if (!cell) continue;
        const evalV = evalMap.get(`${sheet.id}::${coord}`) ?? cell.value ?? '';
        cells[coord] = {
          raw: cell.value || '',
          display: formatCellValue(evalV, cell),
          format: cell.format,
          bold: cell.bold,
        };
      }
    }

    return {
      success: true,
      data: { sheetName: sheet.name, range: rangeStr, populatedCount: Object.keys(cells).length, cells },
      activitySummary: `Read ${Object.keys(cells).length} cell(s) from "${sheet.name}" (${rangeStr})`,
    };
  },
};

// 2. Writing Cells, Formulas, Tables & AutoFill
export const setSheetCellsTool: ToolCatalogEntry = {
  id: 'set_sheet_cells',
  name: 'set_sheet_cells',
  label: 'Set Sheet Cells & Formulas',
  description:
    'Write values, Excel formulas (e.g. =SUM(B2:E2), =VLOOKUP(...), =IF(...), =PMT(...)), 2D tables, or cell styling to the active worksheet. Supports batch `cells` map, 2D `rows` matrix from `startCell`, or single `coord` + `value`/`formula`.',
  category: 'spreadsheet',
  workspace: ['sheet'],
  risk: 'modifying',
  availability: 'implemented',
  keywords: ['write', 'set', 'cells', 'formula', 'populate', 'table', 'data', 'excel'],
  parameters: {
    type: 'object',
    properties: {
      sheetName: { type: 'string', description: 'Optional worksheet tab name.' },
      startCell: { type: 'string', description: 'Top-left coordinate for 2D `rows` matrix (default "A1").' },
      rows: {
        type: 'array',
        items: { type: 'array', items: {} },
        description: '2D matrix of cell values or formula strings starting at `startCell`.',
      },
      boldFirstRow: { type: 'boolean', description: 'When using `rows`, style row 0 as bold header row.' },
      cells: {
        type: 'object',
        description: 'Map of cell coordinates to string/number values or { value, bold, italic, format, bg, color, align } objects.',
      },
      coord: { type: 'string', description: 'Single cell coordinate (e.g. "F5").' },
      value: { type: 'string', description: 'Raw value or =FORMULA string for single `coord`.' },
      format: { type: 'string', description: 'Number format: general, number, number2, currency, currency2, accounting, percent, percent2, short_date, long_date, time, text.' },
    },
  },
  execute: async (args, context) => dispatchSheetAction('set_sheet_cells', args, context),
};

export const clearSheetRangeTool: ToolCatalogEntry = {
  id: 'clear_sheet_range',
  name: 'clear_sheet_range',
  label: 'Clear Sheet Range',
  description: 'Clear contents, formats, comments, hyperlinks, or all data from a range.',
  category: 'spreadsheet',
  workspace: ['sheet'],
  risk: 'destructive',
  availability: 'implemented',
  keywords: ['clear', 'erase', 'delete', 'reset', 'range'],
  parameters: {
    type: 'object',
    properties: {
      range: { type: 'string', description: 'Range in A1 notation (e.g. "A1:F20").' },
      mode: { type: 'string', enum: ['all', 'contents', 'formats', 'comments', 'hyperlinks'] },
      sheetName: { type: 'string' },
    },
    required: ['range'],
  },
  execute: async (args, context) => dispatchSheetAction('clear_sheet_range', args, context),
};

export const formatSheetRangeTool: ToolCatalogEntry = {
  id: 'format_sheet_range',
  name: 'format_sheet_range',
  label: 'Format Sheet Range',
  description:
    'Apply Excel formatting to any range: bold, italic, underline, strikethrough, fontFamily, fontSize, color, bg, align, verticalAlign, wrapText, textRotation, number format, decimalPlaces, currencySymbol, borders, comments, or cell locks.',
  category: 'spreadsheet',
  workspace: ['sheet'],
  risk: 'modifying',
  availability: 'implemented',
  keywords: ['format', 'style', 'bold', 'color', 'fill', 'border', 'currency', 'percent', 'align', 'wrap'],
  parameters: {
    type: 'object',
    properties: {
      range: { type: 'string', description: 'Target cell range (e.g. "A1:F1" or "B2:E10").' },
      sheetName: { type: 'string' },
      bold: { type: 'boolean' },
      italic: { type: 'boolean' },
      underline: { type: 'boolean' },
      strikethrough: { type: 'boolean' },
      fontFamily: { type: 'string' },
      fontSize: { type: 'number' },
      color: { type: 'string', description: 'Text color hex e.g. "#171C19".' },
      bg: { type: 'string', description: 'Fill background color hex e.g. "#EBF3EF".' },
      align: { type: 'string', enum: ['left', 'center', 'right'] },
      verticalAlign: { type: 'string', enum: ['top', 'middle', 'bottom'] },
      wrapText: { type: 'boolean' },
      textRotation: { type: 'number', description: 'Degrees (-90 to 90).' },
      format: { type: 'string', enum: ['general', 'number', 'number2', 'currency', 'currency2', 'accounting', 'percent', 'percent2', 'short_date', 'long_date', 'time', 'datetime', 'fraction', 'scientific', 'text'] },
      decimalPlaces: { type: 'number' },
      currencySymbol: { type: 'string' },
      borderPreset: { type: 'string', enum: ['all', 'outside', 'thick_outside', 'bottom', 'top', 'double_bottom', 'none'] },
      borderColor: { type: 'string' },
      comment: { type: 'string' },
      hyperlink: { type: 'string' },
      locked: { type: 'boolean' },
    },
    required: ['range'],
  },
  execute: async (args, context) => dispatchSheetAction('format_sheet_range', args, context),
};

export const formatAsExcelTableTool: ToolCatalogEntry = {
  id: 'format_as_excel_table',
  name: 'format_as_excel_table',
  label: 'Format as Excel Table',
  description: 'Format a cell range as a styled Excel table with colored header row, alternating zebra rows, grid borders, and AutoFilter dropdowns.',
  category: 'spreadsheet',
  workspace: ['sheet'],
  risk: 'modifying',
  availability: 'implemented',
  keywords: ['table', 'format as table', 'banding', 'zebra', 'header', 'filter'],
  parameters: {
    type: 'object',
    properties: {
      range: { type: 'string', description: 'Table range e.g. "A1:F15".' },
      theme: { type: 'string', enum: ['emerald', 'navy', 'slate'] },
      enableFilter: { type: 'boolean' },
      sheetName: { type: 'string' },
    },
    required: ['range'],
  },
  execute: async (args, context) => dispatchSheetAction('format_as_excel_table', args, context),
};

export const autofillSheetRangeTool: ToolCatalogEntry = {
  id: 'autofill_sheet_range',
  name: 'autofill_sheet_range',
  label: 'AutoFill Series or Formulas',
  description: 'AutoFill a sequence, date/month/quarter pattern, or shift Excel formulas from sourceRange into targetRange.',
  category: 'spreadsheet',
  workspace: ['sheet'],
  risk: 'modifying',
  availability: 'implemented',
  keywords: ['autofill', 'fill down', 'fill right', 'series', 'pattern', 'formula copy'],
  parameters: {
    type: 'object',
    properties: {
      sourceRange: { type: 'string', description: 'Seed range e.g. "F2" or "A2:A3".' },
      targetRange: { type: 'string', description: 'Full target range e.g. "F2:F20" or "A2:A15".' },
      sheetName: { type: 'string' },
    },
    required: ['sourceRange', 'targetRange'],
  },
  execute: async (args, context) => dispatchSheetAction('autofill_sheet_range', args, context),
};

export const insertOrDeleteRowsColsTool: ToolCatalogEntry = {
  id: 'insert_or_delete_rows_cols',
  name: 'insert_or_delete_rows_cols',
  label: 'Insert or Delete Rows & Columns',
  description: 'Insert or delete rows or columns cleanly in the active worksheet.',
  category: 'spreadsheet',
  workspace: ['sheet'],
  risk: 'modifying',
  availability: 'implemented',
  keywords: ['insert row', 'delete row', 'insert column', 'delete column', 'structure'],
  parameters: {
    type: 'object',
    properties: {
      operation: { type: 'string', enum: ['insert_row', 'delete_row', 'insert_col', 'delete_col'] },
      index: { type: 'number', description: '1-based row number or column index.' },
      colLetter: { type: 'string', description: 'Column letter for column operations (e.g. "C").' },
      sheetName: { type: 'string' },
    },
    required: ['operation'],
  },
  execute: async (args, context) => dispatchSheetAction('insert_or_delete_rows_cols', args, context),
};

export const mergeOrUnmergeCellsTool: ToolCatalogEntry = {
  id: 'merge_or_unmerge_cells',
  name: 'merge_or_unmerge_cells',
  label: 'Merge or Unmerge Cells',
  description: 'Merge cells (Merge & Center, Merge Across, Merge All) or Unmerge cells in a range.',
  category: 'spreadsheet',
  workspace: ['sheet'],
  risk: 'modifying',
  availability: 'implemented',
  keywords: ['merge', 'unmerge', 'center', 'cells'],
  parameters: {
    type: 'object',
    properties: {
      range: { type: 'string', description: 'Range to merge/unmerge e.g. "A1:F1".' },
      mode: { type: 'string', enum: ['merge_center', 'merge_across', 'merge_all', 'unmerge'] },
      sheetName: { type: 'string' },
    },
    required: ['range'],
  },
  execute: async (args, context) => dispatchSheetAction('merge_or_unmerge_cells', args, context),
};

export const sortSheetRangeTool: ToolCatalogEntry = {
  id: 'sort_sheet_range',
  name: 'sort_sheet_range',
  label: 'Sort Sheet Range',
  description: 'Sort rows in a range ascending or descending by a column letter.',
  category: 'spreadsheet',
  workspace: ['sheet'],
  risk: 'modifying',
  availability: 'implemented',
  keywords: ['sort', 'order', 'ascending', 'descending', 'alphabetical'],
  parameters: {
    type: 'object',
    properties: {
      range: { type: 'string', description: 'Range to sort e.g. "A1:F20".' },
      sortColumn: { type: 'string', description: 'Column letter to sort by (e.g. "C").' },
      direction: { type: 'string', enum: ['asc', 'desc'] },
      hasHeader: { type: 'boolean', description: 'Default true.' },
      sheetName: { type: 'string' },
    },
    required: ['range'],
  },
  execute: async (args, context) => dispatchSheetAction('sort_sheet_range', args, context),
};

export const filterSheetColumnTool: ToolCatalogEntry = {
  id: 'filter_sheet_column',
  name: 'filter_sheet_column',
  label: 'Filter Sheet Column',
  description: 'Enable AutoFilter on a range, filter rows to specific allowed values, or clear filters.',
  category: 'spreadsheet',
  workspace: ['sheet'],
  risk: 'modifying',
  availability: 'implemented',
  keywords: ['filter', 'autofilter', 'criteria', 'hide rows'],
  parameters: {
    type: 'object',
    properties: {
      autoFilterRange: { type: 'string', description: 'Header/table range e.g. "A1:F20".' },
      colLetter: { type: 'string' },
      allowedValues: { type: 'array', items: { type: 'string' } },
      clearAll: { type: 'boolean' },
      disableFilter: { type: 'boolean' },
      sheetName: { type: 'string' },
    },
  },
  execute: async (args, context) => dispatchSheetAction('filter_sheet_column', args, context),
};

export const addConditionalFormattingTool: ToolCatalogEntry = {
  id: 'add_conditional_formatting',
  name: 'add_conditional_formatting',
  label: 'Add Conditional Formatting',
  description: 'Add Excel conditional formatting rules (cell_value comparison, data_bar, color_scale heatmap, icon_set arrows) or clear rules.',
  category: 'spreadsheet',
  workspace: ['sheet'],
  risk: 'modifying',
  availability: 'implemented',
  keywords: ['conditional formatting', 'data bar', 'color scale', 'heatmap', 'highlight', 'icon set'],
  parameters: {
    type: 'object',
    properties: {
      range: { type: 'string', description: 'Target range e.g. "B2:E10".' },
      ruleType: { type: 'string', enum: ['cell_value', 'data_bar', 'color_scale', 'icon_set'] },
      operator: { type: 'string', enum: ['gt', 'lt', 'gte', 'lte', 'eq', 'neq', 'between', 'contains'] },
      value: { type: 'string' },
      value2: { type: 'string' },
      bg: { type: 'string' },
      color: { type: 'string' },
      bold: { type: 'boolean' },
      dataBarColor: { type: 'string' },
      clearAll: { type: 'boolean' },
      sheetName: { type: 'string' },
    },
  },
  execute: async (args, context) => dispatchSheetAction('add_conditional_formatting', args, context),
};

export const insertSheetChartTool: ToolCatalogEntry = {
  id: 'insert_sheet_chart',
  name: 'insert_sheet_chart',
  label: 'Insert Interactive Spreadsheet Chart',
  description: 'Insert a live interactive ECharts chart (column, bar, line, area, pie, doughnut, scatter) linked to a cell range on the active sheet.',
  category: 'spreadsheet',
  workspace: ['sheet'],
  risk: 'modifying',
  availability: 'implemented',
  keywords: ['chart', 'graph', 'bar', 'column', 'line', 'pie', 'doughnut', 'scatter', 'visualize'],
  parameters: {
    type: 'object',
    properties: {
      chartType: { type: 'string', enum: ['column', 'bar', 'line', 'area', 'pie', 'doughnut', 'scatter'] },
      title: { type: 'string' },
      dataRange: { type: 'string', description: 'Source range e.g. "A1:E5".' },
      palette: { type: 'string', enum: ['forest', 'corporate', 'vibrant'] },
      showLegend: { type: 'boolean' },
      showDataLabels: { type: 'boolean' },
      sheetName: { type: 'string' },
    },
    required: ['chartType', 'dataRange'],
  },
  execute: async (args, context) => dispatchSheetAction('insert_sheet_chart', args, context),
};

export const insertCellImageTool: ToolCatalogEntry = {
  id: 'insert_cell_image',
  name: 'insert_cell_image',
  label: 'Insert Image in Cell',
  description: 'Insert an attached workspace image, generated AI artifact image, or image URL directly into a spreadsheet cell.',
  category: 'spreadsheet',
  workspace: ['sheet'],
  risk: 'modifying',
  availability: 'implemented',
  keywords: ['image', 'picture', 'photo', 'cell image', 'insert picture'],
  parameters: {
    type: 'object',
    properties: {
      coord: { type: 'string', description: 'Target cell coordinate e.g. "B2".' },
      src: { type: 'string', description: 'Image URL, data URI, or attached source ID.' },
      alt: { type: 'string' },
      fit: { type: 'string', enum: ['contain', 'cover'] },
      rowHeight: { type: 'number' },
      colWidth: { type: 'number' },
      sheetName: { type: 'string' },
    },
    required: ['coord'],
  },
  execute: async (args, context) => {
    let src = String(args.src || '').trim();
    const sourceId = String((args as any).sourceId || src || '').trim();
    const genResolved = resolveGeneratedImageAsset(src);
    if (genResolved !== src) {
      src = genResolved;
    }
    if (!src.startsWith('data:image/') && !src.startsWith('http') && !src.startsWith('/api/assets/')) {
      const matched = (context.attachedSources || []).find(
        (s) => s.id === sourceId || s.title.toLowerCase().includes(sourceId.toLowerCase())
      );
      if (matched?.sourceUrl) src = matched.sourceUrl;
    }
    if (!src || /^docium-embedded:\/\//i.test(src) || /^generated:/i.test(src)) {
      return {
        success: false,
        error: `Image reference "${String(args.src || '')}" could not be resolved. Pass a valid image URL, data URI, or use search_web_images / generate_image.`,
      };
    }
    if (/^https?:\/\//i.test(src) || /^\/api\/assets\//i.test(src)) {
      const fetched = await fetchAndVerifyRemoteImageAsDataUrl(src, context.abortSignal);
      if (!fetched.ok) {
        return {
          success: false,
          error: `Image URL "${src}" failed validation or is unreachable (${fetched.error}). Use another verified image or generate_image instead.`,
        };
      }
      src = fetched.dataUrl;
    }
    return dispatchSheetAction('insert_cell_image', { ...args, src }, context);
  },
};

export const insertSparklineTool: ToolCatalogEntry = {
  id: 'insert_sparkline',
  name: 'insert_sparkline',
  label: 'Insert Cell Sparkline',
  description: 'Insert an inline mini sparkline chart (line, bar, or winloss) into a cell referencing a numeric range.',
  category: 'spreadsheet',
  workspace: ['sheet'],
  risk: 'modifying',
  availability: 'implemented',
  keywords: ['sparkline', 'mini chart', 'trendline', 'inline chart'],
  parameters: {
    type: 'object',
    properties: {
      coord: { type: 'string', description: 'Destination cell e.g. "G2".' },
      dataRange: { type: 'string', description: 'Numeric data range e.g. "B2:E2".' },
      sparklineType: { type: 'string', enum: ['line', 'bar', 'winloss'] },
      color: { type: 'string' },
      sheetName: { type: 'string' },
    },
    required: ['coord', 'dataRange'],
  },
  execute: async (args, context) => dispatchSheetAction('insert_sparkline', args, context),
};

export const manageSheetTabsTool: ToolCatalogEntry = {
  id: 'manage_sheet_tabs',
  name: 'manage_sheet_tabs',
  label: 'Manage Worksheet Tabs',
  description: 'Add, rename, duplicate, delete, switch active sheet tab, set tab color, or protect/unprotect a worksheet.',
  category: 'spreadsheet',
  workspace: ['sheet'],
  risk: 'modifying',
  availability: 'implemented',
  keywords: ['sheet tab', 'add sheet', 'rename sheet', 'duplicate', 'delete sheet', 'protect', 'tab color'],
  parameters: {
    type: 'object',
    properties: {
      operation: { type: 'string', enum: ['add', 'rename', 'duplicate', 'delete', 'switch', 'tab_color', 'protect', 'unprotect'] },
      sheetName: { type: 'string', description: 'Existing sheet tab name to operate on.' },
      name: { type: 'string', description: 'New sheet name for add.' },
      newName: { type: 'string', description: 'New name for rename.' },
      color: { type: 'string', description: 'Hex color for tab_color.' },
    },
    required: ['operation'],
  },
  execute: async (args, context) => dispatchSheetAction('manage_sheet_tabs', args, context),
};

export const manageNamedRangesTool: ToolCatalogEntry = {
  id: 'manage_named_ranges',
  name: 'manage_named_ranges',
  label: 'Manage Named Ranges',
  description: 'Define or delete Excel Named Ranges usable directly inside formulas.',
  category: 'spreadsheet',
  workspace: ['sheet'],
  risk: 'modifying',
  availability: 'implemented',
  keywords: ['named range', 'define name', 'name manager'],
  parameters: {
    type: 'object',
    properties: {
      name: { type: 'string', description: 'Name identifier e.g. "TaxRate" or "Q1_Sales".' },
      range: { type: 'string', description: 'Cell or range reference e.g. "B2:E2".' },
      delete: { type: 'boolean' },
    },
    required: ['name'],
  },
  execute: async (args, context) => dispatchSheetAction('manage_named_ranges', args, context),
};

export const setSheetViewSettingsTool: ToolCatalogEntry = {
  id: 'set_sheet_view_settings',
  name: 'set_sheet_view_settings',
  label: 'Set Freeze Panes, Column Widths & Page Layout',
  description: 'Configure Freeze Panes, column widths, row heights, gridlines/headings visibility, page orientation, paper size, margins, and print area.',
  category: 'spreadsheet',
  workspace: ['sheet'],
  risk: 'modifying',
  availability: 'implemented',
  keywords: ['freeze panes', 'column width', 'row height', 'gridlines', 'orientation', 'print area', 'margins'],
  parameters: {
    type: 'object',
    properties: {
      sheetName: { type: 'string' },
      freezeRows: { type: 'number', description: 'Number of frozen top rows (0 to unfreeze rows).' },
      freezeCols: { type: 'number', description: 'Number of frozen left columns.' },
      colLetter: { type: 'string' },
      colWidth: { type: 'number', description: 'Column width in pixels.' },
      rowNum: { type: 'number' },
      rowHeight: { type: 'number', description: 'Row height in pixels.' },
      gridlinesVisible: { type: 'boolean' },
      headingsVisible: { type: 'boolean' },
      pageOrientation: { type: 'string', enum: ['portrait', 'landscape'] },
      pageSize: { type: 'string', enum: ['A4', 'Letter', 'Legal'] },
      pageMargins: { type: 'string', enum: ['normal', 'wide', 'narrow'] },
      printArea: { type: 'string' },
    },
  },
  execute: async (args, context) => dispatchSheetAction('set_sheet_view_settings', args, context),
};

export const setDataValidationTool: ToolCatalogEntry = {
  id: 'set_data_validation',
  name: 'set_data_validation',
  label: 'Set Data Validation',
  description: 'Apply in-cell dropdown list or number/text range validation to a cell range.',
  category: 'spreadsheet',
  workspace: ['sheet'],
  risk: 'modifying',
  availability: 'implemented',
  keywords: ['data validation', 'dropdown list', 'restrict input', 'range validation'],
  parameters: {
    type: 'object',
    properties: {
      range: { type: 'string' },
      validationType: { type: 'string', enum: ['list', 'number', 'text'] },
      values: { type: 'array', items: { type: 'string' }, description: 'Dropdown list options.' },
      min: { type: 'number' },
      max: { type: 'number' },
      clear: { type: 'boolean' },
      sheetName: { type: 'string' },
    },
    required: ['range'],
  },
  execute: async (args, context) => dispatchSheetAction('set_data_validation', args, context),
};

export const findAndReplaceInSheetTool: ToolCatalogEntry = {
  id: 'find_and_replace_in_sheet',
  name: 'find_and_replace_in_sheet',
  label: 'Find and Replace in Sheet',
  description: 'Find and replace text or formula references across all cells in a worksheet.',
  category: 'spreadsheet',
  workspace: ['sheet'],
  risk: 'modifying',
  availability: 'implemented',
  keywords: ['find', 'replace', 'search and replace'],
  parameters: {
    type: 'object',
    properties: {
      find: { type: 'string' },
      replace: { type: 'string' },
      matchCase: { type: 'boolean' },
      sheetName: { type: 'string' },
    },
    required: ['find', 'replace'],
  },
  execute: async (args, context) => dispatchSheetAction('find_and_replace_in_sheet', args, context),
};

export const removeDuplicatesTool: ToolCatalogEntry = {
  id: 'remove_duplicates',
  name: 'remove_duplicates',
  label: 'Remove Duplicate Rows',
  description: 'Remove duplicate rows in a selected range based on key columns.',
  category: 'spreadsheet',
  workspace: ['sheet'],
  risk: 'destructive',
  availability: 'implemented',
  keywords: ['remove duplicates', 'deduplicate', 'unique rows'],
  parameters: {
    type: 'object',
    properties: {
      range: { type: 'string' },
      columns: { type: 'array', items: { type: 'string' } },
      hasHeader: { type: 'boolean' },
      sheetName: { type: 'string' },
    },
    required: ['range'],
  },
  execute: async (args, context) => dispatchSheetAction('remove_duplicates', args, context),
};

export const exportWorkbookTool: ToolCatalogEntry = {
  id: 'export_workbook',
  name: 'export_workbook',
  label: 'Export Workbook (.xlsx, .csv, .tsv, .html)',
  description: 'Trigger a direct browser download of the active workbook as Excel (.xlsx), CSV (.csv), TSV (.tsv), or HTML (.html).',
  category: 'spreadsheet',
  workspace: ['sheet'],
  risk: 'read_only',
  availability: 'implemented',
  keywords: ['export', 'download', 'xlsx', 'excel', 'csv', 'tsv', 'html'],
  parameters: {
    type: 'object',
    properties: {
      format: { type: 'string', enum: ['xlsx', 'csv', 'tsv', 'html'] },
    },
    required: ['format'],
  },
  execute: async (args, context) => dispatchSheetAction('export_workbook', args, context),
};

export const SPREADSHEET_WORKSPACE_TOOLS: ToolCatalogEntry[] = [
  getWorkbookOverviewTool,
  readActiveSheetRangeTool,
  setSheetCellsTool,
  clearSheetRangeTool,
  formatSheetRangeTool,
  formatAsExcelTableTool,
  autofillSheetRangeTool,
  insertOrDeleteRowsColsTool,
  mergeOrUnmergeCellsTool,
  sortSheetRangeTool,
  filterSheetColumnTool,
  addConditionalFormattingTool,
  insertSheetChartTool,
  insertCellImageTool,
  insertSparklineTool,
  manageSheetTabsTool,
  manageNamedRangesTool,
  setSheetViewSettingsTool,
  setDataValidationTool,
  findAndReplaceInSheetTool,
  removeDuplicatesTool,
  exportWorkbookTool,
];
