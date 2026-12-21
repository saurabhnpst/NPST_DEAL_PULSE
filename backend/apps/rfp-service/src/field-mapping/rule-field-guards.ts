/**
 * Guards for rule-based field candidates (DB regex patterns can false-positive on substrings).
 */

const KNOWN_PORTAL_CANONICAL: Record<string, string> = {
  gem: 'GeM',
  'e-procurement': 'eProcurement',
  eprocurement: 'eProcurement',
  cppp: 'CPPP',
  nic: 'NIC',
};

/** Whole-token portal names only — never match GEM inside "arrangements" or NIC inside "technical". */
const PORTAL_TOKEN = /\b(GeM|GEM|e-?Procurement|CPPP|NIC)\b/i;

export function normalizePortalToken(raw: string): string | null {
  const trimmed = raw.trim();
  if (trimmed.length < 2) return null;
  const key = trimmed.toLowerCase().replace(/\s+/g, '');
  if (KNOWN_PORTAL_CANONICAL[key]) return KNOWN_PORTAL_CANONICAL[key];
  if (/^gem$/i.test(trimmed)) return 'GeM';
  return null;
}

export function extractRecognizedPortal(pageText: string): { value: string; index: number; excerpt: string } | null {
  PORTAL_TOKEN.lastIndex = 0;
  const m = PORTAL_TOKEN.exec(pageText);
  if (!m || m.index === undefined) return null;
  const normalized = normalizePortalToken(m[1]);
  if (!normalized) return null;
  const index = m.index;
  const excerpt = buildExcerpt(pageText, index);
  return { value: normalized, index, excerpt };
}

export function isPortalPatternFalsePositive(
  pageText: string,
  matchIndex: number,
  rawValue: string,
): boolean {
  const normalized = normalizePortalToken(rawValue);
  if (normalized) {
    const before = pageText.slice(Math.max(0, matchIndex - 1), matchIndex);
    const after = pageText.slice(matchIndex + rawValue.length, matchIndex + rawValue.length + 1);
    const isWordChar = (c: string) => /\w/.test(c);
    if (isWordChar(before) || isWordChar(after)) return true;
    return false;
  }
  return true;
}

export function buildExcerpt(text: string, startIndex: number): string {
  const start = Math.max(0, startIndex - 80);
  const end = Math.min(text.length, startIndex + 220);
  return text.slice(start, end).replace(/\s+/g, ' ').trim();
}

/** Portal field must be a known whole-token name supported by the source excerpt (blocks substring/LLM guesses). */
export function isValidPortalCandidate(
  value: string,
  sourceExcerpt: string | null | undefined,
): boolean {
  const normalized = normalizePortalToken(value);
  if (!normalized || !sourceExcerpt?.trim()) return false;
  const hit = extractRecognizedPortal(sourceExcerpt);
  return hit?.value === normalized;
}