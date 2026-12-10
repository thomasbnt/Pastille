import assert from 'node:assert/strict';
import { test } from 'node:test';
import { encodeIcs, endOf, googleCalendarUrl, isLocalDate, type CalendarEvent } from '../src/lib/calendar.ts';

const event: CalendarEvent = {
  title: 'Atelier, NFC; test',
  start: '2026-12-31T23:30',
  end: '',
  location: 'Salle 2',
  notes: 'Ligne 1\nLigne 2',
};

test('without an end, an event lasts one hour, across midnight if needed', () => {
  assert.equal(endOf(event), '2027-01-01T00:30');
  assert.equal(endOf({ start: event.start, end: '2027-01-01T02:00' }), '2027-01-01T02:00');
});

test('only real dates in the datetime-local format are accepted', () => {
  assert.ok(isLocalDate('2028-02-29T00:00'));
  assert.ok(!isLocalDate('2027-02-29T00:00'));
  assert.ok(!isLocalDate('2026-12-10T24:00'));
  assert.ok(!isLocalDate('2026-12-10'));
});

test('the iCalendar file has floating times, escaped text and a stable identifier', () => {
  const now = new Date('2026-12-10T08:00:00.123Z');
  const ics = encodeIcs(event, now);
  assert.match(ics, /^BEGIN:VCALENDAR\r\nVERSION:2\.0\r\n/);
  assert.match(ics, /\r\nDTSTART:20261231T233000\r\nDTEND:20270101T003000\r\n/);
  assert.match(ics, /\r\nDTSTAMP:20261210T080000Z\r\n/);
  assert.match(ics, /\r\nSUMMARY:Atelier\\, NFC\\; test\r\n/);
  assert.match(ics, /\r\nDESCRIPTION:Ligne 1\\nLigne 2\r\n/);
  assert.ok(ics.endsWith('END:VEVENT\r\nEND:VCALENDAR\r\n'));
  const uid = (text: string) => /UID:(.+)/.exec(text)?.[1];
  assert.equal(uid(ics), uid(encodeIcs(event, new Date())));
});

test('long lines are folded without cutting a character', () => {
  const ics = encodeIcs({ ...event, notes: 'é'.repeat(100) });
  const encoder = new TextEncoder();
  for (const line of ics.split('\r\n')) assert.ok(encoder.encode(line).length <= 75, line);
  assert.equal(ics.replace(/\r\n /g, '').match(/DESCRIPTION:(.*)/)?.[1], 'é'.repeat(100));
});

test('the Google Calendar link carries the event', () => {
  const url = new URL(googleCalendarUrl(event));
  assert.equal(url.origin, 'https://calendar.google.com');
  assert.equal(url.searchParams.get('text'), event.title);
  assert.equal(url.searchParams.get('dates'), '20261231T233000/20270101T003000');
  assert.equal(url.searchParams.get('details'), event.notes);
});
