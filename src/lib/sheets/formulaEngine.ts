import { SheetData } from '@/lib/types';
import {
  colIndexToLetter,
  colLetterToIndex,
  parseCoord,
  parseRange,
  formatCoord,
} from './cellUtils';
import { dateToExcelSerial, excelSerialToDate, parseDateLike, extractNumericValue } from './numberFormat';

export interface FormulaCatalogItem {
  name: string;
  category:
    | 'Math & Trig'
    | 'Statistical'
    | 'Logical'
    | 'Lookup & Reference'
    | 'Text'
    | 'Date & Time'
    | 'Financial'
    | 'Information';
  syntax: string;
  description: string;
}

export const FORMULA_CATALOG: FormulaCatalogItem[] = [
  // Math & Trig
  { name: 'SUM', category: 'Math & Trig', syntax: 'SUM(number1, [number2], ...)', description: 'Adds all numbers in a range of cells.' },
  { name: 'SUMIF', category: 'Math & Trig', syntax: 'SUMIF(range, criteria, [sum_range])', description: 'Adds the cells specified by a given condition or criteria.' },
  { name: 'SUMIFS', category: 'Math & Trig', syntax: 'SUMIFS(sum_range, criteria_range1, criteria1, ...)', description: 'Adds the cells specified by multiple criteria.' },
  { name: 'SUMPRODUCT', category: 'Math & Trig', syntax: 'SUMPRODUCT(array1, [array2], ...)', description: 'Returns the sum of the products of corresponding range components.' },
  { name: 'PRODUCT', category: 'Math & Trig', syntax: 'PRODUCT(number1, [number2], ...)', description: 'Multiplies all the numbers given as arguments.' },
  { name: 'ABS', category: 'Math & Trig', syntax: 'ABS(number)', description: 'Returns the absolute value of a number.' },
  { name: 'ROUND', category: 'Math & Trig', syntax: 'ROUND(number, num_digits)', description: 'Rounds a number to a specified number of digits.' },
  { name: 'ROUNDUP', category: 'Math & Trig', syntax: 'ROUNDUP(number, num_digits)', description: 'Rounds a number up, away from zero.' },
  { name: 'ROUNDDOWN', category: 'Math & Trig', syntax: 'ROUNDDOWN(number, num_digits)', description: 'Rounds a number down, toward zero.' },
  { name: 'CEILING', category: 'Math & Trig', syntax: 'CEILING(number, significance)', description: 'Rounds a number up to the nearest integer or multiple.' },
  { name: 'FLOOR', category: 'Math & Trig', syntax: 'FLOOR(number, significance)', description: 'Rounds a number down toward zero to nearest multiple.' },
  { name: 'INT', category: 'Math & Trig', syntax: 'INT(number)', description: 'Rounds a number down to the nearest integer.' },
  { name: 'TRUNC', category: 'Math & Trig', syntax: 'TRUNC(number, [num_digits])', description: 'Truncates a number to an integer by removing the fractional part.' },
  { name: 'MOD', category: 'Math & Trig', syntax: 'MOD(number, divisor)', description: 'Returns the remainder after a number is divided by a divisor.' },
  { name: 'QUOTIENT', category: 'Math & Trig', syntax: 'QUOTIENT(numerator, denominator)', description: 'Returns the integer portion of a division.' },
  { name: 'POWER', category: 'Math & Trig', syntax: 'POWER(number, power)', description: 'Returns the result of a number raised to a power.' },
  { name: 'SQRT', category: 'Math & Trig', syntax: 'SQRT(number)', description: 'Returns a positive square root.' },
  { name: 'EXP', category: 'Math & Trig', syntax: 'EXP(number)', description: 'Returns e raised to the power of a given number.' },
  { name: 'LN', category: 'Math & Trig', syntax: 'LN(number)', description: 'Returns the natural logarithm of a number.' },
  { name: 'LOG', category: 'Math & Trig', syntax: 'LOG(number, [base])', description: 'Returns the logarithm of a number to a specified base.' },
  { name: 'LOG10', category: 'Math & Trig', syntax: 'LOG10(number)', description: 'Returns the base-10 logarithm of a number.' },
  { name: 'PI', category: 'Math & Trig', syntax: 'PI()', description: 'Returns the value of Pi (3.14159265358979).' },
  { name: 'SIN', category: 'Math & Trig', syntax: 'SIN(number)', description: 'Returns the sine of the given angle in radians.' },
  { name: 'COS', category: 'Math & Trig', syntax: 'COS(number)', description: 'Returns the cosine of an angle.' },
  { name: 'TAN', category: 'Math & Trig', syntax: 'TAN(number)', description: 'Returns the tangent of an angle.' },
  { name: 'ASIN', category: 'Math & Trig', syntax: 'ASIN(number)', description: 'Returns the arcsine of a number.' },
  { name: 'ACOS', category: 'Math & Trig', syntax: 'ACOS(number)', description: 'Returns the arccosine of a number.' },
  { name: 'ATAN', category: 'Math & Trig', syntax: 'ATAN(number)', description: 'Returns the arctangent of a number.' },
  { name: 'ATAN2', category: 'Math & Trig', syntax: 'ATAN2(x_num, y_num)', description: 'Returns the arctangent from x- and y-coordinates.' },
  { name: 'DEGREES', category: 'Math & Trig', syntax: 'DEGREES(angle)', description: 'Converts radians into degrees.' },
  { name: 'RADIANS', category: 'Math & Trig', syntax: 'RADIANS(angle)', description: 'Converts degrees into radians.' },
  { name: 'SIGN', category: 'Math & Trig', syntax: 'SIGN(number)', description: 'Returns the sign of a number (1, 0, or -1).' },
  { name: 'RAND', category: 'Math & Trig', syntax: 'RAND()', description: 'Returns a random number between 0 and 1.' },
  { name: 'RANDBETWEEN', category: 'Math & Trig', syntax: 'RANDBETWEEN(bottom, top)', description: 'Returns a random integer between the numbers you specify.' },
  { name: 'FACT', category: 'Math & Trig', syntax: 'FACT(number)', description: 'Returns the factorial of a number.' },
  { name: 'COMBIN', category: 'Math & Trig', syntax: 'COMBIN(number, number_chosen)', description: 'Returns the number of combinations for a given number of items.' },
  { name: 'PERMUT', category: 'Math & Trig', syntax: 'PERMUT(number, number_chosen)', description: 'Returns the number of permutations for a given number of objects.' },
  { name: 'GCD', category: 'Math & Trig', syntax: 'GCD(number1, [number2], ...)', description: 'Returns the greatest common divisor.' },
  { name: 'LCM', category: 'Math & Trig', syntax: 'LCM(number1, [number2], ...)', description: 'Returns the least common multiple.' },
  { name: 'MROUND', category: 'Math & Trig', syntax: 'MROUND(number, multiple)', description: 'Returns a number rounded to the desired multiple.' },
  { name: 'ROMAN', category: 'Math & Trig', syntax: 'ROMAN(number)', description: 'Converts an arabic numeral to roman, as text.' },

  // Statistical
  { name: 'AVERAGE', category: 'Statistical', syntax: 'AVERAGE(number1, [number2], ...)', description: 'Returns the average (arithmetic mean) of the arguments.' },
  { name: 'AVG', category: 'Statistical', syntax: 'AVG(number1, [number2], ...)', description: 'Alias for AVERAGE.' },
  { name: 'AVERAGEIF', category: 'Statistical', syntax: 'AVERAGEIF(range, criteria, [average_range])', description: 'Returns the average of all cells that meet a given criteria.' },
  { name: 'AVERAGEIFS', category: 'Statistical', syntax: 'AVERAGEIFS(average_range, criteria_range1, criteria1, ...)', description: 'Returns the average of cells that meet multiple criteria.' },
  { name: 'COUNT', category: 'Statistical', syntax: 'COUNT(value1, [value2], ...)', description: 'Counts the number of cells that contain numbers.' },
  { name: 'COUNTA', category: 'Statistical', syntax: 'COUNTA(value1, [value2], ...)', description: 'Counts the number of cells that are not empty.' },
  { name: 'COUNTBLANK', category: 'Statistical', syntax: 'COUNTBLANK(range)', description: 'Counts the number of empty cells in a range.' },
  { name: 'COUNTIF', category: 'Statistical', syntax: 'COUNTIF(range, criteria)', description: 'Counts the number of cells within a range that meet the given criteria.' },
  { name: 'COUNTIFS', category: 'Statistical', syntax: 'COUNTIFS(criteria_range1, criteria1, ...)', description: 'Counts cells matching multiple criteria.' },
  { name: 'MIN', category: 'Statistical', syntax: 'MIN(number1, [number2], ...)', description: 'Returns the smallest number in a set of values.' },
  { name: 'MAX', category: 'Statistical', syntax: 'MAX(number1, [number2], ...)', description: 'Returns the largest value in a set of values.' },
  { name: 'MINIFS', category: 'Statistical', syntax: 'MINIFS(min_range, criteria_range1, criteria1, ...)', description: 'Returns the minimum value among cells specified by criteria.' },
  { name: 'MAXIFS', category: 'Statistical', syntax: 'MAXIFS(max_range, criteria_range1, criteria1, ...)', description: 'Returns the maximum value among cells specified by criteria.' },
  { name: 'MEDIAN', category: 'Statistical', syntax: 'MEDIAN(number1, [number2], ...)', description: 'Returns the median of the given numbers.' },
  { name: 'MODE', category: 'Statistical', syntax: 'MODE(number1, [number2], ...)', description: 'Returns the most frequently occurring value.' },
  { name: 'STDEV', category: 'Statistical', syntax: 'STDEV(number1, [number2], ...)', description: 'Estimates standard deviation based on a sample.' },
  { name: 'STDEV.S', category: 'Statistical', syntax: 'STDEV.S(number1, [number2], ...)', description: 'Estimates standard deviation based on a sample.' },
  { name: 'STDEVP', category: 'Statistical', syntax: 'STDEVP(number1, [number2], ...)', description: 'Calculates standard deviation based on the entire population.' },
  { name: 'STDEV.P', category: 'Statistical', syntax: 'STDEV.P(number1, [number2], ...)', description: 'Calculates standard deviation based on the entire population.' },
  { name: 'VAR', category: 'Statistical', syntax: 'VAR(number1, [number2], ...)', description: 'Estimates variance based on a sample.' },
  { name: 'VARP', category: 'Statistical', syntax: 'VARP(number1, [number2], ...)', description: 'Calculates variance based on the entire population.' },
  { name: 'LARGE', category: 'Statistical', syntax: 'LARGE(array, k)', description: 'Returns the k-th largest value in a data set.' },
  { name: 'SMALL', category: 'Statistical', syntax: 'SMALL(array, k)', description: 'Returns the k-th smallest value in a data set.' },
  { name: 'PERCENTILE', category: 'Statistical', syntax: 'PERCENTILE(array, k)', description: 'Returns the k-th percentile of values in a range.' },
  { name: 'QUARTILE', category: 'Statistical', syntax: 'QUARTILE(array, quart)', description: 'Returns the quartile of a data set.' },
  { name: 'RANK', category: 'Statistical', syntax: 'RANK(number, ref, [order])', description: 'Returns the rank of a number in a list of numbers.' },
  { name: 'CORREL', category: 'Statistical', syntax: 'CORREL(array1, array2)', description: 'Returns the correlation coefficient between two data sets.' },
  { name: 'SLOPE', category: 'Statistical', syntax: 'SLOPE(known_y_s, known_x_s)', description: 'Returns the slope of the linear regression line.' },
  { name: 'INTERCEPT', category: 'Statistical', syntax: 'INTERCEPT(known_y_s, known_x_s)', description: 'Calculates the y-intercept of the linear regression line.' },

  // Logical
  { name: 'IF', category: 'Logical', syntax: 'IF(logical_test, value_if_true, [value_if_false])', description: 'Checks whether a condition is met, returning one value if TRUE and another if FALSE.' },
  { name: 'IFS', category: 'Logical', syntax: 'IFS(test1, value1, [test2, value2], ...)', description: 'Checks one or more conditions and returns a value for the first TRUE condition.' },
  { name: 'AND', category: 'Logical', syntax: 'AND(logical1, [logical2], ...)', description: 'Returns TRUE if all of its arguments are TRUE.' },
  { name: 'OR', category: 'Logical', syntax: 'OR(logical1, [logical2], ...)', description: 'Returns TRUE if any argument is TRUE.' },
  { name: 'NOT', category: 'Logical', syntax: 'NOT(logical)', description: 'Reverses the logic of its argument.' },
  { name: 'XOR', category: 'Logical', syntax: 'XOR(logical1, [logical2], ...)', description: 'Returns a logical Exclusive Or of all arguments.' },
  { name: 'IFERROR', category: 'Logical', syntax: 'IFERROR(value, value_if_error)', description: 'Returns a value you specify if a formula evaluates to an error.' },
  { name: 'IFNA', category: 'Logical', syntax: 'IFNA(value, value_if_na)', description: 'Returns value_if_na if the expression resolves to #N/A.' },
  { name: 'SWITCH', category: 'Logical', syntax: 'SWITCH(expression, val1, res1, ..., [default])', description: 'Evaluates an expression against a list of values and returns the matching result.' },
  { name: 'TRUE', category: 'Logical', syntax: 'TRUE()', description: 'Returns the logical value TRUE.' },
  { name: 'FALSE', category: 'Logical', syntax: 'FALSE()', description: 'Returns the logical value FALSE.' },

  // Lookup & Reference
  { name: 'VLOOKUP', category: 'Lookup & Reference', syntax: 'VLOOKUP(lookup_value, table_array, col_index_num, [range_lookup])', description: 'Looks up a value in the leftmost column and returns a value in the same row from a specified column.' },
  { name: 'HLOOKUP', category: 'Lookup & Reference', syntax: 'HLOOKUP(lookup_value, table_array, row_index_num, [range_lookup])', description: 'Looks up a value in the top row and returns a value in the same column.' },
  { name: 'XLOOKUP', category: 'Lookup & Reference', syntax: 'XLOOKUP(lookup_value, lookup_array, return_array, [if_not_found])', description: 'Searches a range or array and returns an item corresponding to the first match.' },
  { name: 'INDEX', category: 'Lookup & Reference', syntax: 'INDEX(array, row_num, [column_num])', description: 'Returns a value or reference of a cell at a particular row and column.' },
  { name: 'MATCH', category: 'Lookup & Reference', syntax: 'MATCH(lookup_value, lookup_array, [match_type])', description: 'Searches for a specified item in a range and returns its relative position.' },
  { name: 'CHOOSE', category: 'Lookup & Reference', syntax: 'CHOOSE(index_num, value1, [value2], ...)', description: 'Chooses a value from a list of values based on index_num.' },
  { name: 'ROW', category: 'Lookup & Reference', syntax: 'ROW([reference])', description: 'Returns the row number of a reference.' },
  { name: 'COLUMN', category: 'Lookup & Reference', syntax: 'COLUMN([reference])', description: 'Returns the column number of a reference.' },
  { name: 'ROWS', category: 'Lookup & Reference', syntax: 'ROWS(array)', description: 'Returns the number of rows in a reference.' },
  { name: 'COLUMNS', category: 'Lookup & Reference', syntax: 'COLUMNS(array)', description: 'Returns the number of columns in a reference.' },
  { name: 'INDIRECT', category: 'Lookup & Reference', syntax: 'INDIRECT(ref_text)', description: 'Returns the reference specified by a text string.' },
  { name: 'OFFSET', category: 'Lookup & Reference', syntax: 'OFFSET(reference, rows, cols)', description: 'Returns a reference offset from a given reference.' },

  // Text
  { name: 'CONCAT', category: 'Text', syntax: 'CONCAT(text1, [text2], ...)', description: 'Combines text from multiple ranges and/or strings.' },
  { name: 'CONCATENATE', category: 'Text', syntax: 'CONCATENATE(text1, [text2], ...)', description: 'Joins several text items into one text item.' },
  { name: 'TEXTJOIN', category: 'Text', syntax: 'TEXTJOIN(delimiter, ignore_empty, text1, ...)', description: 'Combines text with a specified delimiter.' },
  { name: 'LEFT', category: 'Text', syntax: 'LEFT(text, [num_chars])', description: 'Returns the leftmost characters from a text value.' },
  { name: 'RIGHT', category: 'Text', syntax: 'RIGHT(text, [num_chars])', description: 'Returns the rightmost characters from a text value.' },
  { name: 'MID', category: 'Text', syntax: 'MID(text, start_num, num_chars)', description: 'Returns a specific number of characters from a text string.' },
  { name: 'LEN', category: 'Text', syntax: 'LEN(text)', description: 'Returns the number of characters in a text string.' },
  { name: 'LOWER', category: 'Text', syntax: 'LOWER(text)', description: 'Converts text to lowercase.' },
  { name: 'UPPER', category: 'Text', syntax: 'UPPER(text)', description: 'Converts text to uppercase.' },
  { name: 'PROPER', category: 'Text', syntax: 'PROPER(text)', description: 'Capitalizes the first letter in each word of a text value.' },
  { name: 'TRIM', category: 'Text', syntax: 'TRIM(text)', description: 'Removes extra spaces from text.' },
  { name: 'CLEAN', category: 'Text', syntax: 'CLEAN(text)', description: 'Removes all nonprintable characters from text.' },
  { name: 'FIND', category: 'Text', syntax: 'FIND(find_text, within_text, [start_num])', description: 'Finds one text value within another (case-sensitive).' },
  { name: 'SEARCH', category: 'Text', syntax: 'SEARCH(find_text, within_text, [start_num])', description: 'Finds one text value within another (not case-sensitive).' },
  { name: 'SUBSTITUTE', category: 'Text', syntax: 'SUBSTITUTE(text, old_text, new_text, [instance_num])', description: 'Substitutes new text for old text in a text string.' },
  { name: 'REPLACE', category: 'Text', syntax: 'REPLACE(old_text, start_num, num_chars, new_text)', description: 'Replaces characters within text.' },
  { name: 'REPT', category: 'Text', syntax: 'REPT(text, number_times)', description: 'Repeats text a given number of times.' },
  { name: 'TEXT', category: 'Text', syntax: 'TEXT(value, format_text)', description: 'Formats a number and converts it to text.' },
  { name: 'VALUE', category: 'Text', syntax: 'VALUE(text)', description: 'Converts a text argument to a number.' },
  { name: 'EXACT', category: 'Text', syntax: 'EXACT(text1, text2)', description: 'Checks to see if two text values are identical.' },
  { name: 'CHAR', category: 'Text', syntax: 'CHAR(number)', description: 'Returns the character specified by the code number.' },
  { name: 'CODE', category: 'Text', syntax: 'CODE(text)', description: 'Returns a numeric code for the first character in a text string.' },

  // Date & Time
  { name: 'TODAY', category: 'Date & Time', syntax: 'TODAY()', description: 'Returns the serial number of today’s date.' },
  { name: 'NOW', category: 'Date & Time', syntax: 'NOW()', description: 'Returns the serial number of the current date and time.' },
  { name: 'DATE', category: 'Date & Time', syntax: 'DATE(year, month, day)', description: 'Returns the serial number of a particular date.' },
  { name: 'TIME', category: 'Date & Time', syntax: 'TIME(hour, minute, second)', description: 'Returns the serial number of a particular time.' },
  { name: 'YEAR', category: 'Date & Time', syntax: 'YEAR(serial_number)', description: 'Converts a serial number to a year.' },
  { name: 'MONTH', category: 'Date & Time', syntax: 'MONTH(serial_number)', description: 'Converts a serial number to a month (1-12).' },
  { name: 'DAY', category: 'Date & Time', syntax: 'DAY(serial_number)', description: 'Converts a serial number to a day of the month.' },
  { name: 'HOUR', category: 'Date & Time', syntax: 'HOUR(serial_number)', description: 'Converts a serial number to an hour.' },
  { name: 'MINUTE', category: 'Date & Time', syntax: 'MINUTE(serial_number)', description: 'Converts a serial number to a minute.' },
  { name: 'SECOND', category: 'Date & Time', syntax: 'SECOND(serial_number)', description: 'Converts a serial number to a second.' },
  { name: 'WEEKDAY', category: 'Date & Time', syntax: 'WEEKDAY(serial_number, [return_type])', description: 'Converts a serial number to a day of the week.' },
  { name: 'WEEKNUM', category: 'Date & Time', syntax: 'WEEKNUM(serial_number)', description: 'Returns the week number of a specific date.' },
  { name: 'DAYS', category: 'Date & Time', syntax: 'DAYS(end_date, start_date)', description: 'Returns the number of days between two dates.' },
  { name: 'DATEDIF', category: 'Date & Time', syntax: 'DATEDIF(start_date, end_date, unit)', description: 'Calculates days, months, or years between two dates ("Y", "M", "D").' },
  { name: 'EDATE', category: 'Date & Time', syntax: 'EDATE(start_date, months)', description: 'Returns the date that is the indicated number of months before or after.' },
  { name: 'EOMONTH', category: 'Date & Time', syntax: 'EOMONTH(start_date, months)', description: 'Returns the last day of the month before or after a specified number of months.' },
  { name: 'NETWORKDAYS', category: 'Date & Time', syntax: 'NETWORKDAYS(start_date, end_date)', description: 'Returns the number of whole workdays between two dates.' },
  { name: 'DATEVALUE', category: 'Date & Time', syntax: 'DATEVALUE(date_text)', description: 'Converts a date in the form of text to a serial number.' },

  // Financial
  { name: 'PMT', category: 'Financial', syntax: 'PMT(rate, nper, pv, [fv], [type])', description: 'Calculates the payment for a loan based on constant payments and interest rate.' },
  { name: 'FV', category: 'Financial', syntax: 'FV(rate, nper, pmt, [pv], [type])', description: 'Returns the future value of an investment.' },
  { name: 'PV', category: 'Financial', syntax: 'PV(rate, nper, pmt, [fv], [type])', description: 'Returns the present value of an investment.' },
  { name: 'NPV', category: 'Financial', syntax: 'NPV(rate, value1, [value2], ...)', description: 'Calculates the net present value of an investment.' },
  { name: 'IRR', category: 'Financial', syntax: 'IRR(values, [guess])', description: 'Returns the internal rate of return for a series of cash flows.' },
  { name: 'NPER', category: 'Financial', syntax: 'NPER(rate, pmt, pv, [fv], [type])', description: 'Returns the number of periods for an investment.' },
  { name: 'SLN', category: 'Financial', syntax: 'SLN(cost, salvage, life)', description: 'Returns the straight-line depreciation of an asset for one period.' },

  // Information
  { name: 'ISBLANK', category: 'Information', syntax: 'ISBLANK(value)', description: 'Returns TRUE if the value is blank.' },
  { name: 'ISNUMBER', category: 'Information', syntax: 'ISNUMBER(value)', description: 'Returns TRUE if the value is a number.' },
  { name: 'ISTEXT', category: 'Information', syntax: 'ISTEXT(value)', description: 'Returns TRUE if the value is text.' },
  { name: 'ISLOGICAL', category: 'Information', syntax: 'ISLOGICAL(value)', description: 'Returns TRUE if the value is a logical value.' },
  { name: 'ISERROR', category: 'Information', syntax: 'ISERROR(value)', description: 'Returns TRUE if the value is any error value.' },
  { name: 'ISNA', category: 'Information', syntax: 'ISNA(value)', description: 'Returns TRUE if the value is the #N/A error value.' },
  { name: 'ISEVEN', category: 'Information', syntax: 'ISEVEN(number)', description: 'Returns TRUE if number is even.' },
  { name: 'ISODD', category: 'Information', syntax: 'ISODD(number)', description: 'Returns TRUE if number is odd.' },
  { name: 'N', category: 'Information', syntax: 'N(value)', description: 'Returns a value converted to a number.' },
];

