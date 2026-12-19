import test from 'node:test';
import assert from 'node:assert/strict';
import {
  parseDateOnlyToInput,
  formatDateOnlyDisplay,
  formatDateTimeIST,
  todayDateOnly,
  addCalendarDaysYmd,
  isFutureDateOnly,
  dateInputToApiValue,
  dateInputToApiIsoStartOfDay,
  parseApiToDateInput,
} from './istDateTime.js';

test('date-only display preserves calendar days', () => {
  assert.equal(formatDateOnlyDisplay('2026-12-15'), '15-12-2026');
  assert.equal(formatDateOnlyDisplay('15-12-2026'), '15-12-2026');
  assert.equal(parseDateOnlyToInput('15-12-2026'), '2026-12-15');
  assert.equal(formatDateOnlyDisplay('2027-01-01'), '01-01-2027');
  assert.equal(formatDateOnlyDisplay('2027-03-31'), '31-03-2027');
});

test('UTC instant formats to IST clock time', () => {
  assert.equal(formatDateTimeIST('2026-12-15T04:30:00Z'), '15-12-2026 10:00');
});

test('offset instant formats without double conversion', () => {
  assert.equal(formatDateTimeIST('2026-12-15T10:30:00+05:30'), '15-12-2026 10:30');
});

test('date-only API serialization does not use UTC shift', () => {
  assert.equal(dateInputToApiValue('15-12-2026'), '2026-12-15');
  assert.equal(dateInputToApiValue('2026-12-15'), '2026-12-15');
});

test('a date saved as a moment comes back as the same day, however the API writes it', () => {
  const sent = dateInputToApiIsoStartOfDay('2027-03-31');
  assert.equal(parseApiToDateInput(sent), '2027-03-31');
  assert.equal(parseApiToDateInput(new Date(sent).toISOString()), '2027-03-31');
  assert.equal(parseApiToDateInput('2027-03-31T00:00:00.000Z'), '2027-03-31');
  assert.equal(parseApiToDateInput('2027-03-31'), '2027-03-31');
  assert.equal(parseApiToDateInput(''), '');
});

test('calendar add is independent of machine TZ', () => {
  assert.equal(addCalendarDaysYmd('2026-12-15', 1), '2026-12-16');
});

test('todayDateOnly uses IST calendar', () => {
  const ymd = todayDateOnly();
  assert.match(ymd, /^\d{4}-\d{2}-\d{2}$/);
});

test('future date compare uses calendar strings', () => {
  const tomorrow = addCalendarDaysYmd(todayDateOnly(), 1);
  assert.equal(isFutureDateOnly(tomorrow), true);
  assert.equal(isFutureDateOnly(todayDateOnly()), false);
});