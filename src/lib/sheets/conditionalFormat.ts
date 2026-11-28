import { CellData, ConditionalFormat, SheetData } from '@/lib/types';
import { expandRangeCoords, parseCoord, parseRange, isCoordInRange } from './cellUtils';
import { extractNumericValue } from './numberFormat';

export interface EvaluatedConditionalStyle {
  bg?: string;
  color?: string;
  bold?: boolean;
  italic?: boolean;
  dataBarPercent?: number; // 0..100
  dataBarColor?: string;
  icon?: 'up' | 'flat' | 'down';
}

function interpolateHexColor(hexA: string, hexB: string, t: number): string {
  const clean = (h: string) => h.replace('#', '');
  const a = clean(hexA);
  const b = clean(hexB);
  const r1 = parseInt(a.slice(0, 2), 16) || 0;
  const g1 = parseInt(a.slice(2, 4), 16) || 0;
  const b1 = parseInt(a.slice(4, 6), 16) || 0;
  const r2 = parseInt(b.slice(0, 2), 16) || 0;
  const g2 = parseInt(b.slice(2, 4), 16) || 0;
  const b2 = parseInt(b.slice(4, 6), 16) || 0;
  const clamp = Math.max(0, Math.min(1, t));
  const r = Math.round(r1 + (r2 - r1) * clamp);
  const g = Math.round(g1 + (g2 - g1) * clamp);
  const bl = Math.round(b1 + (b2 - b1) * clamp);
  return `#${r.toString(16).padStart(2, '0')}${g.toString(16).padStart(2, '0')}${bl.toString(16).padStart(2, '0')}`;
}

export function evaluateConditionalFormattingForCell(
  coordStr: string,
  rawEvaluatedValue: string,
  sheet: SheetData,
  evalCellFn: (c: string) => string
): EvaluatedConditionalStyle | null {
  const rules: ConditionalFormat[] = sheet.conditionalFormats || [];
  if (rules.length === 0) return null;
  const coord = parseCoord(coordStr);
  if (!coord) return null;

  let result: EvaluatedConditionalStyle | null = null;
  const cellNum = extractNumericValue(rawEvaluatedValue);

  for (const rule of rules) {
    const range = parseRange(rule.range);
    if (!range || !isCoordInRange(coord, range)) continue;

    if (rule.type === 'cell_value') {
      const op = rule.operator || 'gt';
      const v1Str = rule.value ?? '';
      const v2Str = rule.value2 ?? '';
      const v1Num = Number(v1Str);
      const v2Num = Number(v2Str);
      let matched = false;

      if (op === 'contains') {
        matched = rawEvaluatedValue.toLowerCase().includes(v1Str.toLowerCase());
      } else if (cellNum !== null && Number.isFinite(v1Num)) {
        if (op === 'gt') matched = cellNum > v1Num;
        else if (op === 'lt') matched = cellNum < v1Num;
        else if (op === 'gte') matched = cellNum >= v1Num;
        else if (op === 'lte') matched = cellNum <= v1Num;
        else if (op === 'eq') matched = cellNum === v1Num;
        else if (op === 'neq') matched = cellNum !== v1Num;
        else if (op === 'between' && Number.isFinite(v2Num)) {
          const lo = Math.min(v1Num, v2Num);
          const hi = Math.max(v1Num, v2Num);
          matched = cellNum >= lo && cellNum <= hi;
        }
      } else if (op === 'eq') {
        matched = rawEvaluatedValue.toLowerCase() === v1Str.toLowerCase();
      } else if (op === 'neq') {
        matched = rawEvaluatedValue.toLowerCase() !== v1Str.toLowerCase();
      }

      if (matched && rule.style) {
        const prev: EvaluatedConditionalStyle = result ?? {};
        result = {
          ...prev,
          bg: rule.style.bg ?? prev.bg,
          color: rule.style.color ?? prev.color,
          bold: rule.style.bold ?? prev.bold,
          italic: rule.style.italic ?? prev.italic,
        };
      }
    } else if (rule.type === 'data_bar' || rule.type === 'color_scale' || rule.type === 'icon_set') {
      if (cellNum === null) continue;
      const coords = expandRangeCoords(range, 2000);
      const nums: number[] = [];
      for (const rc of coords) {
        const val = extractNumericValue(evalCellFn(rc));
        if (val !== null) nums.push(val);
      }
      if (nums.length === 0) continue;
      const minVal = Math.min(...nums);
      const maxVal = Math.max(...nums);
      const span = maxVal - minVal;
      const ratio = span > 0 ? (cellNum - minVal) / span : 0.5;

      if (rule.type === 'data_bar') {
        result = {
          ...(result || {}),
          dataBarPercent: Math.max(4, Math.min(100, Math.round(ratio * 100))),
          dataBarColor: rule.dataBarColor || '#10B981',
        };
      } else if (rule.type === 'color_scale') {
        const low = rule.colorScaleMin || '#FCA5A5';
        const mid = rule.colorScaleMid || '#FEF08A';
        const high = rule.colorScaleMax || '#86EFAC';
        const bg =
          ratio <= 0.5
            ? interpolateHexColor(low, mid, ratio * 2)
            : interpolateHexColor(mid, high, (ratio - 0.5) * 2);
        result = { ...(result || {}), bg, color: '#171C19' };
      } else if (rule.type === 'icon_set') {
        const icon: 'up' | 'flat' | 'down' = ratio >= 0.67 ? 'up' : ratio >= 0.33 ? 'flat' : 'down';
        result = { ...(result || {}), icon };
      }
    }
  }

  return result;
}
