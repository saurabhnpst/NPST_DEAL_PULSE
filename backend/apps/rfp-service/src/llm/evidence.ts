/** Lower-cases and collapses all whitespace (OCR / pdf.js text has irregular spacing). */
export function normalizeForMatch(text: string): string {
  return text.toLowerCase().replace(/[‘’]/g, "'").replace(/[“”]/g, '"').replace(/\s+/g, ' ').trim();
}

/**
 * True when `quote` really appears in `source` (ignoring case and spacing).
 * Used to drop LLM output that cites text the document does not contain.
 */
export function sourceContains(source: string, quote: string): boolean {
  const needle = normalizeForMatch(quote);
  return needle.length >= 3 && normalizeForMatch(source).includes(needle);
}

/** Trims and caps a string; anything else becomes undefined. */
export function cappedString(value: unknown, max: number): string | undefined {
  if (typeof value !== 'string') return undefined;
  const trimmed = value.trim();
  return trimmed ? trimmed.slice(0, max) : undefined;
}

/** A finite number clamped to 0..1, or undefined. */
export function unitInterval(value: unknown): number | undefined {
  const n = typeof value === 'string' ? Number(value) : value;
  return typeof n === 'number' && Number.isFinite(n) ? Math.min(1, Math.max(0, n)) : undefined;
}

/** `root[key]` when it is an array of objects, otherwise []. */
export function objectArray(root: unknown, key: string): Array<Record<string, unknown>> {
  const list = (root as Record<string, unknown> | null)?.[key];
  return Array.isArray(list)
    ? list.filter((x): x is Record<string, unknown> => typeof x === 'object' && x !== null && !Array.isArray(x))
    : [];
}

/** Positive integer (also from a numeric string), or undefined. */
export function positiveInt(value: unknown): number | undefined {
  const n = typeof value === 'string' ? Number(value) : value;
  return typeof n === 'number' && Number.isInteger(n) && n > 0 ? n : undefined;
}
