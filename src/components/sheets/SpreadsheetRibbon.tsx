'use client';

import React, { useState, useRef } from 'react';
import { CellData, NumberFormat, SheetData } from '@/lib/types';
import { Dropdown, DropdownItem } from '@/components/ui/Dropdown';
import { Select, SelectOption } from '@/components/ui/Select';
import { ColorPickerPopover } from '@/components/editor/ribbon/ColorPickerPopover';
import {
  FONT_FAMILY_SELECT_OPTIONS,
  ensureGoogleFontLoaded,
  resolveFontFamilyValue,
} from '@/lib/editor/fontCatalog';
import { FORMULA_CATALOG } from '@/lib/sheets/formulaEngine';
import {
  Bold,
  Italic,
  Underline,
  Strikethrough,
  Baseline,
  PaintBucket,
  Paintbrush,
  Copy,
  Scissors,
  ClipboardPaste,
  AlignLeft,
  AlignCenter,
  AlignRight,
  AlignVerticalJustifyStart,
  AlignVerticalJustifyCenter,
  AlignVerticalJustifyEnd,
  WrapText,
  IndentIncrease,
  IndentDecrease,
  Combine,
  DollarSign,
  Percent,
  Plus,
  Minus,
  ChevronDown,
  ChevronUp,
  Grid,
  ArrowUpDown,
  ArrowDownAZ,
  ArrowUpZA,
  Filter,
  Search,
  Sparkles,
  BarChart3,
  LineChart,
  PieChart,
  Table,
  FunctionSquare,
  Sigma,
  Calculator,
  GitBranch,
  Snowflake,
  Eye,
  Lock,
  Unlock,
  MessageSquarePlus,
  Trash2,
  Eraser,
  Columns,
  Rows,
  CheckSquare,
  SlidersHorizontal,
  CopyMinus,
  SplitSquareHorizontal,
  Bookmark,
  FileSpreadsheet,
  Maximize2,
  RotateCcw,
  Link2,
  TrendingUp,
  Image as ImageIcon,
  Activity,
  Target,
  Zap,
  RotateCw,
  Omega,
  Printer,
  Navigation,
} from 'lucide-react';

export type SheetRibbonTab = 'home' | 'insert' | 'layout' | 'formulas' | 'data' | 'review' | 'view';

export type BorderPreset =
  | 'all'
  | 'outside'
  | 'thick_outside'
  | 'bottom'
  | 'top'
  | 'left'
  | 'right'
  | 'double_bottom'
  | 'none';

export type CellStylePreset =
  | 'normal'
  | 'good'
  | 'bad'
  | 'neutral'
  | 'heading1'
  | 'heading2'
  | 'total'
  | 'accent';

interface SpreadsheetRibbonProps {
  activeCellData?: CellData;
  sheet: SheetData;
  isFocusMode: boolean;
  formatPainterActive: boolean;
  showFormulaBar: boolean;
  showFormulas: boolean;
  traceMode: 'none' | 'precedents' | 'dependents';
  zoomLevel: number;
  // Clipboard & Format Painter
  onCut: () => void;
  onCopy: () => void;
  onPaste: (mode?: 'all' | 'values' | 'formats' | 'formulas' | 'transpose') => void;
  onToggleFormatPainter: () => void;
  // Cell Formatting
  onUpdateSelectionStyle: (patch: Partial<CellData>) => void;
  onAdjustFontSize: (delta: number) => void;
  onApplyBorder: (preset: BorderPreset, color?: string) => void;
  onApplyCellStylePreset: (preset: CellStylePreset) => void;
  onFormatAsTable: () => void;
  // Alignment & Merge
  onMergeCells: (mode: 'merge_center' | 'merge_across' | 'merge_all' | 'unmerge') => void;
  // Number
  onAdjustDecimals: (delta: number) => void;
  onOpenFormatCellsModal: (initialTab?: string) => void;
  // Cells & Structure
  onInsertRows: () => void;
  onInsertCols: () => void;
  onAddNewSheet: () => void;
  onDeleteRows: () => void;
  onDeleteCols: () => void;
  onAutoFitCol: () => void;
  onAutoFitRow: () => void;
  onPromptColWidth: () => void;
  onPromptRowHeight: () => void;
  onHideSelection: (axis: 'row' | 'col', hide: boolean) => void;
  // Editing & AutoSum & Fill & Clear
  onAutoSum: (fnName: 'SUM' | 'AVERAGE' | 'COUNT' | 'MAX' | 'MIN') => void;
  onFillDirection: (dir: 'down' | 'right' | 'up' | 'left') => void;
  onClearSelection: (mode: 'all' | 'formats' | 'contents' | 'comments' | 'hyperlinks') => void;
  // Sort & Filter & Data
  onQuickSort: (dir: 'asc' | 'desc') => void;
  onOpenCustomSort: () => void;
  onToggleAutoFilter: () => void;
  onClearFilters: () => void;
  onOpenRemoveDuplicates: () => void;
  onOpenTextToColumns: () => void;
  onFlashFill: () => void;
  onOpenDataValidation: () => void;
  onOpenGoalSeek: () => void;
  onOpenFindReplace: () => void;
  onOpenGoTo: () => void;
  // Styles & Conditional Formatting
  onQuickConditionalFormat: (kind: 'gt' | 'lt' | 'data_bar' | 'color_scale' | 'icon_set' | 'clear') => void;
  onOpenConditionalModal: () => void;
  // Insert
  onInsertChart: (type: 'column' | 'bar' | 'line' | 'area' | 'pie' | 'doughnut' | 'scatter') => void;
  onInsertImageFile: (file: File) => void;
  onOpenWorkspaceImagePicker: () => void;
  onOpenImageUrlDialog: () => void;
  onOpenSparklineModal: (type: 'line' | 'bar' | 'winloss') => void;
  onInsertSymbol: (sym: string) => void;
  onOpenInsertFunction: (defaultCategory?: string) => void;
  onInsertFormulaSnippet: (fnName: string) => void;
  onOpenNameManager: () => void;
  onDefineNameFromSelection: () => void;
  onInsertComment: () => void;
  onInsertHyperlink: () => void;
  onToggleCheckboxCell: () => void;
  // Formula Auditing & Calculation
  onToggleShowFormulas: () => void;
  onSetTraceMode: (mode: 'none' | 'precedents' | 'dependents') => void;
  onRecalculate: () => void;
  // Layout & View & Review
  onUpdateSheetSettings: (patch: Partial<SheetData>) => void;
  onSetPrintArea: (clear?: boolean) => void;
  onFreezePanes: (mode: 'selection' | 'top_row' | 'first_col' | 'unfreeze') => void;
  onToggleFormulaBar: () => void;
  onChangeZoom: (z: number) => void;
  onToggleFocusMode: () => void;
  onOpenStatsModal: () => void;
}

const TABS: { id: SheetRibbonTab; label: string }[] = [
  { id: 'home', label: 'Home' },
  { id: 'insert', label: 'Insert' },
  { id: 'layout', label: 'Page Layout' },
  { id: 'formulas', label: 'Formulas' },
  { id: 'data', label: 'Data' },
  { id: 'review', label: 'Review' },
  { id: 'view', label: 'View' },
];

const FONT_SIZES: SelectOption[] = [8, 9, 10, 11, 12, 14, 16, 18, 20, 22, 24, 28, 36, 48, 72].map((s) => ({
  label: String(s),
  value: String(s),
}));

const NUMBER_FORMAT_OPTIONS: SelectOption[] = [
  { value: 'general', label: 'General' },
  { value: 'number', label: 'Number (1,234)' },
  { value: 'number2', label: 'Number (1,234.00)' },
  { value: 'currency', label: 'Currency ($1,234)' },
  { value: 'currency2', label: 'Currency ($1,234.00)' },
  { value: 'accounting', label: 'Accounting ($ 1,234.00)' },
  { value: 'short_date', label: 'Short Date (11/28/2026)' },
  { value: 'long_date', label: 'Long Date' },
  { value: 'time', label: 'Time' },
  { value: 'datetime', label: 'Date & Time' },
  { value: 'percent', label: 'Percentage (12.3%)' },
  { value: 'percent2', label: 'Percentage (12.34%)' },
  { value: 'fraction', label: 'Fraction (1/2)' },
  { value: 'scientific', label: 'Scientific (1.23E+03)' },
  { value: 'text', label: 'Text (@)' },
];

const QUICK_SYMBOLS = ['$', '€', '£', '₹', '¥', '±', '×', '÷', '≠', '≤', '≥', '°', '✓', '★', '•', '→'];

