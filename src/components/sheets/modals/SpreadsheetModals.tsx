'use client';

import React, { useMemo, useState } from 'react';
import { CellData, ConditionalFormat, NumberFormat, SheetData, SheetVersionSnapshot } from '@/lib/types';
import { FORMULA_CATALOG, FormulaCatalogItem } from '@/lib/sheets/formulaEngine';
import { colIndexToLetter } from '@/lib/sheets/cellUtils';
import { X, Search, FunctionSquare, Plus, Trash2, History, RotateCcw } from 'lucide-react';

// 1. Insert Function (fx) Modal
export function InsertFunctionModal({
  isOpen,
  onClose,
  onInsert,
}: {
  isOpen: boolean;
  onClose: () => void;
  onInsert: (fnName: string) => void;
}) {
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState<string>('All');
  const [selected, setSelected] = useState<FormulaCatalogItem>(FORMULA_CATALOG[0]);

  const categories = ['All', 'Math & Trig', 'Statistical', 'Logical', 'Lookup & Reference', 'Text', 'Date & Time', 'Financial', 'Information'];

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return FORMULA_CATALOG.filter((f) => {
      if (category !== 'All' && f.category !== category) return false;
      if (!q) return true;
      return f.name.toLowerCase().includes(q) || f.description.toLowerCase().includes(q);
    });
  }, [query, category]);

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4" onClick={onClose}>
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-xl rounded-2xl border border-[var(--border)] bg-[var(--surface)] shadow-2xl overflow-hidden text-xs text-[var(--text)]"
      >
        <div className="flex items-center justify-between border-b border-[var(--border)] px-4 py-3">
          <div className="flex items-center gap-2 font-semibold text-sm">
            <FunctionSquare className="h-4 w-4 text-[var(--primary)]" />
            <span>Insert Function ({FORMULA_CATALOG.length} Excel Functions)</span>
          </div>
          <button onClick={onClose} className="rounded p-1 hover:bg-[var(--accent)] cursor-pointer"><X className="h-4 w-4" /></button>
        </div>

        <div className="p-4 space-y-3">
          <div className="flex gap-2">
            <div className="relative flex-1">
              <Search className="absolute left-2.5 top-2 h-3.5 w-3.5 text-[var(--text-muted)]" />
              <input
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search function (e.g. VLOOKUP, SUMIFS, PMT, XLOOKUP)..."
                className="w-full rounded-lg border border-[var(--border)] bg-[var(--background)] pl-8 pr-3 py-1.5 text-xs outline-none focus:border-[var(--primary)]"
              />
            </div>
            <select
              value={category}
              onChange={(e) => setCategory(e.target.value)}
              className="rounded-lg border border-[var(--border)] bg-[var(--background)] px-2.5 py-1.5 text-xs outline-none"
            >
              {categories.map((c) => <option key={c} value={c}>{c}</option>)}
            </select>
          </div>

          <div className="h-56 overflow-y-auto rounded-lg border border-[var(--border)] divide-y divide-[var(--border-subtle)]">
            {filtered.map((fn) => (
              <button
                key={fn.name}
                type="button"
                onClick={() => setSelected(fn)}
                onDoubleClick={() => { onInsert(fn.name); onClose(); }}
                className={`flex w-full items-center justify-between px-3 py-2 text-left cursor-pointer ${
                  selected.name === fn.name ? 'bg-[var(--primary-light)] text-[var(--primary)]' : 'hover:bg-[var(--accent)]'
                }`}
              >
                <div>
                  <span className="font-mono font-bold">{fn.name}</span>
                  <span className="ml-2 text-[11px] text-[var(--text-muted)]">{fn.syntax}</span>
                </div>
                <span className="text-[10px] rounded bg-[var(--surface-elevated)] border border-[var(--border)] px-1.5 py-0.5">{fn.category}</span>
              </button>
            ))}
          </div>

          <div className="rounded-lg border border-[var(--border)] bg-[var(--surface-elevated)] p-3 space-y-1">
            <div className="font-mono font-bold text-[var(--primary)]">{selected.syntax}</div>
            <div className="text-[var(--text-muted)]">{selected.description}</div>
          </div>

          <div className="flex justify-end gap-2 pt-1">
            <button onClick={onClose} className="rounded-lg border border-[var(--border)] px-3 py-1.5 hover:bg-[var(--accent)] cursor-pointer">Cancel</button>
            <button
              onClick={() => { onInsert(selected.name); onClose(); }}
              className="rounded-lg bg-[var(--primary)] px-4 py-1.5 font-semibold text-white hover:opacity-90 cursor-pointer"
            >
              Insert ={selected.name}(...)
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