type ExcelError = '#DIV/0!' | '#VALUE!' | '#REF!' | '#NAME?' | '#NUM!' | '#N/A' | '#CIRC!';

class FormulaError extends Error {
  code: ExcelError;
  constructor(code: ExcelError) {
    super(code);
    this.code = code;
  }
}

type CellRefVal = {
  kind: 'cell';
  sheetName?: string;
  col: number;
  row: number;
};

type RangeVal = {
  kind: 'range';
  sheetName?: string;
  startCol: number;
  startRow: number;
  endCol: number;
  endRow: number;
};

type EvalValue = number | string | boolean | null | CellRefVal | RangeVal | EvalValue[][];

export interface FormulaContext {
  sheets: SheetData[];
  activeSheetId: string;
  namedRanges?: Record<string, string>;
}

/**
 * Extract all cell/range references referenced by a formula for Auditing & color highlighting.
 */
export function extractCellReferences(formula: string): string[] {
  if (!formula || !formula.startsWith('=')) return [];
  const refs: string[] = [];
  let inQuotes = false;
  let i = 1;
  while (i < formula.length) {
    const ch = formula[i];
    if (ch === '"') {
      inQuotes = !inQuotes;
      i++;
      continue;
    }
    if (inQuotes) {
      i++;
      continue;
    }
    const slice = formula.slice(i);
    const rangeMatch = slice.match(/^(\$?[A-Z]{1,3}\$?\d+(?::\$?[A-Z]{1,3}\$?\d+)?)/i);
    const prev = formula[i - 1] || '';
    if (rangeMatch && !/[A-Za-z0-9_.]/.test(prev) && formula[i + rangeMatch[0].length] !== '(') {
      refs.push(rangeMatch[1].replace(/\$/g, '').toUpperCase());
      i += rangeMatch[0].length;
      continue;
    }
    i++;
  }
  return Array.from(new Set(refs));
}

