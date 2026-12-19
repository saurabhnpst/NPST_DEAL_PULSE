/** Application timezone: India Standard Time (UTC+05:30). */
export const APP_TIMEZONE = 'Asia/Kolkata';

const MONTH_ABBR = {
  jan: 1, feb: 2, mar: 3, apr: 4, may: 5, jun: 6,
  jul: 7, aug: 8, sep: 9, oct: 10, nov: 11, dec: 12,
};

function pad2(n) {
  return String(n).padStart(2, '0');
}

/** `YYYY-MM-DD` for `<input type="date">` — never shifts calendar day through UTC. */
export function parseDateOnlyToInput(value) {
  if (value == null || value === '') return '';
  const s = String(value).trim();
  const iso = s.match(/^(\d{4})-(\d{2})-(\d{2})(?:[T\s]|$)/);
  if (iso) return `${iso[1]}-${iso[2]}-${iso[3]}`;

  const dMonY = s.match(/^(\d{1,2})[-\s]([A-Za-z]{3,})[-\s](\d{4})$/);
  if (dMonY) {
    const month = MONTH_ABBR[dMonY[2].slice(0, 3).toLowerCase()];
    if (month) return `${dMonY[3]}-${pad2(month)}-${pad2(dMonY[1])}`;
  }

  const dmy = s.match(/^(\d{1,2})[/-](\d{1,2})[/-](\d{4})$/);
  if (dmy) return `${dmy[3]}-${pad2(dmy[2])}-${pad2(dmy[1])}`;

  if (/^\d{4}-\d{2}-\d{2}T/.test(s)) {
    const instant = new Date(s);
    if (!Number.isNaN(instant.getTime())) return istCalendarYmd(instant);
  }

  const d = new Date(s);
  if (Number.isNaN(d.getTime())) return s;
  return istCalendarYmd(d);
}

/** Calendar `YYYY-MM-DD` in IST for an instant. */
export function istCalendarYmd(instant) {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: APP_TIMEZONE,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(instant);
}

/** Display date-only as `DD-MM-YYYY`. */
export function formatDateOnlyDisplay(value) {
  if (value == null || value === '') return '—';
  const ymd = parseApiToDateInput(value);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(ymd)) return String(value);
  const [y, m, d] = ymd.split('-');
  return `${d}-${m}-${y}`;
}

/** Display instant as `DD-MM-YYYY HH:mm` in IST. */
export function formatDateTimeIST(value) {
  if (value == null || value === '') return '';
  const instant = new Date(value);
  if (Number.isNaN(instant.getTime())) return '';
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone: APP_TIMEZONE,
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).formatToParts(instant);
  const get = (type) => parts.find((p) => p.type === type)?.value ?? '';
  return `${get('day')}-${get('month')}-${get('year')} ${get('hour')}:${get('minute')}`;
}

export function todayDateOnly() {
  return istCalendarYmd(new Date());
}

export function addCalendarDaysYmd(ymd, days) {
  const [y, m, d] = ymd.split('-').map(Number);
  const t = new Date(Date.UTC(y, m - 1, d + days));
  return `${t.getUTCFullYear()}-${pad2(t.getUTCMonth() + 1)}-${pad2(t.getUTCDate())}`;
}

export function plusDaysDateOnly(days) {
  return addCalendarDaysYmd(todayDateOnly(), days);
}

/** API date-only fields: send `YYYY-MM-DD` unchanged. */
export function dateInputToApiValue(value) {
  const ymd = parseDateOnlyToInput(value);
  return ymd || undefined;
}

/** When API expects a datetime at start of IST business day. */
export function dateInputToApiIsoStartOfDay(value) {
  const ymd = parseDateOnlyToInput(value);
  if (!ymd) return undefined;
  return `${ymd}T00:00:00.000+05:30`;
}

/** Normalize API date/datetime to date input value. */
export function parseApiToDateInput(value) {
  if (!value) return '';
  // a moment in time (e.g. 2027-03-30T18:30:00Z) is shown as its day in India, not the UTC day
  const moment = /T\d{2}:.*(Z|[+-]\d{2}:?\d{2})$/.test(String(value)) ? new Date(value) : null;
  if (moment && !Number.isNaN(moment.getTime())) return istCalendarYmd(moment);
  return parseDateOnlyToInput(value);
}

export function isFutureDateOnly(ymd) {
  const d = parseDateOnlyToInput(ymd);
  if (!d) return false;
  return d > todayDateOnly();
}

/** `HH:mm` in IST. */
export function formatTimeIST(value = new Date()) {
  const full = formatDateTimeIST(value);
  const time = full.split(' ')[1];
  return time ?? full;
}