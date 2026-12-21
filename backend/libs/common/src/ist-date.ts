const IST_OFFSET_MS = 330 * 60_000;

/** Calendar day in India (YYYY-MM-DD) of a moment; `toISOString()` alone gives the UTC day, one earlier before 05:30 IST. */
export function istDay(moment: Date): string {
  return new Date(moment.getTime() + IST_OFFSET_MS).toISOString().slice(0, 10);
}