// Tokenizer
type TokenType = 'NUMBER' | 'STRING' | 'BOOL' | 'REF' | 'IDENT' | 'OP' | 'LPAREN' | 'RPAREN' | 'COMMA' | 'COLON' | 'PERCENT';

interface Token {
  type: TokenType;
  value: string;
}

function tokenize(expr: string): Token[] {
  const tokens: Token[] = [];
  let i = 0;
  const len = expr.length;

  while (i < len) {
    const ch = expr[i];
    if (/\s/.test(ch)) {
      i++;
      continue;
    }

    // String literal "..."
    if (ch === '"') {
      let str = '';
      i++;
      while (i < len) {
        if (expr[i] === '"' && expr[i + 1] === '"') {
          str += '"';
          i += 2;
        } else if (expr[i] === '"') {
          i++;
          break;
        } else {
          str += expr[i++];
        }
      }
      tokens.push({ type: 'STRING', value: str });
      continue;
    }

    // Quoted sheet reference: 'Sheet Name'!A1 or 'Sheet Name'!A1:B10
    if (ch === "'") {
      const m = expr.slice(i).match(/^'([^']+)'!(\$?[A-Z]{1,3}\$?\d+(?::\$?[A-Z]{1,3}\$?\d+)?|\$?[A-Z]{1,3}:\$?[A-Z]{1,3}|\$?\d+:\$?\d+)/i);
      if (m) {
        tokens.push({ type: 'REF', value: `${m[1]}!${m[2]}` });
        i += m[0].length;
        continue;
      }
    }

    // Multi-char operators
    const two = expr.slice(i, i + 2);
    if (two === '<>' || two === '<=' || two === '>=') {
      tokens.push({ type: 'OP', value: two });
      i += 2;
      continue;
    }

    if ('+-*/^&=<>'.includes(ch)) {
      tokens.push({ type: 'OP', value: ch });
      i++;
      continue;
    }
    if (ch === '(') {
      tokens.push({ type: 'LPAREN', value: '(' });
      i++;
      continue;
    }
    if (ch === ')') {
      tokens.push({ type: 'RPAREN', value: ')' });
      i++;
      continue;
    }
    if (ch === ',') {
      tokens.push({ type: 'COMMA', value: ',' });
      i++;
      continue;
    }
    if (ch === ':') {
      tokens.push({ type: 'COLON', value: ':' });
      i++;
      continue;
    }
    if (ch === '%') {
      tokens.push({ type: 'PERCENT', value: '%' });
      i++;
      continue;
    }

    // Numbers
    if (/[0-9]/.test(ch) || (ch === '.' && /[0-9]/.test(expr[i + 1] || ''))) {
      const m = expr.slice(i).match(/^\d+(?:\.\d+)?(?:[eE][+-]?\d+)?/);
      if (m) {
        tokens.push({ type: 'NUMBER', value: m[0] });
        i += m[0].length;
        continue;
      }
    }

    // Sheet!Ref or CellRef or Range or Function/Ident/Bool
    const sheetRefMatch = expr.slice(i).match(/^([A-Za-z0-9_]+)!(\$?[A-Z]{1,3}\$?\d+(?::\$?[A-Z]{1,3}\$?\d+)?|\$?[A-Z]{1,3}:\$?[A-Z]{1,3}|\$?\d+:\$?\d+)/);
    if (sheetRefMatch) {
      tokens.push({ type: 'REF', value: `${sheetRefMatch[1]}!${sheetRefMatch[2]}` });
      i += sheetRefMatch[0].length;
      continue;
    }

    const colRangeMatch = expr.slice(i).match(/^\$?[A-Z]{1,3}:\$?[A-Z]{1,3}(?![A-Za-z0-9_])/i);
    if (colRangeMatch) {
      tokens.push({ type: 'REF', value: colRangeMatch[0] });
      i += colRangeMatch[0].length;
      continue;
    }

    const rowRangeMatch = expr.slice(i).match(/^\$?\d+:\$?\d+(?![A-Za-z0-9_])/);
    if (rowRangeMatch) {
      tokens.push({ type: 'REF', value: rowRangeMatch[0] });
      i += rowRangeMatch[0].length;
      continue;
    }

    const refMatch = expr.slice(i).match(/^\$?[A-Z]{1,3}\$?\d+(?::\$?[A-Z]{1,3}\$?\d+)?(?![A-Za-z0-9_(])/i);
    if (refMatch) {
      tokens.push({ type: 'REF', value: refMatch[0] });
      i += refMatch[0].length;
      continue;
    }

    const identMatch = expr.slice(i).match(/^[A-Za-z_][A-Za-z0-9_.]*/);
    if (identMatch) {
      const up = identMatch[0].toUpperCase();
      if (up === 'TRUE' || up === 'FALSE') {
        tokens.push({ type: 'BOOL', value: up });
      } else {
        tokens.push({ type: 'IDENT', value: up });
      }
      i += identMatch[0].length;
      continue;
    }

    throw new FormulaError('#VALUE!');
  }

  return tokens;
}

function toNum(v: EvalValue): number {
  if (typeof v === 'number') return v;
  if (typeof v === 'boolean') return v ? 1 : 0;
  if (v === null || v === '') return 0;
  if (typeof v === 'string') {
    if (v.startsWith('#')) throw new FormulaError(v as ExcelError);
    const parsed = extractNumericValue(v);
    if (parsed !== null) return parsed;
    const d = parseDateLike(v);
    if (d) return dateToExcelSerial(d);
    throw new FormulaError('#VALUE!');
  }
  throw new FormulaError('#VALUE!');
}

function toStr(v: EvalValue): string {
  if (v === null || v === undefined) return '';
  if (typeof v === 'boolean') return v ? 'TRUE' : 'FALSE';
  if (typeof v === 'number') return String(v);
  if (typeof v === 'string') {
    if (v.startsWith('#')) throw new FormulaError(v as ExcelError);
    return v;
  }
  return '';
}

function toBool(v: EvalValue): boolean {
  if (typeof v === 'boolean') return v;
  if (typeof v === 'number') return v !== 0;
  if (typeof v === 'string') {
    if (v.startsWith('#')) throw new FormulaError(v as ExcelError);
    if (v.toUpperCase() === 'TRUE') return true;
    if (v.toUpperCase() === 'FALSE') return false;
    throw new FormulaError('#VALUE!');
  }
  return false;
}

function matchesExcelCriteria(val: EvalValue, criteriaRaw: EvalValue): boolean {
  const crit = criteriaRaw === null ? '' : String(criteriaRaw);
  const opMatch = crit.match(/^(<>|<=|>=|<|>|=)(.*)$/);
  if (opMatch) {
    const op = opMatch[1];
    const rhsStr = opMatch[2].trim();
    const rhsNum = extractNumericValue(rhsStr);
    const lhsNum = typeof val === 'number' ? val : typeof val === 'string' ? extractNumericValue(val) : null;

    if (rhsNum !== null && lhsNum !== null) {
      if (op === '>') return lhsNum > rhsNum;
      if (op === '<') return lhsNum < rhsNum;
      if (op === '>=') return lhsNum >= rhsNum;
      if (op === '<=') return lhsNum <= rhsNum;
      if (op === '=') return lhsNum === rhsNum;
      if (op === '<>') return lhsNum !== rhsNum;
    }
    const lhsStr = (val === null ? '' : String(val)).toLowerCase();
    const rLow = rhsStr.toLowerCase();
    if (op === '=') return lhsStr === rLow;
    if (op === '<>') return lhsStr !== rLow;
    if (op === '>') return lhsStr > rLow;
    if (op === '<') return lhsStr < rLow;
    if (op === '>=') return lhsStr >= rLow;
    if (op === '<=') return lhsStr <= rLow;
  }

  // Wildcard matching (* and ?)
  if (crit.includes('*') || crit.includes('?')) {
    const escaped = crit
      .replace(/[.+^${}()|[\]\\]/g, '\\$&')
      .replace(/\*/g, '.*')
      .replace(/\?/g, '.');
    const re = new RegExp(`^${escaped}$`, 'i');
    return re.test(val === null ? '' : String(val));
  }

  const critNum = extractNumericValue(crit);
  const valNum = typeof val === 'number' ? val : typeof val === 'string' ? extractNumericValue(val) : null;
  if (critNum !== null && valNum !== null) return critNum === valNum;
  return (val === null ? '' : String(val)).toLowerCase() === crit.toLowerCase();
}