// 2. Format Cells Dialog
export function FormatCellsModal({
  isOpen,
  onClose,
  currentCell,
  onApply,
}: {
  isOpen: boolean;
  onClose: () => void;
  currentCell?: CellData;
  onApply: (patch: Partial<CellData>) => void;
}) {
  const [format, setFormat] = useState<NumberFormat>(currentCell?.format || 'general');
  const [decimals, setDecimals] = useState<number>(currentCell?.decimalPlaces ?? 2);
  const [currencySymbol, setCurrencySymbol] = useState(currentCell?.currencySymbol || '$');
  const [customFormat, setCustomFormat] = useState(currentCell?.customFormat || '#,##0.00');
  const [align, setAlign] = useState<CellData['align']>(currentCell?.align || 'left');
  const [vAlign, setVAlign] = useState<CellData['verticalAlign']>(currentCell?.verticalAlign || 'middle');
  const [wrapText, setWrapText] = useState(Boolean(currentCell?.wrapText));
  const [locked, setLocked] = useState(currentCell?.locked !== false);

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4" onClick={onClose}>
      <div onClick={(e) => e.stopPropagation()} className="w-full max-w-md rounded-2xl border border-[var(--border)] bg-[var(--surface)] shadow-2xl overflow-hidden text-xs text-[var(--text)]">
        <div className="flex items-center justify-between border-b border-[var(--border)] px-4 py-3 font-semibold text-sm">
          <span>Format Cells</span>
          <button onClick={onClose} className="rounded p-1 hover:bg-[var(--accent)] cursor-pointer"><X className="h-4 w-4" /></button>
        </div>

        <div className="p-4 space-y-4">
          <div className="space-y-2">
            <label className="font-semibold text-[11px] uppercase tracking-wider text-[var(--text-muted)]">Number Category</label>
            <select value={format} onChange={(e) => setFormat(e.target.value as NumberFormat)} className="w-full rounded-lg border border-[var(--border)] bg-[var(--background)] px-2.5 py-1.5">
              <option value="general">General</option>
              <option value="number">Number (1,234)</option>
              <option value="number2">Number (1,234.00)</option>
              <option value="currency">Currency (Integer)</option>
              <option value="currency2">Currency (2 Decimals)</option>
              <option value="accounting">Accounting</option>
              <option value="percent">Percentage (0.0%)</option>
              <option value="percent2">Percentage (0.00%)</option>
              <option value="short_date">Short Date</option>
              <option value="long_date">Long Date</option>
              <option value="time">Time</option>
              <option value="datetime">Date & Time</option>
              <option value="fraction">Fraction</option>
              <option value="scientific">Scientific</option>
              <option value="text">Text (@)</option>
              <option value="custom">Custom Pattern</option>
            </select>
            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="block text-[11px] text-[var(--text-muted)] mb-1">Decimal Places</label>
                <input type="number" min={0} max={10} value={decimals} onChange={(e) => setDecimals(Number(e.target.value))} className="w-full rounded border border-[var(--border)] bg-[var(--background)] px-2 py-1" />
              </div>
              <div>
                <label className="block text-[11px] text-[var(--text-muted)] mb-1">Currency Symbol</label>
                <select value={currencySymbol} onChange={(e) => setCurrencySymbol(e.target.value)} className="w-full rounded border border-[var(--border)] bg-[var(--background)] px-2 py-1">
                  <option value="$">$ USD</option>
                  <option value="€">€ EUR</option>
                  <option value="£">£ GBP</option>
                  <option value="₹">₹ INR</option>
                  <option value="¥">¥ JPY</option>
                </select>
              </div>
            </div>
            {format === 'custom' && (
              <input type="text" value={customFormat} onChange={(e) => setCustomFormat(e.target.value)} placeholder="#,##0.00" className="w-full rounded border border-[var(--border)] bg-[var(--background)] px-2 py-1 font-mono" />
            )}
          </div>

          <div className="space-y-2 border-t border-[var(--border)] pt-3">
            <label className="font-semibold text-[11px] uppercase tracking-wider text-[var(--text-muted)]">Alignment & Protection</label>
            <div className="grid grid-cols-2 gap-2">
              <select value={align} onChange={(e) => setAlign(e.target.value as CellData['align'])} className="rounded border border-[var(--border)] bg-[var(--background)] px-2 py-1">
                <option value="left">Horizontal: Left</option>
                <option value="center">Horizontal: Center</option>
                <option value="right">Horizontal: Right</option>
              </select>
              <select value={vAlign} onChange={(e) => setVAlign(e.target.value as CellData['verticalAlign'])} className="rounded border border-[var(--border)] bg-[var(--background)] px-2 py-1">
                <option value="top">Vertical: Top</option>
                <option value="middle">Vertical: Middle</option>
                <option value="bottom">Vertical: Bottom</option>
              </select>
            </div>
            <div className="flex items-center gap-4 pt-1">
              <label className="flex items-center gap-1.5 cursor-pointer">
                <input type="checkbox" checked={wrapText} onChange={(e) => setWrapText(e.target.checked)} className="accent-[var(--primary)]" />
                <span>Wrap Text</span>
              </label>
              <label className="flex items-center gap-1.5 cursor-pointer">
                <input type="checkbox" checked={locked} onChange={(e) => setLocked(e.target.checked)} className="accent-[var(--primary)]" />
                <span>Locked (when sheet protected)</span>
              </label>
            </div>
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <button onClick={onClose} className="rounded-lg border border-[var(--border)] px-3 py-1.5 hover:bg-[var(--accent)] cursor-pointer">Cancel</button>
            <button
              onClick={() => {
                onApply({ format, decimalPlaces: decimals, currencySymbol, customFormat, align, verticalAlign: vAlign, wrapText, locked });
                onClose();
              }}
              className="rounded-lg bg-[var(--primary)] px-4 py-1.5 font-semibold text-white hover:opacity-90 cursor-pointer"
            >
              Apply Format
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

// 3. Find & Replace Modal
export function FindReplaceModal({
  isOpen,
  onClose,
  onFindNext,
  onReplaceCurrent,
  onReplaceAll,
  statusMsg,
}: {
  isOpen: boolean;
  onClose: () => void;
  onFindNext: (q: string, matchCase: boolean) => void;
  onReplaceCurrent: (q: string, rep: string, matchCase: boolean) => void;
  onReplaceAll: (q: string, rep: string, matchCase: boolean) => void;
  statusMsg: string;
}) {
  const [query, setQuery] = useState('');
  const [replace, setReplace] = useState('');
  const [matchCase, setMatchCase] = useState(false);

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/35 p-4" onClick={onClose}>
      <div onClick={(e) => e.stopPropagation()} className="w-full max-w-md rounded-2xl border border-[var(--border)] bg-[var(--surface)] shadow-2xl overflow-hidden text-xs text-[var(--text)]">
        <div className="flex items-center justify-between border-b border-[var(--border)] px-4 py-3 font-semibold text-sm">
          <span>Find & Replace in Sheet</span>
          <button onClick={onClose} className="rounded p-1 hover:bg-[var(--accent)] cursor-pointer"><X className="h-4 w-4" /></button>
        </div>
        <div className="p-4 space-y-3">
          <div>
            <label className="block text-[11px] text-[var(--text-muted)] mb-1">Find what</label>
            <input type="text" value={query} onChange={(e) => setQuery(e.target.value)} className="w-full rounded-lg border border-[var(--border)] bg-[var(--background)] px-3 py-1.5 outline-none focus:border-[var(--primary)]" />
          </div>
          <div>
            <label className="block text-[11px] text-[var(--text-muted)] mb-1">Replace with</label>
            <input type="text" value={replace} onChange={(e) => setReplace(e.target.value)} className="w-full rounded-lg border border-[var(--border)] bg-[var(--background)] px-3 py-1.5 outline-none focus:border-[var(--primary)]" />
          </div>
          <label className="flex items-center gap-1.5 cursor-pointer">
            <input type="checkbox" checked={matchCase} onChange={(e) => setMatchCase(e.target.checked)} className="accent-[var(--primary)]" />
            <span>Match case</span>
          </label>
          {statusMsg && <div className="text-[11px] font-medium text-[var(--primary)]">{statusMsg}</div>}
          <div className="flex justify-end gap-2 pt-2">
            <button onClick={() => onFindNext(query, matchCase)} className="rounded-lg border border-[var(--border)] px-3 py-1.5 hover:bg-[var(--accent)] cursor-pointer">Find Next</button>
            <button onClick={() => onReplaceCurrent(query, replace, matchCase)} className="rounded-lg border border-[var(--border)] px-3 py-1.5 hover:bg-[var(--accent)] cursor-pointer">Replace</button>
            <button onClick={() => onReplaceAll(query, replace, matchCase)} className="rounded-lg bg-[var(--primary)] px-3 py-1.5 font-semibold text-white hover:opacity-90 cursor-pointer">Replace All</button>
          </div>
        </div>
      </div>
    </div>
  );
}