export function SpreadsheetRibbon({
  activeCellData,
  sheet,
  isFocusMode,
  formatPainterActive,
  showFormulaBar,
  showFormulas,
  traceMode,
  zoomLevel,
  onCut,
  onCopy,
  onPaste,
  onToggleFormatPainter,
  onUpdateSelectionStyle,
  onAdjustFontSize,
  onApplyBorder,
  onApplyCellStylePreset,
  onFormatAsTable,
  onMergeCells,
  onAdjustDecimals,
  onOpenFormatCellsModal,
  onInsertRows,
  onInsertCols,
  onAddNewSheet,
  onDeleteRows,
  onDeleteCols,
  onAutoFitCol,
  onAutoFitRow,
  onPromptColWidth,
  onPromptRowHeight,
  onHideSelection,
  onAutoSum,
  onFillDirection,
  onClearSelection,
  onQuickSort,
  onOpenCustomSort,
  onToggleAutoFilter,
  onClearFilters,
  onOpenRemoveDuplicates,
  onOpenTextToColumns,
  onFlashFill,
  onOpenDataValidation,
  onOpenGoalSeek,
  onOpenFindReplace,
  onOpenGoTo,
  onQuickConditionalFormat,
  onOpenConditionalModal,
  onInsertChart,
  onInsertImageFile,
  onOpenWorkspaceImagePicker,
  onOpenImageUrlDialog,
  onOpenSparklineModal,
  onInsertSymbol,
  onOpenInsertFunction,
  onInsertFormulaSnippet,
  onOpenNameManager,
  onDefineNameFromSelection,
  onInsertComment,
  onInsertHyperlink,
  onToggleCheckboxCell,
  onToggleShowFormulas,
  onSetTraceMode,
  onRecalculate,
  onUpdateSheetSettings,
  onSetPrintArea,
  onFreezePanes,
  onToggleFormulaBar,
  onChangeZoom,
  onToggleFocusMode,
  onOpenStatsModal,
}: SpreadsheetRibbonProps) {
  const [activeTab, setActiveTab] = useState<SheetRibbonTab>('home');
  const [isCollapsed, setIsCollapsed] = useState(false);
  const [showTextColor, setShowTextColor] = useState(false);
  const [showFillColor, setShowFillColor] = useState(false);
  const [borderColor, setBorderColor] = useState('#171C19');
  const imageUploadRef = useRef<HTMLInputElement>(null);

  if (isFocusMode) return null;

  const curFont = resolveFontFamilyValue(activeCellData?.fontFamily);
  const curSize = String(activeCellData?.fontSize || 11);
  const curFormat = activeCellData?.format || 'general';

  const pasteItems: DropdownItem[] = [
    { id: 'paste-all', label: 'Paste All (Ctrl+V)', icon: ClipboardPaste, onClick: () => onPaste('all') },
    { id: 'paste-val', label: 'Paste Values Only', onClick: () => onPaste('values') },
    { id: 'paste-frm', label: 'Paste Formulas Only', onClick: () => onPaste('formulas') },
    { id: 'paste-fmt', label: 'Paste Formatting Only', onClick: () => onPaste('formats') },
    { id: 'paste-tr', label: 'Paste Transpose (Rows ↔ Cols)', separator: true, onClick: () => onPaste('transpose') },
  ];

  const borderItems: DropdownItem[] = [
    { id: 'b-all', label: 'All Borders', onClick: () => onApplyBorder('all', borderColor) },
    { id: 'b-out', label: 'Outside Borders', onClick: () => onApplyBorder('outside', borderColor) },
    { id: 'b-thick', label: 'Thick Box Border', onClick: () => onApplyBorder('thick_outside', borderColor) },
    { id: 'b-bot', label: 'Bottom Border', separator: true, onClick: () => onApplyBorder('bottom', borderColor) },
    { id: 'b-top', label: 'Top Border', onClick: () => onApplyBorder('top', borderColor) },
    { id: 'b-left', label: 'Left Border', onClick: () => onApplyBorder('left', borderColor) },
    { id: 'b-right', label: 'Right Border', onClick: () => onApplyBorder('right', borderColor) },
    { id: 'b-dbl', label: 'Bottom Double Border', onClick: () => onApplyBorder('double_bottom', borderColor) },
    { id: 'b-c-black', label: 'Border Color: Dark Ink', separator: true, onClick: () => setBorderColor('#171C19') },
    { id: 'b-c-green', label: 'Border Color: Emerald', onClick: () => setBorderColor('#245C45') },
    { id: 'b-c-blue', label: 'Border Color: Blue', onClick: () => setBorderColor('#2563EB') },
    { id: 'b-none', label: 'No Border (Clear)', separator: true, danger: true, onClick: () => onApplyBorder('none') },
  ];

  const rotationItems: DropdownItem[] = [
    { id: 'rot-0', label: 'Standard (0°)', onClick: () => onUpdateSelectionStyle({ textRotation: undefined }) },
    { id: 'rot-ccw', label: 'Angle Counterclockwise (-45°)', onClick: () => onUpdateSelectionStyle({ textRotation: -45 }) },
    { id: 'rot-cw', label: 'Angle Clockwise (45°)', onClick: () => onUpdateSelectionStyle({ textRotation: 45 }) },
    { id: 'rot-up', label: 'Rotate Text Up (-90°)', onClick: () => onUpdateSelectionStyle({ textRotation: -90 }) },
    { id: 'rot-dn', label: 'Rotate Text Down (90°)', onClick: () => onUpdateSelectionStyle({ textRotation: 90 }) },
  ];

  const mergeItems: DropdownItem[] = [
    { id: 'm-center', label: 'Merge & Center', onClick: () => onMergeCells('merge_center') },
    { id: 'm-across', label: 'Merge Across', onClick: () => onMergeCells('merge_across') },
    { id: 'm-all', label: 'Merge Cells', onClick: () => onMergeCells('merge_all') },
    { id: 'm-un', label: 'Unmerge Cells', separator: true, onClick: () => onMergeCells('unmerge') },
  ];

  const currencyItems: DropdownItem[] = [
    { id: 'cur-usd', label: '$ English (United States)', onClick: () => onUpdateSelectionStyle({ format: 'currency2', currencySymbol: '$' }) },
    { id: 'cur-eur', label: '€ Euro', onClick: () => onUpdateSelectionStyle({ format: 'currency2', currencySymbol: '€' }) },
    { id: 'cur-gbp', label: '£ British Pound', onClick: () => onUpdateSelectionStyle({ format: 'currency2', currencySymbol: '£' }) },
    { id: 'cur-inr', label: '₹ Indian Rupee', onClick: () => onUpdateSelectionStyle({ format: 'currency2', currencySymbol: '₹' }) },
    { id: 'cur-jpy', label: '¥ Japanese Yen', onClick: () => onUpdateSelectionStyle({ format: 'currency', currencySymbol: '¥' }) },
  ];

  const condItems: DropdownItem[] = [
    { id: 'cf-gt', label: 'Highlight Greater Than...', onClick: () => onQuickConditionalFormat('gt') },
    { id: 'cf-lt', label: 'Highlight Less Than...', onClick: () => onQuickConditionalFormat('lt') },
    { id: 'cf-bar', label: 'Data Bars (Emerald)', separator: true, onClick: () => onQuickConditionalFormat('data_bar') },
    { id: 'cf-scale', label: 'Color Scale (Red-Yellow-Green)', onClick: () => onQuickConditionalFormat('color_scale') },
    { id: 'cf-icon', label: 'Icon Sets (Trend Arrows)', onClick: () => onQuickConditionalFormat('icon_set') },
    { id: 'cf-manage', label: 'Manage / Custom Rules...', separator: true, onClick: onOpenConditionalModal },
    { id: 'cf-clear', label: 'Clear Rules from Sheet', danger: true, onClick: () => onQuickConditionalFormat('clear') },
  ];

  const stylePresetItems: DropdownItem[] = [
    { id: 'st-normal', label: 'Normal', onClick: () => onApplyCellStylePreset('normal') },
    { id: 'st-good', label: 'Good (Green Highlight)', onClick: () => onApplyCellStylePreset('good') },
    { id: 'st-bad', label: 'Bad (Red Highlight)', onClick: () => onApplyCellStylePreset('bad') },
    { id: 'st-neutral', label: 'Neutral (Amber Highlight)', onClick: () => onApplyCellStylePreset('neutral') },
    { id: 'st-h1', label: 'Heading 1', separator: true, onClick: () => onApplyCellStylePreset('heading1') },
    { id: 'st-h2', label: 'Heading 2', onClick: () => onApplyCellStylePreset('heading2') },
    { id: 'st-total', label: 'Total (Top/Double Bottom)', onClick: () => onApplyCellStylePreset('total') },
    { id: 'st-accent', label: 'Docium Emerald Accent', onClick: () => onApplyCellStylePreset('accent') },
  ];

  const cellsInsertItems: DropdownItem[] = [
    { id: 'ins-row', label: 'Insert Sheet Rows Above', icon: Rows, onClick: onInsertRows },
    { id: 'ins-col', label: 'Insert Sheet Columns Left', icon: Columns, onClick: onInsertCols },
    { id: 'ins-sheet', label: 'Insert New Sheet Tab', icon: FileSpreadsheet, separator: true, onClick: onAddNewSheet },
  ];

  const cellsDeleteItems: DropdownItem[] = [
    { id: 'del-row', label: 'Delete Selected Rows', icon: Trash2, danger: true, onClick: onDeleteRows },
    { id: 'del-col', label: 'Delete Selected Columns', icon: Trash2, danger: true, onClick: onDeleteCols },
  ];

  const cellsFormatItems: DropdownItem[] = [
    { id: 'fmt-rh', label: 'Row Height...', onClick: onPromptRowHeight },
    { id: 'fmt-af-row', label: 'AutoFit Row Height', onClick: onAutoFitRow },
    { id: 'fmt-cw', label: 'Column Width...', onClick: onPromptColWidth },
    { id: 'fmt-af-col', label: 'AutoFit Column Width', onClick: onAutoFitCol },
    { id: 'fmt-hide-r', label: 'Hide Selected Rows', separator: true, onClick: () => onHideSelection('row', true) },
    { id: 'fmt-unhide-r', label: 'Unhide All Rows', onClick: () => onHideSelection('row', false) },
    { id: 'fmt-hide-c', label: 'Hide Selected Columns', onClick: () => onHideSelection('col', true) },
    { id: 'fmt-unhide-c', label: 'Unhide All Columns', onClick: () => onHideSelection('col', false) },
    { id: 'fmt-cells', label: 'Format Cells Dialog...', separator: true, onClick: () => onOpenFormatCellsModal() },
  ];

  const autoSumItems: DropdownItem[] = [
    { id: 'sum', label: 'Sum (=SUM)', onClick: () => onAutoSum('SUM') },
    { id: 'avg', label: 'Average (=AVERAGE)', onClick: () => onAutoSum('AVERAGE') },
    { id: 'cnt', label: 'Count Numbers (=COUNT)', onClick: () => onAutoSum('COUNT') },
    { id: 'max', label: 'Max (=MAX)', onClick: () => onAutoSum('MAX') },
    { id: 'min', label: 'Min (=MIN)', onClick: () => onAutoSum('MIN') },
    { id: 'more-fn', label: 'More Functions...', separator: true, onClick: () => onOpenInsertFunction() },
  ];

  const fillItems: DropdownItem[] = [
    { id: 'f-down', label: 'Fill Down (Ctrl+D)', onClick: () => onFillDirection('down') },
    { id: 'f-right', label: 'Fill Right (Ctrl+R)', onClick: () => onFillDirection('right') },
    { id: 'f-up', label: 'Fill Up', onClick: () => onFillDirection('up') },
    { id: 'f-left', label: 'Fill Left', onClick: () => onFillDirection('left') },
    { id: 'f-flash', label: 'Flash Fill (Pattern)', separator: true, icon: Zap, onClick: onFlashFill },
  ];

  const clearItems: DropdownItem[] = [
    { id: 'c-all', label: 'Clear All', onClick: () => onClearSelection('all') },
    { id: 'c-fmt', label: 'Clear Formats', onClick: () => onClearSelection('formats') },
    { id: 'c-cont', label: 'Clear Contents (Del)', onClick: () => onClearSelection('contents') },
    { id: 'c-com', label: 'Clear Comments & Notes', onClick: () => onClearSelection('comments') },
    { id: 'c-lnk', label: 'Clear Hyperlinks', onClick: () => onClearSelection('hyperlinks') },
  ];

  const sortFilterItems: DropdownItem[] = [
    { id: 's-az', label: 'Sort A to Z / Smallest to Largest', icon: ArrowDownAZ, onClick: () => onQuickSort('asc') },
    { id: 's-za', label: 'Sort Z to A / Largest to Smallest', icon: ArrowUpZA, onClick: () => onQuickSort('desc') },
    { id: 's-cust', label: 'Custom Multi-Column Sort...', icon: SlidersHorizontal, onClick: onOpenCustomSort },
    { id: 'f-tog', label: sheet.autoFilterRange ? 'Turn Off Filter' : 'Filter Header Row', icon: Filter, separator: true, onClick: onToggleAutoFilter },
    { id: 'f-clr', label: 'Clear Active Filters', onClick: onClearFilters },
  ];

  const pictureItems: DropdownItem[] = [
    { id: 'pic-disk', label: 'Upload Image from Computer...', onClick: () => imageUploadRef.current?.click() },
    { id: 'pic-ws', label: 'Select from Workspace (Attached / AI)', onClick: onOpenWorkspaceImagePicker },
    { id: 'pic-url', label: 'Insert from Image URL...', onClick: onOpenImageUrlDialog },
  ];

  const sparklineItems: DropdownItem[] = [
    { id: 'sp-line', label: 'Line Sparkline', onClick: () => onOpenSparklineModal('line') },
    { id: 'sp-bar', label: 'Column Sparkline', onClick: () => onOpenSparklineModal('bar') },
    { id: 'sp-wl', label: 'Win / Loss Sparkline', onClick: () => onOpenSparklineModal('winloss') },
  ];

  const symbolItems: DropdownItem[] = QUICK_SYMBOLS.map((sym) => ({
    id: `sym-${sym}`,
    label: `Insert "${sym}"`,
    onClick: () => onInsertSymbol(sym),
  }));

  const freezeItems: DropdownItem[] = [
    { id: 'fr-sel', label: 'Freeze Panes at Selection', onClick: () => onFreezePanes('selection') },
    { id: 'fr-row', label: 'Freeze Top Row', onClick: () => onFreezePanes('top_row') },
    { id: 'fr-col', label: 'Freeze First Column', onClick: () => onFreezePanes('first_col') },
    { id: 'fr-un', label: 'Unfreeze Panes', separator: true, onClick: () => onFreezePanes('unfreeze') },
  ];

  const makeCategoryFnItems = (cat: string): DropdownItem[] =>
    FORMULA_CATALOG.filter((f) => f.category === cat)
      .slice(0, 15)
      .map((f) => ({
        id: `fn-${f.name}`,
        label: f.name,
        sublabel: f.description,
        onClick: () => onInsertFormulaSnippet(f.name),
      }));

  return (
    <div className="border-b border-[var(--border)] bg-[var(--surface)] shrink-0 select-none print:hidden">
      <input
        ref={imageUploadRef}
        type="file"
        accept="image/*"
        className="hidden"
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f) {
            onInsertImageFile(f);
            e.target.value = '';
          }
        }}
      />

      {/* Ribbon Tab Header Row */}
      <div className="flex h-9 items-center justify-between border-b border-[var(--border-subtle)] px-3">
        <div className="flex items-center gap-1 overflow-x-auto">
          {TABS.map((tab) => {
            const isActive = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => {
                  setActiveTab(tab.id);
                  if (isCollapsed) setIsCollapsed(false);
                }}
                className={`relative px-3 py-1 text-xs font-medium rounded-t transition-colors cursor-pointer shrink-0 ${
                  isActive
                    ? 'text-[var(--primary)] font-semibold after:absolute after:bottom-0 after:left-1 after:right-1 after:h-[2px] after:bg-[var(--primary)]'
                    : 'text-[var(--text-muted)] hover:text-[var(--text)] hover:bg-[var(--accent)]'
                }`}
              >
                {tab.label}
              </button>
            );
          })}
        </div>

        <button
          type="button"
          onClick={() => setIsCollapsed(!isCollapsed)}
          className="rounded p-1 text-[var(--text-muted)] hover:bg-[var(--accent)] hover:text-[var(--text)] transition-colors cursor-pointer"
          title={isCollapsed ? 'Expand Ribbon' : 'Collapse Ribbon'}
        >
          {isCollapsed ? <ChevronDown className="h-3.5 w-3.5" /> : <ChevronUp className="h-3.5 w-3.5" />}
        </button>
      </div>

      {/* Ribbon Content */}
      {!isCollapsed && (
        <div className="bg-[var(--surface)] min-h-[44px] flex items-center gap-1 px-3 py-1.5 text-xs text-[var(--text)] overflow-x-auto">
          {activeTab === 'home' && (
            <>
              {/* Clipboard */}
              <div className="flex items-center gap-0.5 pr-1.5 border-r border-[var(--border)] shrink-0">
                <Dropdown
                  items={pasteItems}
                  menuWidth="w-60"
                  trigger={
                    <div className="flex h-7 items-center gap-1 rounded px-2 hover:bg-[var(--accent)] cursor-pointer" title="Paste & Paste Special">
                      <ClipboardPaste className="h-3.5 w-3.5 text-[var(--primary)]" />
                      <ChevronDown className="h-2.5 w-2.5 opacity-60" />
                    </div>
                  }
                />
                <button type="button" onClick={onCut} className="flex h-7 w-7 items-center justify-center rounded hover:bg-[var(--accent)] cursor-pointer" title="Cut (Ctrl+X)">
                  <Scissors className="h-3.5 w-3.5" />
                </button>
                <button type="button" onClick={onCopy} className="flex h-7 w-7 items-center justify-center rounded hover:bg-[var(--accent)] cursor-pointer" title="Copy (Ctrl+C)">
                  <Copy className="h-3.5 w-3.5" />
                </button>
                <button
                  type="button"
                  onClick={onToggleFormatPainter}
                  className={`flex h-7 w-7 items-center justify-center rounded cursor-pointer ${
                    formatPainterActive ? 'bg-[var(--primary-light)] text-[var(--primary)] ring-1 ring-[var(--primary)]' : 'hover:bg-[var(--accent)]'
                  }`}
                  title="Format Painter"
                >
                  <Paintbrush className="h-3.5 w-3.5" />
                </button>
              </div>

              {/* Font */}
              <div className="flex items-center gap-1 px-1.5 border-r border-[var(--border)] shrink-0">
                <Select
                  value={curFont}
                  onChange={(val) => {
                    ensureGoogleFontLoaded(val);
                    onUpdateSelectionStyle({ fontFamily: val });
                  }}
                  options={FONT_FAMILY_SELECT_OPTIONS}
                  size="xs"
                  menuWidth="w-48"
                  triggerClassName="w-28"
                  searchable
                  optionStyle={(opt) => ({ fontFamily: opt.value })}
                />
                <Select
                  value={curSize}
                  onChange={(val) => onUpdateSelectionStyle({ fontSize: Number(val) })}
                  options={FONT_SIZES}
                  size="xs"
                  menuWidth="w-20"
                  triggerClassName="w-12 font-mono"
                />
                <button type="button" onClick={() => onAdjustFontSize(1)} className="flex h-7 w-6 items-center justify-center rounded hover:bg-[var(--accent)] cursor-pointer" title="Increase Font Size">
                  <Plus className="h-3 w-3" />
                </button>
                <button type="button" onClick={() => onAdjustFontSize(-1)} className="flex h-7 w-6 items-center justify-center rounded hover:bg-[var(--accent)] cursor-pointer" title="Decrease Font Size">
                  <Minus className="h-3 w-3" />
                </button>

                <button
                  type="button"
                  onClick={() => onUpdateSelectionStyle({ bold: !activeCellData?.bold })}
                  className={`flex h-7 w-7 items-center justify-center rounded cursor-pointer ${
                    activeCellData?.bold ? 'bg-[var(--primary-light)] text-[var(--primary)]' : 'hover:bg-[var(--accent)]'
                  }`}
                  title="Bold (Ctrl+B)"
                >
                  <Bold className="h-3.5 w-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => onUpdateSelectionStyle({ italic: !activeCellData?.italic })}
                  className={`flex h-7 w-7 items-center justify-center rounded cursor-pointer ${
                    activeCellData?.italic ? 'bg-[var(--primary-light)] text-[var(--primary)]' : 'hover:bg-[var(--accent)]'
                  }`}
                  title="Italic (Ctrl+I)"
                >
                  <Italic className="h-3.5 w-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => onUpdateSelectionStyle({ underline: !activeCellData?.underline })}
                  className={`flex h-7 w-7 items-center justify-center rounded cursor-pointer ${
                    activeCellData?.underline ? 'bg-[var(--primary-light)] text-[var(--primary)]' : 'hover:bg-[var(--accent)]'
                  }`}
                  title="Underline (Ctrl+U)"
                >
                  <Underline className="h-3.5 w-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => onUpdateSelectionStyle({ strikethrough: !activeCellData?.strikethrough })}
                  className={`flex h-7 w-7 items-center justify-center rounded cursor-pointer ${
                    activeCellData?.strikethrough ? 'bg-[var(--primary-light)] text-[var(--primary)]' : 'hover:bg-[var(--accent)]'
                  }`}
                  title="Strikethrough"
                >
                  <Strikethrough className="h-3.5 w-3.5" />
                </button>

                <Dropdown
                  items={borderItems}
                  menuWidth="w-56"
                  trigger={
                    <div className="flex h-7 items-center gap-0.5 rounded px-1.5 hover:bg-[var(--accent)] cursor-pointer" title="Cell Borders">
                      <Grid className="h-3.5 w-3.5" />
                      <ChevronDown className="h-2.5 w-2.5 opacity-60" />
                    </div>
                  }
                />

                {/* Fill Color */}
                <div className="relative">
                  <button
                    type="button"
                    onClick={() => { setShowFillColor((v) => !v); setShowTextColor(false); }}
                    className="flex h-7 items-center gap-0.5 rounded px-1.5 hover:bg-[var(--accent)] cursor-pointer"
                    title="Fill Color"
                  >
                    <PaintBucket className="h-3.5 w-3.5" />
                    <span className="h-1 w-3 rounded-xs border border-black/15" style={{ backgroundColor: activeCellData?.bg || '#FEF08A' }} />
                  </button>
                  {showFillColor && (
                    <div className="absolute left-0 top-8 z-50">
                      <ColorPickerPopover
                        title="Cell Fill Color"
                        isHighlight
                        currentColor={activeCellData?.bg}
                        onSelectColor={(c) => { onUpdateSelectionStyle({ bg: c }); setShowFillColor(false); }}
                        onClear={() => { onUpdateSelectionStyle({ bg: undefined }); setShowFillColor(false); }}
                      />
                    </div>
                  )}
                </div>

                {/* Font Color */}
                <div className="relative">
                  <button
                    type="button"
                    onClick={() => { setShowTextColor((v) => !v); setShowFillColor(false); }}
                    className="flex h-7 items-center gap-0.5 rounded px-1.5 hover:bg-[var(--accent)] cursor-pointer"
                    title="Font Color"
                  >
                    <Baseline className="h-3.5 w-3.5" />
                    <span className="h-1 w-3 rounded-xs border border-black/15" style={{ backgroundColor: activeCellData?.color || '#171C19' }} />
                  </button>
                  {showTextColor && (
                    <div className="absolute left-0 top-8 z-50">
                      <ColorPickerPopover
                        title="Font Color"
                        currentColor={activeCellData?.color}
                        onSelectColor={(c) => { onUpdateSelectionStyle({ color: c }); setShowTextColor(false); }}
                        onClear={() => { onUpdateSelectionStyle({ color: undefined }); setShowTextColor(false); }}
                      />
                    </div>
                  )}
                </div>
              </div>

              {/* Alignment */}
              <div className="flex items-center gap-0.5 px-1.5 border-r border-[var(--border)] shrink-0">
                <button
                  type="button"
                  onClick={() => onUpdateSelectionStyle({ verticalAlign: 'top' })}
                  className={`flex h-7 w-6 items-center justify-center rounded cursor-pointer ${
                    activeCellData?.verticalAlign === 'top' ? 'bg-[var(--primary-light)] text-[var(--primary)]' : 'hover:bg-[var(--accent)]'
                  }`}
                  title="Top Align"
                >
                  <AlignVerticalJustifyStart className="h-3.5 w-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => onUpdateSelectionStyle({ verticalAlign: 'middle' })}
                  className={`flex h-7 w-6 items-center justify-center rounded cursor-pointer ${
                    activeCellData?.verticalAlign === 'middle' ? 'bg-[var(--primary-light)] text-[var(--primary)]' : 'hover:bg-[var(--accent)]'
                  }`}
                  title="Middle Align"
                >
                  <AlignVerticalJustifyCenter className="h-3.5 w-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => onUpdateSelectionStyle({ verticalAlign: 'bottom' })}
                  className={`flex h-7 w-6 items-center justify-center rounded cursor-pointer ${
                    activeCellData?.verticalAlign === 'bottom' ? 'bg-[var(--primary-light)] text-[var(--primary)]' : 'hover:bg-[var(--accent)]'
                  }`}
                  title="Bottom Align"
                >
                  <AlignVerticalJustifyEnd className="h-3.5 w-3.5" />
                </button>

                <button
                  type="button"
                  onClick={() => onUpdateSelectionStyle({ align: 'left' })}
                  className={`flex h-7 w-6 items-center justify-center rounded cursor-pointer ${
                    activeCellData?.align === 'left' ? 'bg-[var(--primary-light)] text-[var(--primary)]' : 'hover:bg-[var(--accent)]'
                  }`}
                  title="Align Left"
                >
                  <AlignLeft className="h-3.5 w-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => onUpdateSelectionStyle({ align: 'center' })}
                  className={`flex h-7 w-6 items-center justify-center rounded cursor-pointer ${
                    activeCellData?.align === 'center' ? 'bg-[var(--primary-light)] text-[var(--primary)]' : 'hover:bg-[var(--accent)]'
                  }`}
                  title="Align Center"
                >
                  <AlignCenter className="h-3.5 w-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => onUpdateSelectionStyle({ align: 'right' })}
                  className={`flex h-7 w-6 items-center justify-center rounded cursor-pointer ${
                    activeCellData?.align === 'right' ? 'bg-[var(--primary-light)] text-[var(--primary)]' : 'hover:bg-[var(--accent)]'
                  }`}
                  title="Align Right"
                >
                  <AlignRight className="h-3.5 w-3.5" />
                </button>

                <Dropdown
                  items={rotationItems}
                  menuWidth="w-56"
                  trigger={
                    <div className="flex h-7 items-center gap-0.5 rounded px-1 hover:bg-[var(--accent)] cursor-pointer" title="Text Orientation / Rotation">
                      <RotateCw className="h-3.5 w-3.5" />
                      <ChevronDown className="h-2.5 w-2.5 opacity-60" />
                    </div>
                  }
                />

                <button
                  type="button"
                  onClick={() => onUpdateSelectionStyle({ wrapText: !activeCellData?.wrapText })}
                  className={`flex h-7 w-7 items-center justify-center rounded cursor-pointer ${
                    activeCellData?.wrapText ? 'bg-[var(--primary-light)] text-[var(--primary)]' : 'hover:bg-[var(--accent)]'
                  }`}
                  title="Wrap Text"
                >
                  <WrapText className="h-3.5 w-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => onUpdateSelectionStyle({ indent: Math.max(0, (activeCellData?.indent || 0) - 1) })}
                  className="flex h-7 w-6 items-center justify-center rounded hover:bg-[var(--accent)] cursor-pointer"
                  title="Decrease Indent"
                >
                  <IndentDecrease className="h-3.5 w-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => onUpdateSelectionStyle({ indent: Math.min(10, (activeCellData?.indent || 0) + 1) })}
                  className="flex h-7 w-6 items-center justify-center rounded hover:bg-[var(--accent)] cursor-pointer"
                  title="Increase Indent"
                >
                  <IndentIncrease className="h-3.5 w-3.5" />
                </button>

                <Dropdown
                  items={mergeItems}
                  menuWidth="w-48"
                  trigger={
                    <div className="flex h-7 items-center gap-1 rounded px-1.5 hover:bg-[var(--accent)] cursor-pointer" title="Merge & Center">
                      <Combine className="h-3.5 w-3.5 text-[var(--primary)]" />
                      <ChevronDown className="h-2.5 w-2.5 opacity-60" />
                    </div>
                  }
                />
              </div>

              {/* Number */}
              <div className="flex items-center gap-1 px-1.5 border-r border-[var(--border)] shrink-0">
                <Select
                  value={curFormat}
                  onChange={(val) => onUpdateSelectionStyle({ format: val as NumberFormat })}
                  options={NUMBER_FORMAT_OPTIONS}
                  size="xs"
                  menuWidth="w-52"
                  triggerClassName="w-28"
                />
                <Dropdown
                  items={currencyItems}
                  menuWidth="w-52"
                  trigger={
                    <div className="flex h-7 items-center gap-0.5 rounded px-1.5 hover:bg-[var(--accent)] cursor-pointer" title="Accounting / Currency Format">
                      <DollarSign className="h-3.5 w-3.5" />
                      <ChevronDown className="h-2.5 w-2.5 opacity-60" />
                    </div>
                  }
                />
                <button
                  type="button"
                  onClick={() => onUpdateSelectionStyle({ format: 'percent' })}
                  className={`flex h-7 w-7 items-center justify-center rounded cursor-pointer ${
                    curFormat === 'percent' || curFormat === 'percent2' ? 'bg-[var(--primary-light)] text-[var(--primary)]' : 'hover:bg-[var(--accent)]'
                  }`}
                  title="Percent Style (%)"
                >
                  <Percent className="h-3.5 w-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => onUpdateSelectionStyle({ format: 'number2' })}
                  className="flex h-7 w-7 items-center justify-center rounded hover:bg-[var(--accent)] font-mono font-bold text-xs cursor-pointer"
                  title="Comma Style (1,000.00)"
                >
                  ,
                </button>
                <button
                  type="button"
                  onClick={() => onAdjustDecimals(1)}
                  className="flex h-7 px-1 items-center justify-center rounded hover:bg-[var(--accent)] font-mono text-[10px] cursor-pointer"
                  title="Increase Decimal"
                >
                  .0→.00
                </button>
                <button
                  type="button"
                  onClick={() => onAdjustDecimals(-1)}
                  className="flex h-7 px-1 items-center justify-center rounded hover:bg-[var(--accent)] font-mono text-[10px] cursor-pointer"
                  title="Decrease Decimal"
                >
                  .00→.0
                </button>
              </div>

              {/* Styles */}
              <div className="flex items-center gap-1 px-1.5 border-r border-[var(--border)] shrink-0">
                <Dropdown
                  items={condItems}
                  menuWidth="w-60"
                  trigger={
                    <div className="flex h-7 items-center gap-1 rounded px-2 hover:bg-[var(--accent)] cursor-pointer" title="Conditional Formatting">
                      <Sparkles className="h-3.5 w-3.5 text-[var(--primary)]" />
                      <span className="hidden xl:inline">Conditional</span>
                      <ChevronDown className="h-2.5 w-2.5 opacity-60" />
                    </div>
                  }
                />
                <Dropdown
                  items={stylePresetItems}
                  menuWidth="w-56"
                  trigger={
                    <div className="flex h-7 items-center gap-1 rounded px-2 hover:bg-[var(--accent)] cursor-pointer" title="Cell Styles">
                      <span>Styles</span>
                      <ChevronDown className="h-2.5 w-2.5 opacity-60" />
                    </div>
                  }
                />
                <button
                  type="button"
                  onClick={onFormatAsTable}
                  className="flex h-7 items-center gap-1 rounded px-2 hover:bg-[var(--accent)] cursor-pointer"
                  title="Format Selection as Table"
                >
                  <Table className="h-3.5 w-3.5 text-[var(--primary)]" />
                  <span className="hidden 2xl:inline">Format Table</span>
                </button>
              </div>

              {/* Cells */}
              <div className="flex items-center gap-0.5 px-1.5 border-r border-[var(--border)] shrink-0">
                <Dropdown
                  items={cellsInsertItems}
                  menuWidth="w-56"
                  trigger={
                    <div className="flex h-7 items-center gap-1 rounded px-2 hover:bg-[var(--accent)] cursor-pointer" title="Insert Rows / Columns / Sheet">
                      <Plus className="h-3.5 w-3.5 text-emerald-600" />
                      <span className="hidden xl:inline">Insert</span>
                    </div>
                  }
                />
                <Dropdown
                  items={cellsDeleteItems}
                  menuWidth="w-52"
                  trigger={
                    <div className="flex h-7 items-center gap-1 rounded px-2 hover:bg-[var(--accent)] cursor-pointer" title="Delete Rows / Columns">
                      <Trash2 className="h-3.5 w-3.5 text-rose-600" />
                      <span className="hidden xl:inline">Delete</span>
                    </div>
                  }
                />
                <Dropdown
                  items={cellsFormatItems}
                  menuWidth="w-56"
                  trigger={
                    <div className="flex h-7 items-center gap-1 rounded px-2 hover:bg-[var(--accent)] cursor-pointer" title="Row Height, Column Width & Cell Format">
                      <SlidersHorizontal className="h-3.5 w-3.5" />
                      <span className="hidden xl:inline">Format</span>
                    </div>
                  }
                />
              </div>

              {/* Editing */}
              <div className="flex items-center gap-0.5 pl-1 shrink-0">
                <Dropdown
                  items={autoSumItems}
                  menuWidth="w-52"
                  trigger={
                    <div className="flex h-7 items-center gap-1 rounded px-2 hover:bg-[var(--accent)] cursor-pointer" title="AutoSum & Quick Formulas">
                      <Sigma className="h-3.5 w-3.5 text-[var(--primary)]" />
                      <span className="hidden lg:inline">AutoSum</span>
                      <ChevronDown className="h-2.5 w-2.5 opacity-60" />
                    </div>
                  }
                />
                <Dropdown
                  items={fillItems}
                  menuWidth="w-48"
                  trigger={
                    <div className="flex h-7 items-center gap-1 rounded px-1.5 hover:bg-[var(--accent)] cursor-pointer" title="Fill Down / Right / Up / Left / Flash Fill">
                      <span>Fill</span>
                      <ChevronDown className="h-2.5 w-2.5 opacity-60" />
                    </div>
                  }
                />
                <Dropdown
                  items={clearItems}
                  menuWidth="w-52"
                  trigger={
                    <div className="flex h-7 items-center gap-1 rounded px-1.5 hover:bg-[var(--accent)] cursor-pointer" title="Clear Contents / Formats / Links">
                      <Eraser className="h-3.5 w-3.5" />
                    </div>
                  }
                />
                <Dropdown
                  items={sortFilterItems}
                  menuWidth="w-60"
                  trigger={
                    <div className="flex h-7 items-center gap-1 rounded px-2 hover:bg-[var(--accent)] cursor-pointer" title="Sort & Filter">
                      <ArrowUpDown className="h-3.5 w-3.5 text-[var(--primary)]" />
                      <span className="hidden lg:inline">Sort & Filter</span>
                    </div>
                  }
                />
                <button
                  type="button"
                  onClick={onOpenFindReplace}
                  className="flex h-7 items-center gap-1 rounded px-2 hover:bg-[var(--accent)] cursor-pointer"
                  title="Find & Replace (Ctrl+F / Ctrl+H)"
                >
                  <Search className="h-3.5 w-3.5" />
                  <span className="hidden xl:inline">Find</span>
                </button>
                <button
                  type="button"
                  onClick={onOpenGoTo}
                  className="flex h-7 items-center gap-1 rounded px-1.5 hover:bg-[var(--accent)] cursor-pointer"
                  title="Go To Reference (Ctrl+G)"
                >
                  <Navigation className="h-3.5 w-3.5" />
                </button>
              </div>
            </>
          )}

          {activeTab === 'insert' && (
            <>
              <div className="flex items-center gap-1 pr-2 border-r border-[var(--border)] shrink-0">
                <button type="button" onClick={onFormatAsTable} className="flex h-7 items-center gap-1.5 rounded px-2.5 hover:bg-[var(--accent)] cursor-pointer">
                  <Table className="h-3.5 w-3.5 text-[var(--primary)]" />
                  <span>Format as Table</span>
                </button>
                <button type="button" onClick={onInsertRows} className="flex h-7 items-center gap-1.5 rounded px-2 hover:bg-[var(--accent)] cursor-pointer">
                  <Rows className="h-3.5 w-3.5" />
                  <span>Insert Row</span>
                </button>
                <button type="button" onClick={onInsertCols} className="flex h-7 items-center gap-1.5 rounded px-2 hover:bg-[var(--accent)] cursor-pointer">
                  <Columns className="h-3.5 w-3.5" />
                  <span>Insert Column</span>
                </button>
                <button type="button" onClick={onAddNewSheet} className="flex h-7 items-center gap-1.5 rounded px-2 hover:bg-[var(--accent)] cursor-pointer">
                  <FileSpreadsheet className="h-3.5 w-3.5" />
                  <span>New Sheet</span>
                </button>
              </div>

              {/* Illustrations / Picture in Cell */}
              <div className="flex items-center gap-1 px-2 border-r border-[var(--border)] shrink-0">
                <Dropdown
                  items={pictureItems}
                  menuWidth="w-64"
                  trigger={
                    <div className="flex h-7 items-center gap-1.5 rounded px-2.5 hover:bg-[var(--accent)] cursor-pointer" title="Insert Picture into Cell">
                      <ImageIcon className="h-3.5 w-3.5 text-[var(--primary)]" />
                      <span>Picture in Cell</span>
                      <ChevronDown className="h-2.5 w-2.5 opacity-60" />
                    </div>
                  }
                />
              </div>

              {/* Charts Group */}
              <div className="flex items-center gap-1 px-2 border-r border-[var(--border)] shrink-0">
                <button type="button" onClick={() => onInsertChart('column')} className="flex h-7 items-center gap-1 rounded px-2 hover:bg-[var(--accent)] cursor-pointer" title="Insert Column Chart from Selection">
                  <BarChart3 className="h-3.5 w-3.5 text-[var(--primary)]" />
                  <span>Column / Bar</span>
                </button>
                <button type="button" onClick={() => onInsertChart('line')} className="flex h-7 items-center gap-1 rounded px-2 hover:bg-[var(--accent)] cursor-pointer" title="Insert Line / Area Chart">
                  <LineChart className="h-3.5 w-3.5 text-emerald-600" />
                  <span>Line</span>
                </button>
                <button type="button" onClick={() => onInsertChart('pie')} className="flex h-7 items-center gap-1 rounded px-2 hover:bg-[var(--accent)] cursor-pointer" title="Insert Pie / Doughnut Chart">
                  <PieChart className="h-3.5 w-3.5 text-amber-600" />
                  <span>Pie / Doughnut</span>
                </button>
                <button type="button" onClick={() => onInsertChart('scatter')} className="flex h-7 items-center gap-1 rounded px-2 hover:bg-[var(--accent)] cursor-pointer" title="Insert Scatter Plot">
                  <TrendingUp className="h-3.5 w-3.5 text-blue-600" />
                  <span>Scatter</span>
                </button>
              </div>

              {/* Sparklines & Elements */}
              <div className="flex items-center gap-1 pl-2 shrink-0">
                <Dropdown
                  items={sparklineItems}
                  menuWidth="w-48"
                  trigger={
                    <div className="flex h-7 items-center gap-1 rounded px-2 hover:bg-[var(--accent)] cursor-pointer" title="Insert Inline Sparkline">
                      <Activity className="h-3.5 w-3.5 text-[var(--primary)]" />
                      <span>Sparklines</span>
                      <ChevronDown className="h-2.5 w-2.5 opacity-60" />
                    </div>
                  }
                />
                <button type="button" onClick={() => onOpenInsertFunction()} className="flex h-7 items-center gap-1 rounded px-2 hover:bg-[var(--accent)] cursor-pointer">
                  <FunctionSquare className="h-3.5 w-3.5 text-[var(--primary)]" />
                  <span>Function</span>
                </button>
                <button type="button" onClick={onToggleCheckboxCell} className="flex h-7 items-center gap-1 rounded px-2 hover:bg-[var(--accent)] cursor-pointer">
                  <CheckSquare className="h-3.5 w-3.5" />
                  <span>Checkbox</span>
                </button>
                <button type="button" onClick={onInsertHyperlink} className="flex h-7 items-center gap-1 rounded px-2 hover:bg-[var(--accent)] cursor-pointer">
                  <Link2 className="h-3.5 w-3.5" />
                  <span>Link</span>
                </button>
                <button type="button" onClick={onInsertComment} className="flex h-7 items-center gap-1 rounded px-2 hover:bg-[var(--accent)] cursor-pointer">
                  <MessageSquarePlus className="h-3.5 w-3.5" />
                  <span>Note</span>
                </button>
                <Dropdown
                  items={symbolItems}
                  menuWidth="w-44"
                  trigger={
                    <div className="flex h-7 items-center gap-1 rounded px-2 hover:bg-[var(--accent)] cursor-pointer">
                      <Omega className="h-3.5 w-3.5" />
                      <span>Symbol</span>
                    </div>
                  }
                />
              </div>
            </>
          )}

          {activeTab === 'layout' && (
            <>
              <div className="flex items-center gap-1.5 pr-2 border-r border-[var(--border)] shrink-0">
                <span className="text-[11px] text-[var(--text-muted)]">Orientation:</span>
                <button
                  type="button"
                  onClick={() => onUpdateSheetSettings({ pageOrientation: 'portrait' })}
                  className={`rounded px-2 py-1 cursor-pointer ${
                    (sheet.pageOrientation || 'landscape') === 'portrait' ? 'bg-[var(--primary-light)] text-[var(--primary)] font-semibold' : 'hover:bg-[var(--accent)]'
                  }`}
                >
                  Portrait
                </button>
                <button
                  type="button"
                  onClick={() => onUpdateSheetSettings({ pageOrientation: 'landscape' })}
                  className={`rounded px-2 py-1 cursor-pointer ${
                    (sheet.pageOrientation || 'landscape') === 'landscape' ? 'bg-[var(--primary-light)] text-[var(--primary)] font-semibold' : 'hover:bg-[var(--accent)]'
                  }`}
                >
                  Landscape
                </button>
              </div>

              <div className="flex items-center gap-1.5 px-2 border-r border-[var(--border)] shrink-0">
                <span className="text-[11px] text-[var(--text-muted)]">Size:</span>
                <Select
                  value={sheet.pageSize || 'A4'}
                  onChange={(v) => onUpdateSheetSettings({ pageSize: v as 'A4' | 'Letter' | 'Legal' })}
                  options={[
                    { value: 'A4', label: 'A4' },
                    { value: 'Letter', label: 'Letter' },
                    { value: 'Legal', label: 'Legal' },
                  ]}
                  size="xs"
                  triggerClassName="w-24"
                />
                <span className="text-[11px] text-[var(--text-muted)] ml-1">Margins:</span>
                <Select
                  value={sheet.pageMargins || 'normal'}
                  onChange={(v) => onUpdateSheetSettings({ pageMargins: v as 'normal' | 'wide' | 'narrow' })}
                  options={[
                    { value: 'normal', label: 'Normal' },
                    { value: 'narrow', label: 'Narrow' },
                    { value: 'wide', label: 'Wide' },
                  ]}
                  size="xs"
                  triggerClassName="w-24"
                />
              </div>

              <div className="flex items-center gap-1 px-2 border-r border-[var(--border)] shrink-0">
                <button type="button" onClick={() => onSetPrintArea(false)} className="flex h-7 items-center gap-1 rounded px-2 hover:bg-[var(--accent)] cursor-pointer">
                  <Printer className="h-3.5 w-3.5 text-[var(--primary)]" />
                  <span>Set Print Area</span>
                </button>
                {sheet.printArea && (
                  <button type="button" onClick={() => onSetPrintArea(true)} className="flex h-7 items-center gap-1 rounded px-2 text-rose-600 hover:bg-rose-50 cursor-pointer">
                    <span>Clear Print Area ({sheet.printArea})</span>
                  </button>
                )}
              </div>

              <div className="flex items-center gap-2 px-2 shrink-0">
                <label className="flex items-center gap-1.5 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={sheet.gridlinesVisible !== false}
                    onChange={(e) => onUpdateSheetSettings({ gridlinesVisible: e.target.checked })}
                    className="accent-[var(--primary)]"
                  />
                  <span>View Gridlines</span>
                </label>
                <label className="flex items-center gap-1.5 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={sheet.headingsVisible !== false}
                    onChange={(e) => onUpdateSheetSettings({ headingsVisible: e.target.checked })}
                    className="accent-[var(--primary)]"
                  />
                  <span>View Headings</span>
                </label>
              </div>
            </>
          )}

          {activeTab === 'formulas' && (
            <>
              <div className="flex items-center gap-1 pr-2 border-r border-[var(--border)] shrink-0">
                <button
                  type="button"
                  onClick={() => onOpenInsertFunction()}
                  className="flex h-7 items-center gap-1.5 rounded bg-[var(--primary-light)] text-[var(--primary)] px-2.5 font-semibold hover:opacity-90 cursor-pointer"
                >
                  <FunctionSquare className="h-3.5 w-3.5" />
                  <span>Insert Function (fx)</span>
                </button>
                <Dropdown items={autoSumItems} menuWidth="w-52" trigger={<div className="flex h-7 items-center gap-1 rounded px-2 hover:bg-[var(--accent)] cursor-pointer"><Sigma className="h-3.5 w-3.5 text-[var(--primary)]" /><span>AutoSum</span><ChevronDown className="h-2.5 w-2.5 opacity-60" /></div>} />
                <Dropdown items={makeCategoryFnItems('Financial')} menuWidth="w-64" trigger={<div className="flex h-7 items-center gap-1 rounded px-2 hover:bg-[var(--accent)] cursor-pointer"><span>Financial</span><ChevronDown className="h-2.5 w-2.5 opacity-60" /></div>} />
                <Dropdown items={makeCategoryFnItems('Logical')} menuWidth="w-64" trigger={<div className="flex h-7 items-center gap-1 rounded px-2 hover:bg-[var(--accent)] cursor-pointer"><span>Logical</span><ChevronDown className="h-2.5 w-2.5 opacity-60" /></div>} />
                <Dropdown items={makeCategoryFnItems('Text')} menuWidth="w-64" trigger={<div className="flex h-7 items-center gap-1 rounded px-2 hover:bg-[var(--accent)] cursor-pointer"><span>Text</span><ChevronDown className="h-2.5 w-2.5 opacity-60" /></div>} />
                <Dropdown items={makeCategoryFnItems('Date & Time')} menuWidth="w-64" trigger={<div className="flex h-7 items-center gap-1 rounded px-2 hover:bg-[var(--accent)] cursor-pointer"><span>Date & Time</span><ChevronDown className="h-2.5 w-2.5 opacity-60" /></div>} />
                <Dropdown items={makeCategoryFnItems('Lookup & Reference')} menuWidth="w-64" trigger={<div className="flex h-7 items-center gap-1 rounded px-2 hover:bg-[var(--accent)] cursor-pointer"><span>Lookup</span><ChevronDown className="h-2.5 w-2.5 opacity-60" /></div>} />
                <Dropdown items={makeCategoryFnItems('Math & Trig')} menuWidth="w-64" trigger={<div className="flex h-7 items-center gap-1 rounded px-2 hover:bg-[var(--accent)] cursor-pointer"><span>Math</span><ChevronDown className="h-2.5 w-2.5 opacity-60" /></div>} />
                <Dropdown items={makeCategoryFnItems('Statistical')} menuWidth="w-64" trigger={<div className="flex h-7 items-center gap-1 rounded px-2 hover:bg-[var(--accent)] cursor-pointer"><span>Statistical</span><ChevronDown className="h-2.5 w-2.5 opacity-60" /></div>} />
                <Dropdown items={makeCategoryFnItems('Information')} menuWidth="w-64" trigger={<div className="flex h-7 items-center gap-1 rounded px-2 hover:bg-[var(--accent)] cursor-pointer"><span>Info</span><ChevronDown className="h-2.5 w-2.5 opacity-60" /></div>} />
              </div>

              <div className="flex items-center gap-1 px-2 border-r border-[var(--border)] shrink-0">
                <button type="button" onClick={onOpenNameManager} className="flex h-7 items-center gap-1 rounded px-2 hover:bg-[var(--accent)] cursor-pointer">
                  <Bookmark className="h-3.5 w-3.5 text-[var(--primary)]" />
                  <span>Name Manager</span>
                </button>
                <button type="button" onClick={onDefineNameFromSelection} className="flex h-7 items-center gap-1 rounded px-2 hover:bg-[var(--accent)] cursor-pointer">
                  <span>Define Name</span>
                </button>
              </div>

              <div className="flex items-center gap-1 pl-2 shrink-0">
                <button
                  type="button"
                  onClick={onToggleShowFormulas}
                  className={`flex h-7 items-center gap-1 rounded px-2 cursor-pointer ${
                    showFormulas ? 'bg-[var(--primary-light)] text-[var(--primary)] font-semibold' : 'hover:bg-[var(--accent)]'
                  }`}
                >
                  <Eye className="h-3.5 w-3.5" />
                  <span>Show Formulas</span>
                </button>
                <button
                  type="button"
                  onClick={() => onSetTraceMode(traceMode === 'precedents' ? 'none' : 'precedents')}
                  className={`flex h-7 items-center gap-1 rounded px-2 cursor-pointer ${
                    traceMode === 'precedents' ? 'bg-blue-50 dark:bg-blue-950/30 text-blue-600 font-semibold' : 'hover:bg-[var(--accent)]'
                  }`}
                >
                  <GitBranch className="h-3.5 w-3.5" />
                  <span>Trace Precedents</span>
                </button>
                <button
                  type="button"
                  onClick={() => onSetTraceMode(traceMode === 'dependents' ? 'none' : 'dependents')}
                  className={`flex h-7 items-center gap-1 rounded px-2 cursor-pointer ${
                    traceMode === 'dependents' ? 'bg-emerald-50 dark:bg-emerald-950/30 text-emerald-600 font-semibold' : 'hover:bg-[var(--accent)]'
                  }`}
                >
                  <GitBranch className="h-3.5 w-3.5 rotate-180" />
                  <span>Trace Dependents</span>
                </button>
                {traceMode !== 'none' && (
                  <button type="button" onClick={() => onSetTraceMode('none')} className="flex h-7 items-center gap-1 rounded px-2 hover:bg-[var(--accent)] cursor-pointer">
                    <span>Clear Arrows</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={onRecalculate}
                  className="flex h-7 items-center gap-1 rounded px-2 hover:bg-[var(--accent)] cursor-pointer"
                  title="Recalculate All Formulas (F9)"
                >
                  <Calculator className="h-3.5 w-3.5 text-[var(--primary)]" />
                  <span>Calculate Now</span>
                </button>
              </div>
            </>
          )}

          {activeTab === 'data' && (
            <>
              <div className="flex items-center gap-1 pr-2 border-r border-[var(--border)] shrink-0">
                <button type="button" onClick={() => onQuickSort('asc')} className="flex h-7 items-center gap-1 rounded px-2 hover:bg-[var(--accent)] cursor-pointer">
                  <ArrowDownAZ className="h-3.5 w-3.5 text-[var(--primary)]" />
                  <span>Sort A→Z</span>
                </button>
                <button type="button" onClick={() => onQuickSort('desc')} className="flex h-7 items-center gap-1 rounded px-2 hover:bg-[var(--accent)] cursor-pointer">
                  <ArrowUpZA className="h-3.5 w-3.5 text-[var(--primary)]" />
                  <span>Sort Z→A</span>
                </button>
                <button type="button" onClick={onOpenCustomSort} className="flex h-7 items-center gap-1 rounded px-2 hover:bg-[var(--accent)] cursor-pointer">
                  <SlidersHorizontal className="h-3.5 w-3.5" />
                  <span>Custom Sort</span>
                </button>
              </div>

              <div className="flex items-center gap-1 px-2 border-r border-[var(--border)] shrink-0">
                <button
                  type="button"
                  onClick={onToggleAutoFilter}
                  className={`flex h-7 items-center gap-1 rounded px-2.5 cursor-pointer ${
                    sheet.autoFilterRange ? 'bg-[var(--primary-light)] text-[var(--primary)] font-semibold' : 'hover:bg-[var(--accent)]'
                  }`}
                >
                  <Filter className="h-3.5 w-3.5" />
                  <span>Filter</span>
                </button>
                {sheet.autoFilterRange && (
                  <button type="button" onClick={onClearFilters} className="flex h-7 items-center gap-1 rounded px-2 hover:bg-[var(--accent)] cursor-pointer">
                    <RotateCcw className="h-3.5 w-3.5" />
                    <span>Clear Filters</span>
                  </button>
                )}
              </div>

              <div className="flex items-center gap-1 pl-2 shrink-0">
                <button type="button" onClick={onOpenTextToColumns} className="flex h-7 items-center gap-1 rounded px-2 hover:bg-[var(--accent)] cursor-pointer">
                  <SplitSquareHorizontal className="h-3.5 w-3.5 text-[var(--primary)]" />
                  <span>Text to Columns</span>
                </button>
                <button type="button" onClick={onFlashFill} className="flex h-7 items-center gap-1 rounded px-2 hover:bg-[var(--accent)] cursor-pointer" title="Flash Fill column based on adjacent column pattern">
                  <Zap className="h-3.5 w-3.5 text-amber-500" />
                  <span>Flash Fill</span>
                </button>
                <button type="button" onClick={onOpenRemoveDuplicates} className="flex h-7 items-center gap-1 rounded px-2 hover:bg-[var(--accent)] cursor-pointer">
                  <CopyMinus className="h-3.5 w-3.5 text-amber-600" />
                  <span>Remove Duplicates</span>
                </button>
                <button type="button" onClick={onOpenDataValidation} className="flex h-7 items-center gap-1 rounded px-2 hover:bg-[var(--accent)] cursor-pointer">
                  <CheckSquare className="h-3.5 w-3.5 text-emerald-600" />
                  <span>Data Validation</span>
                </button>
                <button type="button" onClick={onOpenGoalSeek} className="flex h-7 items-center gap-1 rounded px-2 hover:bg-[var(--accent)] cursor-pointer" title="What-If Analysis: Goal Seek">
                  <Target className="h-3.5 w-3.5 text-blue-600" />
                  <span>Goal Seek</span>
                </button>
              </div>
            </>
          )}

          {activeTab === 'review' && (
            <>
              <div className="flex items-center gap-1 pr-2 border-r border-[var(--border)] shrink-0">
                <button type="button" onClick={onInsertComment} className="flex h-7 items-center gap-1.5 rounded px-2.5 hover:bg-[var(--accent)] cursor-pointer">
                  <MessageSquarePlus className="h-3.5 w-3.5 text-[var(--primary)]" />
                  <span>Add / Edit Note</span>
                </button>
                <button type="button" onClick={() => onClearSelection('comments')} className="flex h-7 items-center gap-1.5 rounded px-2 hover:bg-[var(--accent)] cursor-pointer">
                  <Trash2 className="h-3.5 w-3.5 text-rose-600" />
                  <span>Delete Note</span>
                </button>
              </div>

              <div className="flex items-center gap-1 px-2 border-r border-[var(--border)] shrink-0">
                <button
                  type="button"
                  onClick={() => onUpdateSheetSettings({ protected: !sheet.protected })}
                  className={`flex h-7 items-center gap-1.5 rounded px-2.5 cursor-pointer ${
                    sheet.protected ? 'bg-amber-100 dark:bg-amber-950/40 text-amber-700 dark:text-amber-300 font-semibold' : 'hover:bg-[var(--accent)]'
                  }`}
                >
                  {sheet.protected ? <Unlock className="h-3.5 w-3.5" /> : <Lock className="h-3.5 w-3.5 text-[var(--primary)]" />}
                  <span>{sheet.protected ? 'Unprotect Sheet' : 'Protect Sheet'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => onUpdateSelectionStyle({ locked: activeCellData?.locked === false ? true : false })}
                  className="flex h-7 items-center gap-1.5 rounded px-2.5 hover:bg-[var(--accent)] cursor-pointer"
                  title="Allow or Lock editing selected cells when sheet is protected"
                >
                  <span>{activeCellData?.locked === false ? 'Lock Cells' : 'Allow Edit Range'}</span>
                </button>
              </div>

              <div className="flex items-center gap-1 pl-2 shrink-0">
                <button type="button" onClick={onOpenStatsModal} className="flex h-7 items-center gap-1.5 rounded px-2.5 hover:bg-[var(--accent)] cursor-pointer">
                  <FileSpreadsheet className="h-3.5 w-3.5 text-[var(--primary)]" />
                  <span>Workbook Statistics</span>
                </button>
              </div>
            </>
          )}

          {activeTab === 'view' && (
            <>
              <div className="flex items-center gap-2 pr-2 border-r border-[var(--border)] shrink-0">
                <label className="flex items-center gap-1.5 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={showFormulaBar}
                    onChange={onToggleFormulaBar}
                    className="accent-[var(--primary)]"
                  />
                  <span>Formula Bar</span>
                </label>
                <label className="flex items-center gap-1.5 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={sheet.gridlinesVisible !== false}
                    onChange={(e) => onUpdateSheetSettings({ gridlinesVisible: e.target.checked })}
                    className="accent-[var(--primary)]"
                  />
                  <span>Gridlines</span>
                </label>
                <label className="flex items-center gap-1.5 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={sheet.headingsVisible !== false}
                    onChange={(e) => onUpdateSheetSettings({ headingsVisible: e.target.checked })}
                    className="accent-[var(--primary)]"
                  />
                  <span>Headings</span>
                </label>
              </div>

              <div className="flex items-center gap-1 px-2 border-r border-[var(--border)] shrink-0">
                <Dropdown
                  items={freezeItems}
                  menuWidth="w-56"
                  trigger={
                    <div className="flex h-7 items-center gap-1.5 rounded px-2.5 hover:bg-[var(--accent)] cursor-pointer">
                      <Snowflake className="h-3.5 w-3.5 text-sky-600" />
                      <span>Freeze Panes</span>
                      <ChevronDown className="h-2.5 w-2.5 opacity-60" />
                    </div>
                  }
                />
              </div>

              <div className="flex items-center gap-1 px-2 border-r border-[var(--border)] shrink-0">
                <span className="text-[11px] text-[var(--text-muted)]">Zoom:</span>
                {[75, 100, 125, 150].map((z) => (
                  <button
                    key={z}
                    type="button"
                    onClick={() => onChangeZoom(z)}
                    className={`rounded px-2 py-1 text-[11px] font-mono cursor-pointer ${
                      zoomLevel === z ? 'bg-[var(--primary-light)] text-[var(--primary)] font-semibold' : 'hover:bg-[var(--accent)]'
                    }`}
                  >
                    {z}%
                  </button>
                ))}
              </div>

              <div className="flex items-center gap-1 pl-2 shrink-0">
                <button type="button" onClick={onToggleFocusMode} className="flex h-7 items-center gap-1.5 rounded px-2.5 hover:bg-[var(--accent)] cursor-pointer">
                  <Maximize2 className="h-3.5 w-3.5 text-[var(--primary)]" />
                  <span>Full Screen Focus</span>
                </button>
              </div>
            </>
          )}
        </div>
      )}
    </div>
  );
}
