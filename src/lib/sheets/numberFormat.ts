import { CellData, NumberFormat } from '@/lib/types';

// Excel serial date epoch: Dec 30, 1899
const EXCEL_EPOCH_MS = Date.UTC(1899, 11, 30);
const MS_PER_DAY = 86400000;

export function dateToExcelSerial(d: Date): number {
  const utc = Date.UTC(d.getFullYear(), d.getMonth(), d.getDate(), d.getHours(), d.getMinutes(), d.getSeconds());
  return (utc - EXCEL_EPOCH_MS) / MS_PER_DAY;
}

export function excelSerialToDate(serial: number): Date {
  const ms = EXCEL_EPOCH_MS + serial * MS_PER_DAY;
  const d = new Date(ms);
  return new Date(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate(), d.getUTCHours(), d.getUTCMinutes(), d.getUTCSeconds());
}

export function parseDateLike(val: string | number): Date | null {
  if (typeof val === 'number' && Number.isFinite(val) && val > 1000 && val < 2958465) {
    return excelSerialToDate(val);
  }
  const s = String(val).trim();
  if (!s) return null;
  if (/^\d{4}-\d{1,2}-\d{1,2}/.test(s) || /^\d{1,2}\/\d{1,2}\/\d{2,4}/.test(s)) {
    const parsed = new Date(s);
    if (!Number.isNaN(parsed.getTime())) return parsed;
  }
  return null;
}

function toFraction(num: number, maxDenom = 64): string {
  const sign = num < 0 ? '-' : '';
  const abs = Math.abs(num);
  const whole = Math.floor(abs);
  const frac = abs - whole;
  if (frac < 1e-6) return `${sign}${whole}`;

  let bestNum = 1;
  let bestDen = 1;
  let bestErr = Math.abs(frac - 1);
  for (let d = 1; d <= maxDenom; d++) {
    const n = Math.round(frac * d);
    const err = Math.abs(frac - n / d);
    if (err < bestErr) {
      bestErr = err;
      bestNum = n;
      bestDen = d;
    }
  }
  if (bestNum === 0) return `${sign}${whole}`;
  if (bestNum === bestDen) return `${sign}${whole + 1}`;
  return whole > 0 ? `${sign}${whole} ${bestNum}/${bestDen}` : `${sign}${bestNum}/${bestDen}`;
}