// 4. Conditional Formatting Modal
export function ConditionalFormatModal({
  isOpen,
  onClose,
  selectionRef,
  rules,
  onAddRule,
  onDeleteRule,
}: {
  isOpen: boolean;
  onClose: () => void;
  selectionRef: string;
  rules: ConditionalFormat[];
  onAddRule: (rule: ConditionalFormat) => void;
  onDeleteRule: (id: string) => void;
}) {
  const [range, setRange] = useState(selectionRef);
  const [type, setType] = useState<ConditionalFormat['type']>('cell_value');
  const [operator, setOperator] = useState<ConditionalFormat['operator']>('gt');
  const [value, setValue] = useState('0');
  const [value2, setValue2] = useState('100');
  const [bg, setBg] = useState('#BBF7D0');
  const [color, setColor] = useState('#166534');

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4" onClick={onClose}>
      <div onClick={(e) => e.stopPropagation()} className="w-full max-w-lg rounded-2xl border border-[var(--border)] bg-[var(--surface)] shadow-2xl overflow-hidden text-xs text-[var(--text)]">
        <div className="flex items-center justify-between border-b border-[var(--border)] px-4 py-3 font-semibold text-sm">
          <span>Conditional Formatting Rules</span>
          <button onClick={onClose} className="rounded p-1 hover:bg-[var(--accent)] cursor-pointer"><X className="h-4 w-4" /></button>
        </div>
        <div className="p-4 space-y-4">
          <div className="rounded-lg border border-[var(--border)] bg-[var(--surface-elevated)] p-3 space-y-2.5">
            <div className="font-semibold text-[11px] uppercase tracking-wider text-[var(--text-muted)]">New Rule</div>
            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="block text-[10px] text-[var(--text-muted)] mb-1">Applies To Range</label>
                <input value={range} onChange={(e) => setRange(e.target.value)} className="w-full rounded border border-[var(--border)] bg-[var(--surface)] px-2 py-1 font-mono" />
              </div>
              <div>
                <label className="block text-[10px] text-[var(--text-muted)] mb-1">Rule Type</label>
                <select value={type} onChange={(e) => setType(e.target.value as ConditionalFormat['type'])} className="w-full rounded border border-[var(--border)] bg-[var(--surface)] px-2 py-1">
                  <option value="cell_value">Cell Value Condition</option>
                  <option value="data_bar">Data Bars</option>
                  <option value="color_scale">3-Color Heat Scale</option>
                  <option value="icon_set">Trend Icon Set (▲ ▬ ▼)</option>
                </select>
              </div>
            </div>

            {type === 'cell_value' && (
              <div className="grid grid-cols-3 gap-2">
                <select value={operator} onChange={(e) => setOperator(e.target.value as any)} className="rounded border border-[var(--border)] bg-[var(--surface)] px-2 py-1">
                  <option value="gt">Greater than</option>
                  <option value="lt">Less than</option>
                  <option value="gte">Greater or equal</option>
                  <option value="lte">Less or equal</option>
                  <option value="eq">Equal to</option>
                  <option value="between">Between</option>
                  <option value="contains">Text contains</option>
                </select>
                <input value={value} onChange={(e) => setValue(e.target.value)} placeholder="Value" className="rounded border border-[var(--border)] bg-[var(--surface)] px-2 py-1" />
                {operator === 'between' ? (
                  <input value={value2} onChange={(e) => setValue2(e.target.value)} placeholder="Max" className="rounded border border-[var(--border)] bg-[var(--surface)] px-2 py-1" />
                ) : (
                  <div className="flex items-center gap-1.5">
                    <input type="color" value={bg} onChange={(e) => setBg(e.target.value)} title="Fill" className="h-6 w-8 rounded border border-[var(--border)]" />
                    <input type="color" value={color} onChange={(e) => setColor(e.target.value)} title="Text" className="h-6 w-8 rounded border border-[var(--border)]" />
                  </div>
                )}
              </div>
            )}

            <button
              type="button"
              onClick={() =>
                onAddRule({
                  id: `cf-${Date.now()}`,
                  range: range || selectionRef,
                  type,
                  operator,
                  value,
                  value2,
                  style: type === 'cell_value' ? { bg, color, bold: true } : undefined,
                  dataBarColor: '#10B981',
                })
              }
              className="inline-flex items-center gap-1 rounded-lg bg-[var(--primary)] px-3 py-1.5 font-semibold text-white hover:opacity-90 cursor-pointer"
            >
              <Plus className="h-3.5 w-3.5" /> Add Rule
            </button>
          </div>

          <div className="space-y-1.5 max-h-48 overflow-y-auto">
            {rules.length === 0 ? (
              <div className="text-center py-4 text-[var(--text-muted)]">No active rules on this sheet.</div>
            ) : (
              rules.map((r) => (
                <div key={r.id} className="flex items-center justify-between rounded-lg border border-[var(--border)] px-3 py-2">
                  <div>
                    <span className="font-mono font-semibold text-[var(--primary)]">{r.range}</span>
                    <span className="ml-2 text-[var(--text-muted)]">
                      {r.type === 'cell_value' ? `${r.operator} "${r.value}"` : r.type}
                    </span>
                  </div>
                  <button onClick={() => onDeleteRule(r.id)} className="text-rose-600 hover:bg-rose-50 p-1 rounded cursor-pointer"><Trash2 className="h-3.5 w-3.5" /></button>
                </div>
              ))
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

// 5. Data Validation Modal
export function DataValidationModal({
  isOpen,
  onClose,
  currentCell,
  onApply,
  onClear,
}: {
  isOpen: boolean;
  onClose: () => void;
  currentCell?: CellData;
  onApply: (dv: NonNullable<CellData['dataValidation']>) => void;
  onClear: () => void;
}) {
  const [type, setType] = useState<'list' | 'number' | 'date' | 'text'>(currentCell?.dataValidation?.type || 'list');
  const [listItems, setListItems] = useState((currentCell?.dataValidation?.values || ['Pending', 'Approved', 'Rejected']).join(', '));
  const [min, setMin] = useState(String(currentCell?.dataValidation?.min ?? 0));
  const [max, setMax] = useState(String(currentCell?.dataValidation?.max ?? 1000));

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4" onClick={onClose}>
      <div onClick={(e) => e.stopPropagation()} className="w-full max-w-md rounded-2xl border border-[var(--border)] bg-[var(--surface)] shadow-2xl overflow-hidden text-xs text-[var(--text)]">
        <div className="flex items-center justify-between border-b border-[var(--border)] px-4 py-3 font-semibold text-sm">
          <span>Data Validation</span>
          <button onClick={onClose} className="rounded p-1 hover:bg-[var(--accent)] cursor-pointer"><X className="h-4 w-4" /></button>
        </div>
        <div className="p-4 space-y-3">
          <div>
            <label className="block text-[11px] text-[var(--text-muted)] mb-1">Allow</label>
            <select value={type} onChange={(e) => setType(e.target.value as any)} className="w-full rounded-lg border border-[var(--border)] bg-[var(--background)] px-2.5 py-1.5">
              <option value="list">List (In-cell Dropdown)</option>
              <option value="number">Number Range</option>
              <option value="text">Text Length</option>
            </select>
          </div>
          {type === 'list' ? (
            <div>
              <label className="block text-[11px] text-[var(--text-muted)] mb-1">Comma-separated items</label>
              <input value={listItems} onChange={(e) => setListItems(e.target.value)} className="w-full rounded-lg border border-[var(--border)] bg-[var(--background)] px-2.5 py-1.5" />
            </div>
          ) : (
            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="block text-[11px] text-[var(--text-muted)] mb-1">Minimum</label>
                <input type="number" value={min} onChange={(e) => setMin(e.target.value)} className="w-full rounded border border-[var(--border)] bg-[var(--background)] px-2 py-1.5" />
              </div>
              <div>
                <label className="block text-[11px] text-[var(--text-muted)] mb-1">Maximum</label>
                <input type="number" value={max} onChange={(e) => setMax(e.target.value)} className="w-full rounded border border-[var(--border)] bg-[var(--background)] px-2 py-1.5" />
              </div>
            </div>
          )}
          <div className="flex justify-between pt-2">
            <button onClick={() => { onClear(); onClose(); }} className="rounded-lg border border-rose-300 px-3 py-1.5 text-rose-600 hover:bg-rose-50 cursor-pointer">Clear Validation</button>
            <div className="flex gap-2">
              <button onClick={onClose} className="rounded-lg border border-[var(--border)] px-3 py-1.5 hover:bg-[var(--accent)] cursor-pointer">Cancel</button>
              <button
                onClick={() => {
                  onApply(
                    type === 'list'
                      ? { type: 'list', values: listItems.split(',').map((s) => s.trim()).filter(Boolean) }
                      : { type, min: Number(min), max: Number(max) }
                  );
                  onClose();
                }}
                className="rounded-lg bg-[var(--primary)] px-4 py-1.5 font-semibold text-white hover:opacity-90 cursor-pointer"
              >
                OK
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

// 6. Custom Sort / Remove Duplicates / Text to Columns / Name Manager / Version History Modals
export function CustomSortModal({
  isOpen,
  onClose,
  colCount,
  onSort,
}: {
  isOpen: boolean;
  onClose: () => void;
  colCount: number;
  onSort: (colIdx: number, dir: 'asc' | 'desc', hasHeader: boolean) => void;
}) {
  const [colIdx, setColIdx] = useState(0);
  const [dir, setDir] = useState<'asc' | 'desc'>('asc');
  const [hasHeader, setHasHeader] = useState(true);

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4" onClick={onClose}>
      <div onClick={(e) => e.stopPropagation()} className="w-full max-w-sm rounded-2xl border border-[var(--border)] bg-[var(--surface)] shadow-2xl overflow-hidden text-xs text-[var(--text)]">
        <div className="flex items-center justify-between border-b border-[var(--border)] px-4 py-3 font-semibold text-sm">
          <span>Sort Selection / Table</span>
          <button onClick={onClose} className="rounded p-1 hover:bg-[var(--accent)] cursor-pointer"><X className="h-4 w-4" /></button>
        </div>
        <div className="p-4 space-y-3">
          <div>
            <label className="block text-[11px] text-[var(--text-muted)] mb-1">Sort By Column</label>
            <select value={colIdx} onChange={(e) => setColIdx(Number(e.target.value))} className="w-full rounded-lg border border-[var(--border)] bg-[var(--background)] px-2.5 py-1.5">
              {Array.from({ length: colCount }, (_, i) => (
                <option key={i} value={i}>Column {colIndexToLetter(i)}</option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-[11px] text-[var(--text-muted)] mb-1">Order</label>
            <select value={dir} onChange={(e) => setDir(e.target.value as 'asc' | 'desc')} className="w-full rounded-lg border border-[var(--border)] bg-[var(--background)] px-2.5 py-1.5">
              <option value="asc">A to Z / Smallest to Largest</option>
              <option value="desc">Z to A / Largest to Smallest</option>
            </select>
          </div>
          <label className="flex items-center gap-1.5 cursor-pointer">
            <input type="checkbox" checked={hasHeader} onChange={(e) => setHasHeader(e.target.checked)} className="accent-[var(--primary)]" />
            <span>My data has headers</span>
          </label>
          <div className="flex justify-end gap-2 pt-2">
            <button onClick={onClose} className="rounded-lg border border-[var(--border)] px-3 py-1.5 hover:bg-[var(--accent)] cursor-pointer">Cancel</button>
            <button onClick={() => { onSort(colIdx, dir, hasHeader); onClose(); }} className="rounded-lg bg-[var(--primary)] px-4 py-1.5 font-semibold text-white hover:opacity-90 cursor-pointer">Sort</button>
          </div>
        </div>
      </div>
    </div>
  );
}

export function NameManagerModal({
  isOpen,
  onClose,
  selectionRef,
  namedRanges,
  onSaveName,
  onDeleteName,
}: {
  isOpen: boolean;
  onClose: () => void;
  selectionRef: string;
  namedRanges: Record<string, string>;
  onSaveName: (name: string, ref: string) => void;
  onDeleteName: (name: string) => void;
}) {
  const [name, setName] = useState('');
  const [ref, setRef] = useState(selectionRef);

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4" onClick={onClose}>
      <div onClick={(e) => e.stopPropagation()} className="w-full max-w-md rounded-2xl border border-[var(--border)] bg-[var(--surface)] shadow-2xl overflow-hidden text-xs text-[var(--text)]">
        <div className="flex items-center justify-between border-b border-[var(--border)] px-4 py-3 font-semibold text-sm">
          <span>Name Manager</span>
          <button onClick={onClose} className="rounded p-1 hover:bg-[var(--accent)] cursor-pointer"><X className="h-4 w-4" /></button>
        </div>
        <div className="p-4 space-y-3">
          <div className="flex gap-2">
            <input value={name} onChange={(e) => setName(e.target.value)} placeholder="Name (e.g. TaxRate)" className="flex-1 rounded border border-[var(--border)] bg-[var(--background)] px-2.5 py-1.5" />
            <input value={ref} onChange={(e) => setRef(e.target.value)} placeholder="Range (e.g. B2:E2)" className="w-28 rounded border border-[var(--border)] bg-[var(--background)] px-2 py-1.5 font-mono" />
            <button
              onClick={() => {
                const clean = name.trim().replace(/[^A-Za-z0-9_]/g, '_');
                if (clean && ref.trim()) {
                  onSaveName(clean, ref.trim().toUpperCase());
                  setName('');
                }
              }}
              className="rounded bg-[var(--primary)] px-3 py-1.5 font-semibold text-white cursor-pointer"
            >
              Add
            </button>
          </div>
          <div className="max-h-48 overflow-y-auto divide-y divide-[var(--border-subtle)] rounded border border-[var(--border)]">
            {Object.entries(namedRanges).length === 0 ? (
              <div className="p-4 text-center text-[var(--text-muted)]">No named ranges defined yet.</div>
            ) : (
              Object.entries(namedRanges).map(([n, r]) => (
                <div key={n} className="flex items-center justify-between px-3 py-2">
                  <div>
                    <span className="font-semibold">{n}</span>
                    <span className="ml-2 font-mono text-[var(--text-muted)]">= {r}</span>
                  </div>
                  <button onClick={() => onDeleteName(n)} className="text-rose-600 hover:bg-rose-50 p-1 rounded cursor-pointer"><Trash2 className="h-3.5 w-3.5" /></button>
                </div>
              ))
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

export function SheetVersionHistoryModal({
  isOpen,
  onClose,
  snapshots,
  onCreateSnapshot,
  onRestoreSnapshot,
}: {
  isOpen: boolean;
  onClose: () => void;
  snapshots: SheetVersionSnapshot[];
  onCreateSnapshot: (label: string) => void;
  onRestoreSnapshot: (snap: SheetVersionSnapshot) => void;
}) {
  const [label, setLabel] = useState('');
  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4" onClick={onClose}>
      <div onClick={(e) => e.stopPropagation()} className="w-full max-w-md rounded-2xl border border-[var(--border)] bg-[var(--surface)] shadow-2xl overflow-hidden text-xs text-[var(--text)]">
        <div className="flex items-center justify-between border-b border-[var(--border)] px-4 py-3 font-semibold text-sm">
          <div className="flex items-center gap-2"><History className="h-4 w-4 text-[var(--primary)]" /><span>Workbook Version History</span></div>
          <button onClick={onClose} className="rounded p-1 hover:bg-[var(--accent)] cursor-pointer"><X className="h-4 w-4" /></button>
        </div>
        <div className="p-4 space-y-3">
          <div className="flex gap-2">
            <input value={label} onChange={(e) => setLabel(e.target.value)} placeholder="Snapshot label (optional)..." className="flex-1 rounded-lg border border-[var(--border)] bg-[var(--background)] px-3 py-1.5" />
            <button
              onClick={() => {
                onCreateSnapshot(label.trim() || `Snapshot ${new Date().toLocaleTimeString()}`);
                setLabel('');
              }}
              className="rounded-lg bg-[var(--primary)] px-3 py-1.5 font-semibold text-white cursor-pointer"
            >
              Save Version
            </button>
          </div>
          <div className="max-h-64 overflow-y-auto space-y-2">
            {snapshots.length === 0 ? (
              <div className="text-center py-6 text-[var(--text-muted)]">No saved snapshots yet. Click Save Version to bookmark your workbook.</div>
            ) : (
              snapshots.map((snap) => (
                <div key={snap.id} className="flex items-center justify-between rounded-lg border border-[var(--border)] bg-[var(--surface-elevated)] px-3 py-2">
                  <div>
                    <div className="font-semibold">{snap.label}</div>
                    <div className="text-[10px] text-[var(--text-muted)]">{new Date(snap.timestamp).toLocaleString()} • {snap.sheets.length} sheet(s)</div>
                  </div>
                  <button
                    onClick={() => { onRestoreSnapshot(snap); onClose(); }}
                    className="inline-flex items-center gap-1 rounded border border-[var(--border)] bg-[var(--surface)] px-2.5 py-1 hover:bg-[var(--accent)] text-[var(--primary)] font-medium cursor-pointer"
                  >
                    <RotateCcw className="h-3 w-3" /> Restore
                  </button>
                </div>
              ))
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

export function WorkbookStatsModal({
  isOpen,
  onClose,
  sheets,
}: {
  isOpen: boolean;
  onClose: () => void;
  sheets: SheetData[];
}) {
  if (!isOpen) return null;

  let totalNonEmpty = 0;
  let totalFormulas = 0;
  let totalComments = 0;
  let totalCharts = 0;
  for (const s of sheets) {
    totalCharts += (s.charts || []).length;
    for (const c of Object.values(s.cells)) {
      if (c.value !== undefined && c.value !== '') totalNonEmpty++;
      if (c.value?.startsWith('=')) totalFormulas++;
      if (c.comment) totalComments++;
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4" onClick={onClose}>
      <div onClick={(e) => e.stopPropagation()} className="w-full max-w-sm rounded-2xl border border-[var(--border)] bg-[var(--surface)] shadow-2xl overflow-hidden text-xs text-[var(--text)]">
        <div className="flex items-center justify-between border-b border-[var(--border)] px-4 py-3 font-semibold text-sm">
          <span>Workbook Statistics</span>
          <button onClick={onClose} className="rounded p-1 hover:bg-[var(--accent)] cursor-pointer"><X className="h-4 w-4" /></button>
        </div>
        <div className="p-4 grid grid-cols-2 gap-3">
          <div className="rounded-lg border border-[var(--border)] bg-[var(--surface-elevated)] p-3">
            <div className="text-[10px] text-[var(--text-muted)]">Worksheets</div>
            <div className="text-lg font-bold text-[var(--primary)]">{sheets.length}</div>
          </div>
          <div className="rounded-lg border border-[var(--border)] bg-[var(--surface-elevated)] p-3">
            <div className="text-[10px] text-[var(--text-muted)]">Cells with Data</div>
            <div className="text-lg font-bold text-[var(--primary)]">{totalNonEmpty}</div>
          </div>
          <div className="rounded-lg border border-[var(--border)] bg-[var(--surface-elevated)] p-3">
            <div className="text-[10px] text-[var(--text-muted)]">Active Formulas</div>
            <div className="text-lg font-bold text-[var(--primary)]">{totalFormulas}</div>
          </div>
          <div className="rounded-lg border border-[var(--border)] bg-[var(--surface-elevated)] p-3">
            <div className="text-[10px] text-[var(--text-muted)]">Charts & Notes</div>
            <div className="text-lg font-bold text-[var(--primary)]">{totalCharts} / {totalComments}</div>
          </div>
        </div>
      </div>
    </div>
  );
}

