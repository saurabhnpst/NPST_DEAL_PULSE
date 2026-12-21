import { normalizeForMatch } from '../llm/evidence';

const MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];
const MONTH = `(${MONTHS.join('|')})[a-z]*`;
const YEAR = '(\\d{4}|\\d{2})(?!\\d)';
const SEP = "[\\s\\-/.,']*";

const DAY_MONTH_YEAR = new RegExp(`(?<!\\d)(\\d{1,2})(?:st|nd|rd|th)?${SEP}(?:of\\s+)?${MONTH}${SEP}${YEAR}`, 'g');
const MONTH_DAY_YEAR = new RegExp(`${MONTH}[\\s.]*(\\d{1,2})(?:st|nd|rd|th)?[\\s,]+${YEAR}`, 'g');
const YEAR_FIRST = /(?<!\d)(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})(?!\d)/g;
/** Indian documents write the day first. */
const DAY_FIRST = /(?<!\d)(\d{1,2})[-/.](\d{1,2})[-/.](\d{4}|\d{2})(?!\d)/g;

const isoDay = (year: string, month: number, day: string): string =>
  `${year.length === 2 ? `20${year}` : year}-${String(month).padStart(2, '0')}-${day.padStart(2, '0')}`;

/** Every full date written in the text, as YYYY-MM-DD, with its position. */
function findDates(text: string): Array<{ day: string; index: number }> {
  const source = text.toLowerCase();
  const out: Array<{ day: string; index: number }> = [];
  const month = (name: string) => MONTHS.indexOf(name) + 1;
  for (const m of source.matchAll(DAY_MONTH_YEAR)) out.push({ day: isoDay(m[3], month(m[2]), m[1]), index: m.index });
  for (const m of source.matchAll(MONTH_DAY_YEAR)) out.push({ day: isoDay(m[3], month(m[1]), m[2]), index: m.index });
  for (const m of source.matchAll(YEAR_FIRST)) out.push({ day: isoDay(m[1], Number(m[2]), m[3]), index: m.index });
  for (const m of source.matchAll(DAY_FIRST)) out.push({ day: isoDay(m[3], Number(m[2]), m[1]), index: m.index });
  return out;
}

export function datesIn(text: string): Set<string> {
  return new Set(findDates(text).map((d) => d.day));
}

export interface SupportedValue {
  /** The value as it may be stored. */
  value: string;
  /** Text of the page around the value, cut by us and not by the AI. */
  excerpt: string;
}

const EXCERPT_BEFORE = 60;
const EXCERPT_AFTER = 80;
const isWordChar = (c: string | undefined) => c !== undefined && /[\p{L}\p{N}]/u.test(c);

/** Whole words around the position. */
function excerptAt(page: string, index: number, length: number): string {
  let start = Math.max(0, index - EXCERPT_BEFORE);
  let end = Math.min(page.length, index + Math.min(length, 200) + EXCERPT_AFTER);
  while (start > 0 && start < index && page[start - 1] !== ' ') start++;
  while (end < page.length && end > index + length && page[end] !== ' ') end--;
  return page.slice(start, end).trim();
}

/** Position of the text as whole words, or -1. */
function findText(page: string, value: string): number {
  const [source, needle] = [normalizeForMatch(page), normalizeForMatch(value)];
  if (needle.length < 2) return -1;
  for (let at = source.indexOf(needle); at >= 0; at = source.indexOf(needle, at + 1)) {
    const cutsWord = (isWordChar(needle[0]) && isWordChar(source[at - 1]))
      || (isWordChar(needle[needle.length - 1]) && isWordChar(source[at + needle.length]));
    if (!cutsWord) return at;
  }
  return -1;
}

/**
 * Looks up an AI value on a page; null when the page does not state it.
 * - date: the same day must be written there; stored as YYYY-MM-DD.
 * - number: the same number must be written there.
 * - anything else: must be there word for word. Yes/no values cannot be checked.
 */
export function findOnPage(dataType: string, value: string, pageText: string): SupportedValue | null {
  const page = pageText.replace(/\s+/g, ' ').trim();
  const found = (stored: string, index: number, length: number): SupportedValue => ({ value: stored, excerpt: excerptAt(page, index, length) });
  switch (dataType) {
    case 'date': {
      const day = /^(\d{4}-\d{2}-\d{2})(?:$|[T\s])/.exec(value)?.[1] ?? [...datesIn(value)][0];
      const hit = findDates(page).find((d) => d.day === day);
      return hit ? found(hit.day, hit.index, 0) : null;
    }
    case 'number': {
      const toNumber = (text: string) => Number(text.replace(/,/g, ''));
      const hit = [...page.matchAll(/\d[\d,]*(?:\.\d+)?/g)].find((m) => toNumber(m[0]) === toNumber(value));
      return hit ? found(value, hit.index, hit[0].length) : null;
    }
    case 'boolean':
      return null;
    default: {
      const index = findText(page, value);
      return index >= 0 ? found(value, index, value.length) : null;
    }
  }
}