export function formatNumberWithPattern(num: number, pattern: string, currencySymbol = '$'): string {
  const clean = pattern.trim();
  if (!clean || clean.toLowerCase() === 'general') {
    return Number.isInteger(num) ? String(num) : String(Math.round(num * 1e10) / 1e10);
  }
  if (clean.includes('%')) {
    const decPart = clean.split('.')[1];
    const dec = decPart ? (decPart.match(/0|#/g) || []).length : 0;
    return `${(num * 100).toFixed(dec)}%`;
  }
  if (clean.toUpperCase().includes('E+')) {
    return num.toExponential(2).toUpperCase();
  }
  const hasComma = clean.includes(',');
  const hasCurrency = /[$€£₹¥]/.test(clean);
  const symbolMatch = clean.match(/[$€£₹¥]/);
  const sym = symbolMatch ? symbolMatch[0] : currencySymbol;
  const decMatch = clean.match(/\.([0#]+)/);
  const dec = decMatch ? decMatch[1].length : 0;

  const formatted = Math.abs(num).toLocaleString('en-US', {
    useGrouping: hasComma,
    minimumFractionDigits: dec,
    maximumFractionDigits: dec,
  });
  const sign = num < 0 ? '-' : '';
  return hasCurrency ? `${sign}${sym}${formatted}` : `${sign}${formatted}`;
}

/**
 * Formats a raw evaluated value according to the cell's Excel number format settings.
 */
export function formatCellValue(evaluatedValue: string, cell?: Partial<CellData>): string {
  if (evaluatedValue === undefined || evaluatedValue === null) return '';
  const trimmed = String(evaluatedValue).trim();
  if (trimmed === '') return '';

  // Propagate Excel error strings untouched
  if (/^#(DIV\/0!|VALUE!|REF!|NAME\?|NUM!|N\/A|CIRC!|ERR)$/i.test(trimmed)) {
    return trimmed.toUpperCase();
  }

  const fmt: NumberFormat = cell?.format || 'general';
  if (fmt === 'text') return String(evaluatedValue);

  const sym = cell?.currencySymbol || '$';
  const explicitDec = typeof cell?.decimalPlaces === 'number' ? Math.max(0, Math.min(10, cell.decimalPlaces)) : undefined;

  // Date & Time formats
  if (fmt === 'short_date' || fmt === 'long_date' || fmt === 'time' || fmt === 'datetime') {
    const numMaybe = Number(trimmed);
    const d = Number.isFinite(numMaybe) ? parseDateLike(numMaybe) : parseDateLike(trimmed);
    if (!d) return String(evaluatedValue);
    if (fmt === 'short_date') {
      return d.toLocaleDateString('en-US', { month: 'numeric', day: 'numeric', year: 'numeric' });
    }
    if (fmt === 'long_date') {
      return d.toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' });
    }
    if (fmt === 'time') {
      return d.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit', second: '2-digit' });
    }
    return `${d.toLocaleDateString('en-US')} ${d.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' })}`;
  }

  // Parse numeric representation (strip trailing % or leading currency if user typed "$120" or "91.6%")
  let numericStr = trimmed;
  let isPercentLiteral = false;
  if (numericStr.endsWith('%')) {
    numericStr = numericStr.slice(0, -1).trim();
    isPercentLiteral = true;
  }
  numericStr = numericStr.replace(/^([$€£₹¥])\s*/, '').replace(/,/g, '');

  const num = Number(numericStr);
  if (!Number.isFinite(num) || numericStr === '') {
    return String(evaluatedValue);
  }

  const effectiveNum = isPercentLiteral && fmt !== 'general' ? num / 100 : num;

  if (fmt === 'custom' && cell?.customFormat) {
    return formatNumberWithPattern(effectiveNum, cell.customFormat, sym);
  }

  switch (fmt) {
    case 'general': {
      if (isPercentLiteral) return trimmed;
      if (explicitDec !== undefined) {
        return effectiveNum.toLocaleString('en-US', {
          minimumFractionDigits: explicitDec,
          maximumFractionDigits: explicitDec,
        });
      }
      if (Number.isInteger(effectiveNum)) {
        return String(effectiveNum);
      }
      // Match Excel general display precision up to 10 significant digits
      const rounded = Math.round(effectiveNum * 1e9) / 1e9;
      return String(rounded);
    }
    case 'number': {
      const dec = explicitDec ?? 0;
      return effectiveNum.toLocaleString('en-US', {
        minimumFractionDigits: dec,
        maximumFractionDigits: dec,
      });
    }
    case 'number2': {
      const dec = explicitDec ?? 2;
      return effectiveNum.toLocaleString('en-US', {
        minimumFractionDigits: dec,
        maximumFractionDigits: dec,
      });
    }
    case 'currency': {
      const dec = explicitDec ?? 0;
      const sign = effectiveNum < 0 ? '-' : '';
      return `${sign}${sym}${Math.abs(effectiveNum).toLocaleString('en-US', {
        minimumFractionDigits: dec,
        maximumFractionDigits: dec,
      })}`;
    }
    case 'currency2': {
      const dec = explicitDec ?? 2;
      const sign = effectiveNum < 0 ? '-' : '';
      return `${sign}${sym}${Math.abs(effectiveNum).toLocaleString('en-US', {
        minimumFractionDigits: dec,
        maximumFractionDigits: dec,
      })}`;
    }
    case 'accounting': {
      const dec = explicitDec ?? 2;
      if (Math.abs(effectiveNum) < 1e-12) return `${sym}  -  `;
      const absFormatted = Math.abs(effectiveNum).toLocaleString('en-US', {
        minimumFractionDigits: dec,
        maximumFractionDigits: dec,
      });
      return effectiveNum < 0 ? `${sym} (${absFormatted})` : `${sym} ${absFormatted}`;
    }
    case 'percent': {
      const dec = explicitDec ?? 1;
      return `${(effectiveNum * 100).toFixed(dec)}%`;
    }
    case 'percent2': {
      const dec = explicitDec ?? 2;
      return `${(effectiveNum * 100).toFixed(dec)}%`;
    }
    case 'scientific': {
      const dec = explicitDec ?? 2;
      return effectiveNum.toExponential(dec).toUpperCase();
    }
    case 'fraction': {
      return toFraction(effectiveNum);
    }
    default:
      return String(evaluatedValue);
  }
}

export function isNumericValue(val: string): boolean {
  if (!val) return false;
  const s = val.trim().replace(/^([$€£₹¥])\s*/, '').replace(/,(\d{3})/g, '$1').replace(/%$/, '');
  return s !== '' && Number.isFinite(Number(s));
}

export function extractNumericValue(val: string): number | null {
  if (!val) return null;
  const trimmed = val.trim();
  const isPct = trimmed.endsWith('%');
  const clean = trimmed.replace(/^([$€£₹¥])\s*/, '').replace(/,/g, '').replace(/%$/, '').trim();
  if (!clean) return null;
  const n = Number(clean);
  if (!Number.isFinite(n)) return null;
  return isPct ? n / 100 : n;
}