export function evaluateWorkbook(ctx: FormulaContext): Map<string, string> {
  // Key: `${sheetId}::${coord}` -> evaluated string value
  const cache = new Map<string, string>();
  const visiting = new Set<string>();

  const findSheet = (nameOrId?: string): SheetData | undefined => {
    if (!nameOrId) return ctx.sheets.find((s) => s.id === ctx.activeSheetId) || ctx.sheets[0];
    const target = nameOrId.trim().toLowerCase();
    return (
      ctx.sheets.find((s) => s.id.toLowerCase() === target) ||
      ctx.sheets.find((s) => s.name.toLowerCase() === target)
    );
  };

  const getCellScalar = (sheet: SheetData, coord: string): EvalValue => {
    const key = `${sheet.id}::${coord.toUpperCase()}`;
    const cell = sheet.cells[coord.toUpperCase()];
    if (!cell || cell.value === undefined || cell.value === '') return null;
    const raw = String(cell.value);
    if (!raw.startsWith('=')) {
      const n = extractNumericValue(raw);
      if (n !== null && !raw.trim().endsWith('%')) return n;
      if (/^-?\d+(\.\d+)?%$/.test(raw.trim())) return parseFloat(raw) / 100;
      if (raw.toUpperCase() === 'TRUE') return true;
      if (raw.toUpperCase() === 'FALSE') return false;
      return raw;
    }

    const resStr = evaluateCellFormula(sheet, coord.toUpperCase());
    if (resStr.startsWith('#')) throw new FormulaError(resStr as ExcelError);
    if (resStr === '') return null;
    if (resStr === 'TRUE') return true;
    if (resStr === 'FALSE') return false;
    const n = Number(resStr);
    if (Number.isFinite(n) && resStr.trim() !== '') return n;
    cache.set(key, resStr);
    return resStr;
  };

  const resolveRefObject = (refStr: string, defaultSheet: SheetData): RangeVal | CellRefVal => {
    let sheetName: string | undefined;
    let body = refStr.trim();
    const bangIdx = body.indexOf('!');
    if (bangIdx !== -1) {
      sheetName = body.slice(0, bangIdx).replace(/^'|'$/g, '');
      body = body.slice(bangIdx + 1);
    }

    // Check Named Ranges
    if (!body.includes(':') && !parseCoord(body)) {
      const named =
        defaultSheet.namedRanges?.[body] ||
        defaultSheet.namedRanges?.[body.toUpperCase()] ||
        ctx.namedRanges?.[body] ||
        ctx.namedRanges?.[body.toUpperCase()];
      if (named) body = named;
    }

    if (body.includes(':')) {
      const parsed = parseRange(body);
      if (!parsed) throw new FormulaError('#REF!');
      return {
        kind: 'range',
        sheetName,
        startCol: parsed.start.col,
        startRow: parsed.start.row,
        endCol: parsed.end.col,
        endRow: parsed.end.row,
      };
    }

    const c = parseCoord(body);
    if (!c) throw new FormulaError('#REF!');
    return {
      kind: 'cell',
      sheetName,
      col: c.col,
      row: c.row,
    };
  };

  // Per-sheet populated index so huge/whole-column ranges (e.g. A:A) skip empty tails cleanly
  const sheetBounds = new Map<string, { maxRow: number; maxCol: number }>();
  for (const s of ctx.sheets) {
    let maxRow = 1;
    let maxCol = 0;
    for (const k of Object.keys(s.cells)) {
      const p = parseCoord(k);
      if (p) {
        if (p.row > maxRow) maxRow = p.row;
        if (p.col > maxCol) maxCol = p.col;
      }
    }
    sheetBounds.set(s.id, { maxRow, maxCol });
  }

  const expandValues = (v: EvalValue, defaultSheet: SheetData, skipStringsInRange = false): EvalValue[] => {
    if (v && typeof v === 'object' && 'kind' in v && v.kind === 'cell') {
      const targetSheet = findSheet(v.sheetName) || defaultSheet;
      return [getCellScalar(targetSheet, formatCoord(v.col, v.row))];
    }
    if (v && typeof v === 'object' && 'kind' in v && v.kind === 'range') {
      const targetSheet = findSheet(v.sheetName) || defaultSheet;
      const bounds = sheetBounds.get(targetSheet.id) || { maxRow: 1, maxCol: 0 };
      const capR = v.endRow > 200 ? Math.max(v.startRow, bounds.maxRow) : v.endRow;
      const capC = v.endCol > 50 ? Math.max(v.startCol, bounds.maxCol) : v.endCol;
      const maxR = Math.min(v.endRow, capR);
      const maxC = Math.min(v.endCol, capC);
      const out: EvalValue[] = [];
      for (let r = v.startRow; r <= maxR; r++) {
        for (let c = v.startCol; c <= maxC; c++) {
          const coord = formatCoord(c, r);
          if (!(coord in targetSheet.cells)) {
            if (!skipStringsInRange) out.push(null);
            continue;
          }
          try {
            const val = getCellScalar(targetSheet, coord);
            if (skipStringsInRange && typeof val === 'string') continue;
            out.push(val);
          } catch (e) {
            if (e instanceof FormulaError) throw e;
          }
        }
      }
      return out;
    }
    if (Array.isArray(v)) {
      return v.flat();
    }
    return [v];
  };

  const rangeToMatrix = (v: EvalValue, defaultSheet: SheetData): EvalValue[][] => {
    if (v && typeof v === 'object' && 'kind' in v && v.kind === 'cell') {
      const targetSheet = findSheet(v.sheetName) || defaultSheet;
      return [[getCellScalar(targetSheet, formatCoord(v.col, v.row))]];
    }
    if (v && typeof v === 'object' && 'kind' in v && v.kind === 'range') {
      const targetSheet = findSheet(v.sheetName) || defaultSheet;
      const bounds = sheetBounds.get(targetSheet.id) || { maxRow: 1, maxCol: 0 };
      const maxR = Math.min(v.endRow, v.endRow > 200 ? Math.max(v.startRow, bounds.maxRow) : v.endRow);
      const maxC = Math.min(v.endCol, v.endCol > 50 ? Math.max(v.startCol, bounds.maxCol) : v.endCol);
      const rows: EvalValue[][] = [];
      for (let r = v.startRow; r <= maxR; r++) {
        const rowVals: EvalValue[] = [];
        for (let c = v.startCol; c <= maxC; c++) {
          rowVals.push(getCellScalar(targetSheet, formatCoord(c, r)));
        }
        rows.push(rowVals);
      }
      return rows;
    }
    if (Array.isArray(v)) return v;
    return [[v]];
  };

  const evalSingleArg = (v: EvalValue, defaultSheet: SheetData): EvalValue => {
    if (v && typeof v === 'object' && 'kind' in v && v.kind === 'cell') {
      const targetSheet = findSheet(v.sheetName) || defaultSheet;
      return getCellScalar(targetSheet, formatCoord(v.col, v.row));
    }
    if (v && typeof v === 'object' && 'kind' in v && v.kind === 'range') {
      const targetSheet = findSheet(v.sheetName) || defaultSheet;
      return getCellScalar(targetSheet, formatCoord(v.startCol, v.startRow));
    }
    return v;
  };

  const callFunction = (name: string, rawArgNodes: (() => EvalValue)[], sheet: SheetData, currentCoord: string): EvalValue => {
    const evalAllArgs = () => rawArgNodes.map((fn) => fn());

    // Short-circuit / error-catching functions first!
    if (name === 'IFERROR') {
      if (rawArgNodes.length < 2) throw new FormulaError('#VALUE!');
      try {
        const res = evalSingleArg(rawArgNodes[0](), sheet);
        if (typeof res === 'string' && res.startsWith('#')) return evalSingleArg(rawArgNodes[1](), sheet);
        return res;
      } catch {
        return evalSingleArg(rawArgNodes[1](), sheet);
      }
    }
    if (name === 'IFNA') {
      if (rawArgNodes.length < 2) throw new FormulaError('#VALUE!');
      try {
        const res = evalSingleArg(rawArgNodes[0](), sheet);
        if (res === '#N/A') return evalSingleArg(rawArgNodes[1](), sheet);
        return res;
      } catch (e) {
        if (e instanceof FormulaError && e.code === '#N/A') return evalSingleArg(rawArgNodes[1](), sheet);
        throw e;
      }
    }
    if (name === 'ISERROR') {
      try {
        const res = evalSingleArg(rawArgNodes[0](), sheet);
        return typeof res === 'string' && /^#(DIV\/0!|VALUE!|REF!|NAME\?|NUM!|N\/A|CIRC!)/.test(res);
      } catch {
        return true;
      }
    }
    if (name === 'ISNA') {
      try {
        const res = evalSingleArg(rawArgNodes[0](), sheet);
        return res === '#N/A';
      } catch (e) {
        return e instanceof FormulaError && e.code === '#N/A';
      }
    }
    if (name === 'IF') {
      if (rawArgNodes.length < 2) throw new FormulaError('#VALUE!');
      const cond = toBool(evalSingleArg(rawArgNodes[0](), sheet));
      if (cond) return evalSingleArg(rawArgNodes[1](), sheet);
      return rawArgNodes[2] ? evalSingleArg(rawArgNodes[2](), sheet) : false;
    }
    if (name === 'IFS') {
      for (let i = 0; i + 1 < rawArgNodes.length; i += 2) {
        if (toBool(evalSingleArg(rawArgNodes[i](), sheet))) {
          return evalSingleArg(rawArgNodes[i + 1](), sheet);
        }
      }
      throw new FormulaError('#N/A');
    }

    const args = evalAllArgs();
    const flatNumbers = (items: EvalValue[], skipText = true): number[] => {
      const nums: number[] = [];
      for (const item of items) {
        const expanded = expandValues(item, sheet, skipText);
        for (const v of expanded) {
          if (typeof v === 'number' && Number.isFinite(v)) nums.push(v);
          else if (!skipText && typeof v === 'boolean') nums.push(v ? 1 : 0);
        }
      }
      return nums;
    };

    switch (name) {
      // Logical
      case 'TRUE': return true;
      case 'FALSE': return false;
      case 'NOT': return !toBool(evalSingleArg(args[0], sheet));
      case 'AND': {
        for (const a of args) {
          for (const v of expandValues(a, sheet)) {
            if (v !== null && !toBool(v)) return false;
          }
        }
        return true;
      }
      case 'OR': {
        for (const a of args) {
          for (const v of expandValues(a, sheet)) {
            if (v !== null && toBool(v)) return true;
          }
        }
        return false;
      }
      case 'XOR': {
        let trues = 0;
        for (const a of args) {
          for (const v of expandValues(a, sheet)) {
            if (v !== null && toBool(v)) trues++;
          }
        }
        return trues % 2 === 1;
      }
      case 'SWITCH': {
        const target = evalSingleArg(args[0], sheet);
        for (let i = 1; i + 1 < args.length; i += 2) {
          if (evalSingleArg(args[i], sheet) === target) return evalSingleArg(args[i + 1], sheet);
        }
        if (args.length % 2 === 0) return evalSingleArg(args[args.length - 1], sheet);
        throw new FormulaError('#N/A');
      }

      // Math & Trig
      case 'SUM': return flatNumbers(args).reduce((a, b) => a + b, 0);
      case 'PRODUCT': {
        const nums = flatNumbers(args);
        return nums.length === 0 ? 0 : nums.reduce((a, b) => a * b, 1);
      }
      case 'SUMPRODUCT': {
        const mats = args.map((a) => expandValues(a, sheet).map((v) => (typeof v === 'number' ? v : 0)));
        if (mats.length === 0) return 0;
        const len = mats[0].length;
        let total = 0;
        for (let i = 0; i < len; i++) {
          let prod = 1;
          for (const arr of mats) {
            if (arr.length !== len) throw new FormulaError('#VALUE!');
            prod *= arr[i] || 0;
          }
          total += prod;
        }
        return total;
      }
      case 'SUMIF': {
        const critRange = expandValues(args[0], sheet);
        const crit = evalSingleArg(args[1], sheet);
        const sumRange = args[2] ? expandValues(args[2], sheet) : critRange;
        let sum = 0;
        for (let i = 0; i < critRange.length; i++) {
          if (matchesExcelCriteria(critRange[i], crit)) {
            const v = sumRange[i];
            if (typeof v === 'number') sum += v;
          }
        }
        return sum;
      }
      case 'SUMIFS': {
        const sumRange = expandValues(args[0], sheet);
        let sum = 0;
        const pairs: { vals: EvalValue[]; crit: EvalValue }[] = [];
        for (let i = 1; i + 1 < args.length; i += 2) {
          pairs.push({ vals: expandValues(args[i], sheet), crit: evalSingleArg(args[i + 1], sheet) });
        }
        for (let r = 0; r < sumRange.length; r++) {
          if (pairs.every((p) => matchesExcelCriteria(p.vals[r] ?? null, p.crit))) {
            const v = sumRange[r];
            if (typeof v === 'number') sum += v;
          }
        }
        return sum;
      }
      case 'ABS': return Math.abs(toNum(evalSingleArg(args[0], sheet)));
      case 'SIGN': return Math.sign(toNum(evalSingleArg(args[0], sheet)));
      case 'INT': return Math.floor(toNum(evalSingleArg(args[0], sheet)));
      case 'TRUNC': {
        const n = toNum(evalSingleArg(args[0], sheet));
        const d = args[1] !== undefined ? toNum(evalSingleArg(args[1], sheet)) : 0;
        const f = Math.pow(10, d);
        return Math.trunc(n * f) / f;
      }
      case 'ROUND': {
        const n = toNum(evalSingleArg(args[0], sheet));
        const d = toNum(evalSingleArg(args[1], sheet));
        const f = Math.pow(10, d);
        return Math.round(n * f) / f;
      }
      case 'ROUNDUP': {
        const n = toNum(evalSingleArg(args[0], sheet));
        const d = toNum(evalSingleArg(args[1], sheet));
        const f = Math.pow(10, d);
        return n >= 0 ? Math.ceil(n * f) / f : Math.floor(n * f) / f;
      }
      case 'ROUNDDOWN': {
        const n = toNum(evalSingleArg(args[0], sheet));
        const d = toNum(evalSingleArg(args[1], sheet));
        const f = Math.pow(10, d);
        return Math.trunc(n * f) / f;
      }
      case 'CEILING': {
        const n = toNum(evalSingleArg(args[0], sheet));
        const sig = args[1] !== undefined ? toNum(evalSingleArg(args[1], sheet)) : 1;
        if (sig === 0) return 0;
        return Math.ceil(n / sig) * sig;
      }
      case 'FLOOR': {
        const n = toNum(evalSingleArg(args[0], sheet));
        const sig = args[1] !== undefined ? toNum(evalSingleArg(args[1], sheet)) : 1;
        if (sig === 0) throw new FormulaError('#DIV/0!');
        return Math.floor(n / sig) * sig;
      }
      case 'MROUND': {
        const n = toNum(evalSingleArg(args[0], sheet));
        const m = toNum(evalSingleArg(args[1], sheet));
        if (m === 0) return 0;
        return Math.round(n / m) * m;
      }
      case 'MOD': {
        const n = toNum(evalSingleArg(args[0], sheet));
        const d = toNum(evalSingleArg(args[1], sheet));
        if (d === 0) throw new FormulaError('#DIV/0!');
        return ((n % d) + d) % d;
      }
      case 'QUOTIENT': {
        const n = toNum(evalSingleArg(args[0], sheet));
        const d = toNum(evalSingleArg(args[1], sheet));
        if (d === 0) throw new FormulaError('#DIV/0!');
        return Math.trunc(n / d);
      }
      case 'POWER': return Math.pow(toNum(evalSingleArg(args[0], sheet)), toNum(evalSingleArg(args[1], sheet)));
      case 'SQRT': {
        const n = toNum(evalSingleArg(args[0], sheet));
        if (n < 0) throw new FormulaError('#NUM!');
        return Math.sqrt(n);
      }
      case 'EXP': return Math.exp(toNum(evalSingleArg(args[0], sheet)));
      case 'LN': {
        const n = toNum(evalSingleArg(args[0], sheet));
        if (n <= 0) throw new FormulaError('#NUM!');
        return Math.log(n);
      }
      case 'LOG': {
        const n = toNum(evalSingleArg(args[0], sheet));
        const base = args[1] !== undefined ? toNum(evalSingleArg(args[1], sheet)) : 10;
        if (n <= 0 || base <= 0 || base === 1) throw new FormulaError('#NUM!');
        return Math.log(n) / Math.log(base);
      }
      case 'LOG10': {
        const n = toNum(evalSingleArg(args[0], sheet));
        if (n <= 0) throw new FormulaError('#NUM!');
        return Math.log10(n);
      }
      case 'PI': return Math.PI;
      case 'SIN': return Math.sin(toNum(evalSingleArg(args[0], sheet)));
      case 'COS': return Math.cos(toNum(evalSingleArg(args[0], sheet)));
      case 'TAN': return Math.tan(toNum(evalSingleArg(args[0], sheet)));
      case 'ASIN': return Math.asin(toNum(evalSingleArg(args[0], sheet)));
      case 'ACOS': return Math.acos(toNum(evalSingleArg(args[0], sheet)));
      case 'ATAN': return Math.atan(toNum(evalSingleArg(args[0], sheet)));
      case 'ATAN2': return Math.atan2(toNum(evalSingleArg(args[1], sheet)), toNum(evalSingleArg(args[0], sheet)));
      case 'DEGREES': return (toNum(evalSingleArg(args[0], sheet)) * 180) / Math.PI;
      case 'RADIANS': return (toNum(evalSingleArg(args[0], sheet)) * Math.PI) / 180;
      case 'RAND': return Math.random();
      case 'RANDBETWEEN': {
        const lo = Math.ceil(toNum(evalSingleArg(args[0], sheet)));
        const hi = Math.floor(toNum(evalSingleArg(args[1], sheet)));
        if (lo > hi) throw new FormulaError('#NUM!');
        return Math.floor(Math.random() * (hi - lo + 1)) + lo;
      }
      case 'FACT': {
        const n = Math.floor(toNum(evalSingleArg(args[0], sheet)));
        if (n < 0 || n > 170) throw new FormulaError('#NUM!');
        let res = 1;
        for (let i = 2; i <= n; i++) res *= i;
        return res;
      }
      case 'COMBIN': {
        const n = Math.floor(toNum(evalSingleArg(args[0], sheet)));
        const k = Math.floor(toNum(evalSingleArg(args[1], sheet)));
        if (n < 0 || k < 0 || k > n) throw new FormulaError('#NUM!');
        let res = 1;
        for (let i = 1; i <= k; i++) res = (res * (n - i + 1)) / i;
        return Math.round(res);
      }
      case 'PERMUT': {
        const n = Math.floor(toNum(evalSingleArg(args[0], sheet)));
        const k = Math.floor(toNum(evalSingleArg(args[1], sheet)));
        if (n < 0 || k < 0 || k > n) throw new FormulaError('#NUM!');
        let res = 1;
        for (let i = 0; i < k; i++) res *= n - i;
        return res;
      }
      case 'GCD': {
        const nums = flatNumbers(args).map((n) => Math.abs(Math.floor(n)));
        const gcd = (a: number, b: number): number => (b === 0 ? a : gcd(b, a % b));
        return nums.reduce((a, b) => gcd(a, b), 0);
      }
      case 'LCM': {
        const nums = flatNumbers(args).map((n) => Math.abs(Math.floor(n)));
        const gcd = (a: number, b: number): number => (b === 0 ? a : gcd(b, a % b));
        return nums.reduce((a, b) => (a === 0 || b === 0 ? 0 : (a * b) / gcd(a, b)), 1);
      }
      case 'ROMAN': {
        let num = Math.floor(toNum(evalSingleArg(args[0], sheet)));
        if (num < 0 || num > 3999) throw new FormulaError('#VALUE!');
        if (num === 0) return '';
        const vals: [number, string][] = [
          [1000, 'M'], [900, 'CM'], [500, 'D'], [400, 'CD'],
          [100, 'C'], [90, 'XC'], [50, 'L'], [40, 'XL'],
          [10, 'X'], [9, 'IX'], [5, 'V'], [4, 'IV'], [1, 'I'],
        ];
        let out = '';
        for (const [v, s] of vals) {
          while (num >= v) { out += s; num -= v; }
        }
        return out;
      }

      // Statistical
      case 'AVERAGE':
      case 'AVG': {
        const nums = flatNumbers(args);
        if (nums.length === 0) throw new FormulaError('#DIV/0!');
        return nums.reduce((a, b) => a + b, 0) / nums.length;
      }
      case 'AVERAGEIF': {
        const critRange = expandValues(args[0], sheet);
        const crit = evalSingleArg(args[1], sheet);
        const avgRange = args[2] ? expandValues(args[2], sheet) : critRange;
        let sum = 0;
        let count = 0;
        for (let i = 0; i < critRange.length; i++) {
          if (matchesExcelCriteria(critRange[i], crit) && typeof avgRange[i] === 'number') {
            sum += avgRange[i] as number;
            count++;
          }
        }
        if (count === 0) throw new FormulaError('#DIV/0!');
        return sum / count;
      }
      case 'AVERAGEIFS': {
        const avgRange = expandValues(args[0], sheet);
        const pairs: { vals: EvalValue[]; crit: EvalValue }[] = [];
        for (let i = 1; i + 1 < args.length; i += 2) {
          pairs.push({ vals: expandValues(args[i], sheet), crit: evalSingleArg(args[i + 1], sheet) });
        }
        let sum = 0;
        let count = 0;
        for (let r = 0; r < avgRange.length; r++) {
          if (pairs.every((p) => matchesExcelCriteria(p.vals[r] ?? null, p.crit)) && typeof avgRange[r] === 'number') {
            sum += avgRange[r] as number;
            count++;
          }
        }
        if (count === 0) throw new FormulaError('#DIV/0!');
        return sum / count;
      }
      case 'COUNT': return flatNumbers(args).length;
      case 'COUNTA': {
        let count = 0;
        for (const a of args) {
          for (const v of expandValues(a, sheet)) {
            if (v !== null && v !== '') count++;
          }
        }
        return count;
      }
      case 'COUNTBLANK': {
        let blanks = 0;
        for (const v of expandValues(args[0], sheet)) {
          if (v === null || v === '') blanks++;
        }
        return blanks;
      }
      case 'COUNTIF': {
        const vals = expandValues(args[0], sheet);
        const crit = evalSingleArg(args[1], sheet);
        return vals.filter((v) => matchesExcelCriteria(v, crit)).length;
      }
      case 'COUNTIFS': {
        const pairs: { vals: EvalValue[]; crit: EvalValue }[] = [];
        for (let i = 0; i + 1 < args.length; i += 2) {
          pairs.push({ vals: expandValues(args[i], sheet), crit: evalSingleArg(args[i + 1], sheet) });
        }
        if (pairs.length === 0) return 0;
        let count = 0;
        for (let r = 0; r < pairs[0].vals.length; r++) {
          if (pairs.every((p) => matchesExcelCriteria(p.vals[r] ?? null, p.crit))) count++;
        }
        return count;
      }
      case 'MIN': {
        const nums = flatNumbers(args);
        return nums.length === 0 ? 0 : Math.min(...nums);
      }
      case 'MAX': {
        const nums = flatNumbers(args);
        return nums.length === 0 ? 0 : Math.max(...nums);
      }
      case 'MINIFS':
      case 'MAXIFS': {
        const targetRange = expandValues(args[0], sheet);
        const pairs: { vals: EvalValue[]; crit: EvalValue }[] = [];
        for (let i = 1; i + 1 < args.length; i += 2) {
          pairs.push({ vals: expandValues(args[i], sheet), crit: evalSingleArg(args[i + 1], sheet) });
        }
        const matched: number[] = [];
        for (let r = 0; r < targetRange.length; r++) {
          if (pairs.every((p) => matchesExcelCriteria(p.vals[r] ?? null, p.crit)) && typeof targetRange[r] === 'number') {
            matched.push(targetRange[r] as number);
          }
        }
        if (matched.length === 0) return 0;
        return name === 'MINIFS' ? Math.min(...matched) : Math.max(...matched);
      }
      case 'MEDIAN': {
        const nums = flatNumbers(args).sort((a, b) => a - b);
        if (nums.length === 0) throw new FormulaError('#NUM!');
        const mid = Math.floor(nums.length / 2);
        return nums.length % 2 !== 0 ? nums[mid] : (nums[mid - 1] + nums[mid]) / 2;
      }
      case 'MODE': {
        const nums = flatNumbers(args);
        if (nums.length === 0) throw new FormulaError('#N/A');
        const freq = new Map<number, number>();
        let best = nums[0];
        let bestCount = 0;
        for (const n of nums) {
          const c = (freq.get(n) || 0) + 1;
          freq.set(n, c);
          if (c > bestCount) { bestCount = c; best = n; }
        }
        if (bestCount <= 1) throw new FormulaError('#N/A');
        return best;
      }
      case 'STDEV':
      case 'STDEV.S':
      case 'VAR':
      case 'VAR.S': {
        const nums = flatNumbers(args);
        if (nums.length < 2) throw new FormulaError('#DIV/0!');
        const mean = nums.reduce((a, b) => a + b, 0) / nums.length;
        const v = nums.reduce((a, b) => a + Math.pow(b - mean, 2), 0) / (nums.length - 1);
        return name.startsWith('VAR') ? v : Math.sqrt(v);
      }
      case 'STDEVP':
      case 'STDEV.P':
      case 'VARP':
      case 'VAR.P': {
        const nums = flatNumbers(args);
        if (nums.length === 0) throw new FormulaError('#DIV/0!');
        const mean = nums.reduce((a, b) => a + b, 0) / nums.length;
        const v = nums.reduce((a, b) => a + Math.pow(b - mean, 2), 0) / nums.length;
        return name.startsWith('VAR') ? v : Math.sqrt(v);
      }
      case 'LARGE': {
        const nums = flatNumbers([args[0]]).sort((a, b) => b - a);
        const k = Math.floor(toNum(evalSingleArg(args[1], sheet)));
        if (k < 1 || k > nums.length) throw new FormulaError('#NUM!');
        return nums[k - 1];
      }
      case 'SMALL': {
        const nums = flatNumbers([args[0]]).sort((a, b) => a - b);
        const k = Math.floor(toNum(evalSingleArg(args[1], sheet)));
        if (k < 1 || k > nums.length) throw new FormulaError('#NUM!');
        return nums[k - 1];
      }
      case 'PERCENTILE': {
        const nums = flatNumbers([args[0]]).sort((a, b) => a - b);
        const k = toNum(evalSingleArg(args[1], sheet));
        if (nums.length === 0 || k < 0 || k > 1) throw new FormulaError('#NUM!');
        const idx = k * (nums.length - 1);
        const lo = Math.floor(idx);
        const hi = Math.ceil(idx);
        return nums[lo] + (nums[hi] - nums[lo]) * (idx - lo);
      }
      case 'QUARTILE': {
        const q = Math.floor(toNum(evalSingleArg(args[1], sheet)));
        if (q < 0 || q > 4) throw new FormulaError('#NUM!');
        const nums = flatNumbers([args[0]]).sort((a, b) => a - b);
        if (nums.length === 0) throw new FormulaError('#NUM!');
        const idx = (q / 4) * (nums.length - 1);
        const lo = Math.floor(idx);
        const hi = Math.ceil(idx);
        return nums[lo] + (nums[hi] - nums[lo]) * (idx - lo);
      }
      case 'RANK': {
        const num = toNum(evalSingleArg(args[0], sheet));
        const nums = flatNumbers([args[1]]);
        const asc = args[2] ? toNum(evalSingleArg(args[2], sheet)) !== 0 : false;
        const sorted = [...nums].sort((a, b) => (asc ? a - b : b - a));
        const idx = sorted.indexOf(num);
        if (idx === -1) throw new FormulaError('#N/A');
        return idx + 1;
      }
      case 'CORREL':
      case 'SLOPE':
      case 'INTERCEPT': {
        const yVals = expandValues(args[0], sheet).map((v) => (typeof v === 'number' ? v : NaN));
        const xVals = expandValues(args[1], sheet).map((v) => (typeof v === 'number' ? v : NaN));
        const xs: number[] = [];
        const ys: number[] = [];
        for (let i = 0; i < Math.min(xVals.length, yVals.length); i++) {
          if (!Number.isNaN(xVals[i]) && !Number.isNaN(yVals[i])) {
            xs.push(xVals[i]);
            ys.push(yVals[i]);
          }
        }
        if (xs.length === 0) throw new FormulaError('#DIV/0!');
        const mx = xs.reduce((a, b) => a + b, 0) / xs.length;
        const my = ys.reduce((a, b) => a + b, 0) / ys.length;
        let num = 0;
        let dx2 = 0;
        let dy2 = 0;
        for (let i = 0; i < xs.length; i++) {
          const dx = xs[i] - mx;
          const dy = ys[i] - my;
          num += dx * dy;
          dx2 += dx * dx;
          dy2 += dy * dy;
        }
        if (name === 'CORREL') {
          if (dx2 === 0 || dy2 === 0) throw new FormulaError('#DIV/0!');
          return num / Math.sqrt(dx2 * dy2);
        }
        if (dx2 === 0) throw new FormulaError('#DIV/0!');
        const slope = num / dx2;
        return name === 'SLOPE' ? slope : my - slope * mx;
      }

      // Lookup & Reference
      case 'VLOOKUP': {
        const lookup = evalSingleArg(args[0], sheet);
        const table = rangeToMatrix(args[1], sheet);
        const colIdx = Math.floor(toNum(evalSingleArg(args[2], sheet)));
        const approx = args[3] !== undefined ? toBool(evalSingleArg(args[3], sheet)) : true;
        if (colIdx < 1 || colIdx > (table[0]?.length || 0)) throw new FormulaError('#REF!');
        if (!approx) {
          for (const row of table) {
            const cellV = row[0];
            if (
              cellV === lookup ||
              (typeof cellV === 'string' && typeof lookup === 'string' && cellV.toLowerCase() === lookup.toLowerCase())
            ) {
              return row[colIdx - 1] ?? null;
            }
          }
          throw new FormulaError('#N/A');
        } else {
          let bestRow: EvalValue[] | null = null;
          for (const row of table) {
            if (row[0] !== null && row[0] <= (lookup as any)) bestRow = row;
          }
          if (!bestRow) throw new FormulaError('#N/A');
          return bestRow[colIdx - 1] ?? null;
        }
      }
      case 'HLOOKUP': {
        const lookup = evalSingleArg(args[0], sheet);
        const table = rangeToMatrix(args[1], sheet);
        const rowIdx = Math.floor(toNum(evalSingleArg(args[2], sheet)));
        const approx = args[3] !== undefined ? toBool(evalSingleArg(args[3], sheet)) : true;
        if (rowIdx < 1 || rowIdx > table.length) throw new FormulaError('#REF!');
        const topRow = table[0] || [];
        if (!approx) {
          for (let c = 0; c < topRow.length; c++) {
            const cellV = topRow[c];
            if (
              cellV === lookup ||
              (typeof cellV === 'string' && typeof lookup === 'string' && cellV.toLowerCase() === lookup.toLowerCase())
            ) {
              return table[rowIdx - 1][c] ?? null;
            }
          }
          throw new FormulaError('#N/A');
        } else {
          let bestCol = -1;
          for (let c = 0; c < topRow.length; c++) {
            const cellVal = topRow[c];
            if (cellVal !== null && cellVal !== undefined && (cellVal as any) <= (lookup as any)) bestCol = c;
          }
          if (bestCol === -1) throw new FormulaError('#N/A');
          return table[rowIdx - 1][bestCol] ?? null;
        }
      }
      case 'XLOOKUP': {
        const lookup = evalSingleArg(args[0], sheet);
        const lookupArr = expandValues(args[1], sheet);
        const returnArr = expandValues(args[2], sheet);
        const notFound = args[3] !== undefined ? evalSingleArg(args[3], sheet) : undefined;
        for (let i = 0; i < lookupArr.length; i++) {
          const v = lookupArr[i];
          if (v === lookup || (typeof v === 'string' && typeof lookup === 'string' && v.toLowerCase() === lookup.toLowerCase())) {
            return returnArr[i] ?? null;
          }
        }
        if (notFound !== undefined) return notFound;
        throw new FormulaError('#N/A');
      }
      case 'INDEX': {
        const table = rangeToMatrix(args[0], sheet);
        const r = Math.floor(toNum(evalSingleArg(args[1], sheet)));
        const c = args[2] !== undefined ? Math.floor(toNum(evalSingleArg(args[2], sheet))) : 1;
        if (r < 1 || r > table.length || c < 1 || c > (table[0]?.length || 0)) throw new FormulaError('#REF!');
        return table[r - 1][c - 1] ?? null;
      }
      case 'MATCH': {
        const lookup = evalSingleArg(args[0], sheet);
        const arr = expandValues(args[1], sheet);
        const matchType = args[2] !== undefined ? toNum(evalSingleArg(args[2], sheet)) : 1;
        if (matchType === 0) {
          for (let i = 0; i < arr.length; i++) {
            const v = arr[i];
            if (v === lookup || (typeof v === 'string' && typeof lookup === 'string' && v.toLowerCase() === lookup.toLowerCase())) {
              return i + 1;
            }
          }
          throw new FormulaError('#N/A');
        }
        let best = -1;
        for (let i = 0; i < arr.length; i++) {
          if (matchType > 0 && arr[i] !== null && (arr[i] as any) <= (lookup as any)) best = i;
          if (matchType < 0 && arr[i] !== null && (arr[i] as any) >= (lookup as any)) best = i;
        }
        if (best === -1) throw new FormulaError('#N/A');
        return best + 1;
      }
      case 'CHOOSE': {
        const idx = Math.floor(toNum(evalSingleArg(args[0], sheet)));
        if (idx < 1 || idx >= args.length) throw new FormulaError('#VALUE!');
        return evalSingleArg(args[idx], sheet);
      }
      case 'ROW': {
        if (!args[0]) return parseCoord(currentCoord)?.row || 1;
        if (typeof args[0] === 'object' && args[0] && 'kind' in args[0]) {
          return args[0].kind === 'cell' ? args[0].row : args[0].startRow;
        }
        throw new FormulaError('#VALUE!');
      }
      case 'COLUMN': {
        if (!args[0]) return (parseCoord(currentCoord)?.col || 0) + 1;
        if (typeof args[0] === 'object' && args[0] && 'kind' in args[0]) {
          return (args[0].kind === 'cell' ? args[0].col : args[0].startCol) + 1;
        }
        throw new FormulaError('#VALUE!');
      }
      case 'ROWS': {
        if (typeof args[0] === 'object' && args[0] && 'kind' in args[0] && args[0].kind === 'range') {
          return args[0].endRow - args[0].startRow + 1;
        }
        return 1;
      }
      case 'COLUMNS': {
        if (typeof args[0] === 'object' && args[0] && 'kind' in args[0] && args[0].kind === 'range') {
          return args[0].endCol - args[0].startCol + 1;
        }
        return 1;
      }
      case 'INDIRECT': {
        const refText = toStr(evalSingleArg(args[0], sheet));
        return resolveRefObject(refText, sheet);
      }
      case 'OFFSET': {
        const base = args[0];
        if (!base || typeof base !== 'object' || !('kind' in base)) throw new FormulaError('#VALUE!');
        const dRow = Math.floor(toNum(evalSingleArg(args[1], sheet)));
        const dCol = Math.floor(toNum(evalSingleArg(args[2], sheet)));
        const targetSheet = findSheet(base.sheetName) || sheet;
        const baseR = base.kind === 'cell' ? base.row : base.startRow;
        const baseC = base.kind === 'cell' ? base.col : base.startCol;
        const newR = Math.max(1, baseR + dRow);
        const newC = Math.max(0, baseC + dCol);
        return getCellScalar(targetSheet, formatCoord(newC, newR));
      }

      // Text
      case 'CONCAT':
      case 'CONCATENATE': {
        let out = '';
        for (const a of args) {
          for (const v of expandValues(a, sheet)) out += toStr(v);
        }
        return out;
      }
      case 'TEXTJOIN': {
        const delim = toStr(evalSingleArg(args[0], sheet));
        const ignoreEmpty = toBool(evalSingleArg(args[1], sheet));
        const parts: string[] = [];
        for (const a of args.slice(2)) {
          for (const v of expandValues(a, sheet)) {
            const s = toStr(v);
            if (!ignoreEmpty || s !== '') parts.push(s);
          }
        }
        return parts.join(delim);
      }
      case 'LEFT': {
        const s = toStr(evalSingleArg(args[0], sheet));
        const n = args[1] !== undefined ? Math.max(0, Math.floor(toNum(evalSingleArg(args[1], sheet)))) : 1;
        return s.slice(0, n);
      }
      case 'RIGHT': {
        const s = toStr(evalSingleArg(args[0], sheet));
        const n = args[1] !== undefined ? Math.max(0, Math.floor(toNum(evalSingleArg(args[1], sheet)))) : 1;
        return n === 0 ? '' : s.slice(-n);
      }
      case 'MID': {
        const s = toStr(evalSingleArg(args[0], sheet));
        const start = Math.floor(toNum(evalSingleArg(args[1], sheet)));
        const len = Math.floor(toNum(evalSingleArg(args[2], sheet)));
        if (start < 1 || len < 0) throw new FormulaError('#VALUE!');
        return s.slice(start - 1, start - 1 + len);
      }
      case 'LEN': return toStr(evalSingleArg(args[0], sheet)).length;
      case 'LOWER': return toStr(evalSingleArg(args[0], sheet)).toLowerCase();
      case 'UPPER': return toStr(evalSingleArg(args[0], sheet)).toUpperCase();
      case 'PROPER': return toStr(evalSingleArg(args[0], sheet)).replace(/\w\S*/g, (w) => w.charAt(0).toUpperCase() + w.slice(1).toLowerCase());
      case 'TRIM': return toStr(evalSingleArg(args[0], sheet)).trim().replace(/\s+/g, ' ');
      case 'CLEAN': return toStr(evalSingleArg(args[0], sheet)).replace(/[\x00-\x1F\x7F]/g, '');
      case 'FIND': {
        const needle = toStr(evalSingleArg(args[0], sheet));
        const hay = toStr(evalSingleArg(args[1], sheet));
        const start = args[2] !== undefined ? Math.max(1, Math.floor(toNum(evalSingleArg(args[2], sheet)))) : 1;
        const idx = hay.indexOf(needle, start - 1);
        if (idx === -1) throw new FormulaError('#VALUE!');
        return idx + 1;
      }
      case 'SEARCH': {
        const needle = toStr(evalSingleArg(args[0], sheet)).toLowerCase();
        const hay = toStr(evalSingleArg(args[1], sheet)).toLowerCase();
        const start = args[2] !== undefined ? Math.max(1, Math.floor(toNum(evalSingleArg(args[2], sheet)))) : 1;
        const idx = hay.indexOf(needle, start - 1);
        if (idx === -1) throw new FormulaError('#VALUE!');
        return idx + 1;
      }
      case 'SUBSTITUTE': {
        const text = toStr(evalSingleArg(args[0], sheet));
        const oldT = toStr(evalSingleArg(args[1], sheet));
        const newT = toStr(evalSingleArg(args[2], sheet));
        if (!oldT) return text;
        if (args[3] !== undefined) {
          const instance = Math.floor(toNum(evalSingleArg(args[3], sheet)));
          if (instance < 1) throw new FormulaError('#VALUE!');
          let count = 0;
          return text.split(oldT).reduce((acc, part, idx, arr) => {
            if (idx === 0) return part;
            count++;
            return acc + (count === instance ? newT : oldT) + part;
          }, '');
        }
        return text.split(oldT).join(newT);
      }
      case 'REPLACE': {
        const oldT = toStr(evalSingleArg(args[0], sheet));
        const start = Math.floor(toNum(evalSingleArg(args[1], sheet)));
        const count = Math.floor(toNum(evalSingleArg(args[2], sheet)));
        const newT = toStr(evalSingleArg(args[3], sheet));
        if (start < 1 || count < 0) throw new FormulaError('#VALUE!');
        return oldT.slice(0, start - 1) + newT + oldT.slice(start - 1 + count);
      }
      case 'REPT': {
        const s = toStr(evalSingleArg(args[0], sheet));
        const times = Math.max(0, Math.floor(toNum(evalSingleArg(args[1], sheet))));
        return s.repeat(Math.min(times, 5000));
      }
      case 'VALUE': return toNum(evalSingleArg(args[0], sheet));
      case 'EXACT': return toStr(evalSingleArg(args[0], sheet)) === toStr(evalSingleArg(args[1], sheet));
      case 'CHAR': return String.fromCharCode(Math.floor(toNum(evalSingleArg(args[0], sheet))));
      case 'CODE': return toStr(evalSingleArg(args[0], sheet)).charCodeAt(0) || 0;
      case 'TEXT': {
        const val = toNum(evalSingleArg(args[0], sheet));
        const fmt = toStr(evalSingleArg(args[1], sheet));
        if (fmt.includes('%')) return `${(val * 100).toFixed((fmt.split('.')[1] || '').replace(/[^0#]/g, '').length)}%`;
        const dec = (fmt.split('.')[1] || '').replace(/[^0#]/g, '').length;
        const res = val.toLocaleString('en-US', { useGrouping: fmt.includes(','), minimumFractionDigits: dec, maximumFractionDigits: dec });
        return fmt.includes('$') ? `$${res}` : res;
      }

      // Date & Time
      case 'TODAY': {
        const now = new Date();
        return Math.floor(dateToExcelSerial(new Date(now.getFullYear(), now.getMonth(), now.getDate())));
      }
      case 'NOW': return dateToExcelSerial(new Date());
      case 'DATE': {
        const y = Math.floor(toNum(evalSingleArg(args[0], sheet)));
        const m = Math.floor(toNum(evalSingleArg(args[1], sheet)));
        const d = Math.floor(toNum(evalSingleArg(args[2], sheet)));
        return Math.floor(dateToExcelSerial(new Date(y, m - 1, d)));
      }
      case 'TIME': {
        const h = toNum(evalSingleArg(args[0], sheet));
        const m = toNum(evalSingleArg(args[1], sheet));
        const s = toNum(evalSingleArg(args[2], sheet));
        return ((h * 3600 + m * 60 + s) % 86400) / 86400;
      }
      case 'YEAR': return excelSerialToDate(toNum(evalSingleArg(args[0], sheet))).getFullYear();
      case 'MONTH': return excelSerialToDate(toNum(evalSingleArg(args[0], sheet))).getMonth() + 1;
      case 'DAY': return excelSerialToDate(toNum(evalSingleArg(args[0], sheet))).getDate();
      case 'HOUR': return excelSerialToDate(toNum(evalSingleArg(args[0], sheet))).getHours();
      case 'MINUTE': return excelSerialToDate(toNum(evalSingleArg(args[0], sheet))).getMinutes();
      case 'SECOND': return excelSerialToDate(toNum(evalSingleArg(args[0], sheet))).getSeconds();
      case 'WEEKDAY': {
        const d = excelSerialToDate(toNum(evalSingleArg(args[0], sheet))).getDay(); // 0=Sun..6=Sat
        const type = args[1] !== undefined ? Math.floor(toNum(evalSingleArg(args[1], sheet))) : 1;
        if (type === 2) return d === 0 ? 7 : d;
        if (type === 3) return d === 0 ? 6 : d - 1;
        return d + 1;
      }
      case 'WEEKNUM': {
        const dt = excelSerialToDate(toNum(evalSingleArg(args[0], sheet)));
        const start = new Date(dt.getFullYear(), 0, 1);
        return Math.ceil(((dt.getTime() - start.getTime()) / 86400000 + start.getDay() + 1) / 7);
      }
      case 'DAYS': return Math.round(toNum(evalSingleArg(args[0], sheet)) - toNum(evalSingleArg(args[1], sheet)));
      case 'DATEDIF': {
        const d1 = excelSerialToDate(toNum(evalSingleArg(args[0], sheet)));
        const d2 = excelSerialToDate(toNum(evalSingleArg(args[1], sheet)));
        const unit = toStr(evalSingleArg(args[2], sheet)).toUpperCase();
        if (d1 > d2) throw new FormulaError('#NUM!');
        if (unit === 'D') return Math.round((d2.getTime() - d1.getTime()) / 86400000);
        if (unit === 'M') return (d2.getFullYear() - d1.getFullYear()) * 12 + (d2.getMonth() - d1.getMonth()) - (d2.getDate() < d1.getDate() ? 1 : 0);
        if (unit === 'Y') return d2.getFullYear() - d1.getFullYear() - (d2.getMonth() < d1.getMonth() || (d2.getMonth() === d1.getMonth() && d2.getDate() < d1.getDate()) ? 1 : 0);
        throw new FormulaError('#NUM!');
      }
      case 'EDATE': {
        const d = excelSerialToDate(toNum(evalSingleArg(args[0], sheet)));
        const m = Math.floor(toNum(evalSingleArg(args[1], sheet)));
        return Math.floor(dateToExcelSerial(new Date(d.getFullYear(), d.getMonth() + m, d.getDate())));
      }
      case 'EOMONTH': {
        const d = excelSerialToDate(toNum(evalSingleArg(args[0], sheet)));
        const m = Math.floor(toNum(evalSingleArg(args[1], sheet)));
        return Math.floor(dateToExcelSerial(new Date(d.getFullYear(), d.getMonth() + m + 1, 0)));
      }
      case 'NETWORKDAYS': {
        let s1 = Math.floor(toNum(evalSingleArg(args[0], sheet)));
        let s2 = Math.floor(toNum(evalSingleArg(args[1], sheet)));
        const sign = s1 <= s2 ? 1 : -1;
        if (s1 > s2) [s1, s2] = [s2, s1];
        let workdays = 0;
        for (let s = s1; s <= s2; s++) {
          const day = excelSerialToDate(s).getDay();
          if (day !== 0 && day !== 6) workdays++;
        }
        return workdays * sign;
      }
      case 'DATEVALUE': {
        const d = parseDateLike(toStr(evalSingleArg(args[0], sheet)));
        if (!d) throw new FormulaError('#VALUE!');
        return Math.floor(dateToExcelSerial(d));
      }

      // Financial
      case 'PMT': {
        const rate = toNum(evalSingleArg(args[0], sheet));
        const nper = toNum(evalSingleArg(args[1], sheet));
        const pv = toNum(evalSingleArg(args[2], sheet));
        const fv = args[3] !== undefined ? toNum(evalSingleArg(args[3], sheet)) : 0;
        const type = args[4] !== undefined ? toNum(evalSingleArg(args[4], sheet)) : 0;
        if (rate === 0) return -(pv + fv) / nper;
        const pvif = Math.pow(1 + rate, nper);
        let pmt = (rate / (pvif - 1)) * -(pv * pvif + fv);
        if (type === 1) pmt /= 1 + rate;
        return pmt;
      }
      case 'FV': {
        const rate = toNum(evalSingleArg(args[0], sheet));
        const nper = toNum(evalSingleArg(args[1], sheet));
        const pmt = toNum(evalSingleArg(args[2], sheet));
        const pv = args[3] !== undefined ? toNum(evalSingleArg(args[3], sheet)) : 0;
        const type = args[4] !== undefined ? toNum(evalSingleArg(args[4], sheet)) : 0;
        if (rate === 0) return -(pv + pmt * nper);
        const factor = Math.pow(1 + rate, nper);
        return -pv * factor - (pmt * (1 + rate * type) * (factor - 1)) / rate;
      }
      case 'PV': {
        const rate = toNum(evalSingleArg(args[0], sheet));
        const nper = toNum(evalSingleArg(args[1], sheet));
        const pmt = toNum(evalSingleArg(args[2], sheet));
        const fv = args[3] !== undefined ? toNum(evalSingleArg(args[3], sheet)) : 0;
        const type = args[4] !== undefined ? toNum(evalSingleArg(args[4], sheet)) : 0;
        if (rate === 0) return -(fv + pmt * nper);
        const factor = Math.pow(1 + rate, nper);
        return (-fv - (pmt * (1 + rate * type) * (factor - 1)) / rate) / factor;
      }
      case 'NPV': {
        const rate = toNum(evalSingleArg(args[0], sheet));
        const flows = flatNumbers(args.slice(1));
        return flows.reduce((acc, cf, idx) => acc + cf / Math.pow(1 + rate, idx + 1), 0);
      }
      case 'IRR': {
        const flows = flatNumbers([args[0]]);
        let rate = args[1] !== undefined ? toNum(evalSingleArg(args[1], sheet)) : 0.1;
        for (let iter = 0; iter < 50; iter++) {
          let npv = 0;
          let dnpv = 0;
          for (let i = 0; i < flows.length; i++) {
            npv += flows[i] / Math.pow(1 + rate, i);
            if (i > 0) dnpv -= (i * flows[i]) / Math.pow(1 + rate, i + 1);
          }
          if (Math.abs(npv) < 1e-7) return rate;
          if (Math.abs(dnpv) < 1e-12) break;
          rate = rate - npv / dnpv;
        }
        throw new FormulaError('#NUM!');
      }
      case 'NPER': {
        const rate = toNum(evalSingleArg(args[0], sheet));
        const pmt = toNum(evalSingleArg(args[1], sheet));
        const pv = toNum(evalSingleArg(args[2], sheet));
        const fv = args[3] !== undefined ? toNum(evalSingleArg(args[3], sheet)) : 0;
        const type = args[4] !== undefined ? toNum(evalSingleArg(args[4], sheet)) : 0;
        if (rate === 0) return -(pv + fv) / pmt;
        const num = pmt * (1 + rate * type) - fv * rate;
        const den = pv * rate + pmt * (1 + rate * type);
        return Math.log(num / den) / Math.log(1 + rate);
      }
      case 'SLN': {
        const cost = toNum(evalSingleArg(args[0], sheet));
        const salvage = toNum(evalSingleArg(args[1], sheet));
        const life = toNum(evalSingleArg(args[2], sheet));
        if (life === 0) throw new FormulaError('#DIV/0!');
        return (cost - salvage) / life;
      }

      // Information
      case 'ISBLANK': return evalSingleArg(args[0], sheet) === null || evalSingleArg(args[0], sheet) === '';
      case 'ISNUMBER': return typeof evalSingleArg(args[0], sheet) === 'number';
      case 'ISTEXT': return typeof evalSingleArg(args[0], sheet) === 'string';
      case 'ISLOGICAL': return typeof evalSingleArg(args[0], sheet) === 'boolean';
      case 'ISEVEN': return Math.floor(Math.abs(toNum(evalSingleArg(args[0], sheet)))) % 2 === 0;
      case 'ISODD': return Math.floor(Math.abs(toNum(evalSingleArg(args[0], sheet)))) % 2 === 1;
      case 'N': {
        const v = evalSingleArg(args[0], sheet);
        if (typeof v === 'number') return v;
        if (typeof v === 'boolean') return v ? 1 : 0;
        return 0;
      }

      default:
        throw new FormulaError('#NAME?');
    }
  };

  const evaluateTokens = (tokens: Token[], sheet: SheetData, currentCoord: string): EvalValue => {
    let pos = 0;

    const peek = () => tokens[pos];
    const consume = () => tokens[pos++];

    const parseComparison = (): EvalValue => {
      let left = parseConcat();
      while (peek()?.type === 'OP' && ['=', '<>', '<', '<=', '>', '>='].includes(peek().value)) {
        const op = consume().value;
        const right = parseConcat();
        const l = evalSingleArg(left, sheet);
        const r = evalSingleArg(right, sheet);
        const lCmp = typeof l === 'string' ? l.toLowerCase() : l ?? '';
        const rCmp = typeof r === 'string' ? r.toLowerCase() : r ?? '';
        if (op === '=') left = lCmp === rCmp;
        else if (op === '<>') left = lCmp !== rCmp;
        else if (op === '<') left = (lCmp as any) < (rCmp as any);
        else if (op === '<=') left = (lCmp as any) <= (rCmp as any);
        else if (op === '>') left = (lCmp as any) > (rCmp as any);
        else if (op === '>=') left = (lCmp as any) >= (rCmp as any);
      }
      return left;
    };

    const parseConcat = (): EvalValue => {
      let left = parseAddSub();
      while (peek()?.type === 'OP' && peek().value === '&') {
        consume();
        const right = parseAddSub();
        left = toStr(evalSingleArg(left, sheet)) + toStr(evalSingleArg(right, sheet));
      }
      return left;
    };

    const parseAddSub = (): EvalValue => {
      let left = parseMulDiv();
      while (peek()?.type === 'OP' && (peek().value === '+' || peek().value === '-')) {
        const op = consume().value;
        const right = parseMulDiv();
        const a = toNum(evalSingleArg(left, sheet));
        const b = toNum(evalSingleArg(right, sheet));
        left = op === '+' ? a + b : a - b;
      }
      return left;
    };

    const parseMulDiv = (): EvalValue => {
      let left = parsePower();
      while (peek()?.type === 'OP' && (peek().value === '*' || peek().value === '/')) {
        const op = consume().value;
        const right = parsePower();
        const a = toNum(evalSingleArg(left, sheet));
        const b = toNum(evalSingleArg(right, sheet));
        if (op === '/') {
          if (b === 0) throw new FormulaError('#DIV/0!');
          left = a / b;
        } else {
          left = a * b;
        }
      }
      return left;
    };

    const parsePower = (): EvalValue => {
      let left = parseUnary();
      if (peek()?.type === 'OP' && peek().value === '^') {
        consume();
        const right = parsePower();
        left = Math.pow(toNum(evalSingleArg(left, sheet)), toNum(evalSingleArg(right, sheet)));
      }
      return left;
    };

    const parseUnary = (): EvalValue => {
      if (peek()?.type === 'OP' && (peek().value === '+' || peek().value === '-')) {
        const op = consume().value;
        const v = toNum(evalSingleArg(parseUnary(), sheet));
        return op === '-' ? -v : v;
      }
      return parsePostfix();
    };

    const parsePostfix = (): EvalValue => {
      let val = parsePrimary();
      while (peek()?.type === 'PERCENT') {
        consume();
        val = toNum(evalSingleArg(val, sheet)) / 100;
      }
      return val;
    };

    const parsePrimary = (): EvalValue => {
      const tok = peek();
      if (!tok) throw new FormulaError('#VALUE!');

      if (tok.type === 'NUMBER') {
        consume();
        return parseFloat(tok.value);
      }
      if (tok.type === 'STRING') {
        consume();
        return tok.value;
      }
      if (tok.type === 'BOOL') {
        consume();
        return tok.value === 'TRUE';
      }
      if (tok.type === 'LPAREN') {
        consume();
        const val = parseComparison();
        if (peek()?.type === 'RPAREN') consume();
        return val;
      }
      if (tok.type === 'REF') {
        consume();
        return resolveRefObject(tok.value, sheet);
      }
      if (tok.type === 'IDENT') {
        consume();
        if (peek()?.type === 'LPAREN') {
          consume(); // '('
          const argNodes: (() => EvalValue)[] = [];
          // To evaluate arguments lazily (needed for IF, IFERROR, ROW(ref), etc.) we capture sub-token slices!
          if (peek()?.type !== 'RPAREN') {
            while (pos < tokens.length) {
              const startPos = pos;
              let depth = 0;
              while (pos < tokens.length) {
                const t = tokens[pos];
                if (t.type === 'LPAREN') depth++;
                else if (t.type === 'RPAREN') {
                  if (depth === 0) break;
                  depth--;
                } else if (t.type === 'COMMA' && depth === 0) {
                  break;
                }
                pos++;
              }
              const slice = tokens.slice(startPos, pos);
              argNodes.push(() => evaluateTokens(slice, sheet, currentCoord));
              if (peek()?.type === 'COMMA') {
                consume();
              } else {
                break;
              }
            }
          }
          if (peek()?.type === 'RPAREN') consume();
          return callFunction(tok.value, argNodes, sheet, currentCoord);
        } else {
          // Could be a Named Range identifier!
          const named =
            sheet.namedRanges?.[tok.value] ||
            Object.entries(sheet.namedRanges || {}).find(([k]) => k.toUpperCase() === tok.value)?.[1] ||
            ctx.namedRanges?.[tok.value] ||
            Object.entries(ctx.namedRanges || {}).find(([k]) => k.toUpperCase() === tok.value)?.[1];
          if (named) {
            const r = resolveRefObject(named, sheet);
            if (r.kind === 'range') return r;
            const targetSheet = findSheet(r.sheetName) || sheet;
            return getCellScalar(targetSheet, formatCoord(r.col, r.row));
          }
          throw new FormulaError('#NAME?');
        }
      }

      throw new FormulaError('#VALUE!');
    };

    const res = parseComparison();
    if (pos < tokens.length) throw new FormulaError('#VALUE!');
    return res;
  };

  const evaluateCellFormula = (sheet: SheetData, coord: string): string => {
    const key = `${sheet.id}::${coord}`;
    if (cache.has(key)) return cache.get(key)!;
    if (visiting.has(key)) return '#CIRC!';

    const cell = sheet.cells[coord];
    if (!cell || cell.value === undefined) return '';
    const raw = String(cell.value);
    if (!raw.startsWith('=')) {
      cache.set(key, raw);
      return raw;
    }

    visiting.add(key);
    try {
      const tokens = tokenize(raw.slice(1));
      if (tokens.length === 0) {
        cache.set(key, '');
        return '';
      }
      const val = evalSingleArg(evaluateTokens(tokens, sheet, coord), sheet);
      let out = '';
      if (val === null || val === undefined) out = '';
      else if (typeof val === 'boolean') out = val ? 'TRUE' : 'FALSE';
      else if (typeof val === 'number') {
        out = Number.isFinite(val) ? String(Math.round(val * 1e12) / 1e12) : '#NUM!';
      } else {
        out = String(val);
      }
      cache.set(key, out);
      return out;
    } catch (err) {
      const code = err instanceof FormulaError ? err.code : '#ERR';
      cache.set(key, code);
      return code;
    } finally {
      visiting.delete(key);
    }
  };

  for (const sheet of ctx.sheets) {
    for (const coord of Object.keys(sheet.cells)) {
      evaluateCellFormula(sheet, coord.toUpperCase());
    }
  }

  return cache;
}

export function getColIndexDisplay(colLetter: string): number {
  return colLetterToIndex(colLetter);
}

export function getColLetterDisplay(index: number): string {
  return colIndexToLetter(index);
}
