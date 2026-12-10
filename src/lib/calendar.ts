// Calendar event: dates as typed in a "datetime-local" field, iCalendar file and Google Calendar
// link. Times are "floating": each calendar places them in the time zone of its device.

export interface CalendarEvent {
  title: string;
  /** "YYYY-MM-DDTHH:MM", as given by a "datetime-local" field. */
  start: string;
  /** Same format. Empty: one hour after the start. */
  end: string;
  location: string;
  notes: string;
}

const LOCAL = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})$/;

/** The date as UTC fields, only to do arithmetic on it: the time zone plays no part. */
function parse(local: string): Date | null {
  const match = LOCAL.exec(local.trim());
  if (!match) return null;
  const [year, month, day, hour, minute] = match.slice(1).map(Number) as [number, number, number, number, number];
  const date = new Date(Date.UTC(year, month - 1, day, hour, minute));
  // Rejects 2026-02-30 or 25:00, which Date would roll over.
  return date.toISOString().startsWith(local.trim()) ? date : null;
}

export const isLocalDate = (local: string): boolean => parse(local) !== null;

/** The end, or one hour after the start when there is none. */
export function endOf(event: Pick<CalendarEvent, 'start' | 'end'>): string {
  if (event.end.trim()) return event.end.trim();
  const start = parse(event.start);
  return start ? new Date(start.getTime() + 3_600_000).toISOString().slice(0, 16) : '';
}

/** "20261210T143000" */
const compact = (local: string) => `${local.trim().replace(/[-:]/g, '')}00`;

const escapeText = (input: string) => input.replace(/[\\;,]/g, '\\$&').replace(/\r?\n/g, '\\n');

/** Lines longer than 75 bytes continue on the next one, after a space. */
function fold(line: string): string {
  const encoder = new TextEncoder();
  const lines: string[] = [];
  let current = '';
  for (const char of line) {
    const limit = lines.length ? 74 : 75;
    if (encoder.encode(current + char).length > limit) {
      lines.push(current);
      current = '';
    }
    current += char;
  }
  lines.push(current);
  return lines.join('\r\n ');
}

/** FNV-1a: the same event gets the same identifier, so adding it twice does not duplicate it. */
function hash(input: string): string {
  let value = 0x811c9dc5;
  for (const byte of new TextEncoder().encode(input)) value = Math.imul(value ^ byte, 0x01000193) >>> 0;
  return value.toString(16).padStart(8, '0');
}

export function encodeIcs(event: CalendarEvent, now = new Date()): string {
  const { title, start, location, notes } = event;
  const lines = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//Pastille//FR',
    'BEGIN:VEVENT',
    `UID:${compact(start)}-${hash(`${title}\n${start}\n${location}`)}@pastille.thomasbnt.dev`,
    `DTSTAMP:${now.toISOString().replace(/[-:]|\.\d+/g, '')}`,
    `DTSTART:${compact(start)}`,
    `DTEND:${compact(endOf(event))}`,
    `SUMMARY:${escapeText(title.trim())}`,
  ];
  if (location.trim()) lines.push(`LOCATION:${escapeText(location.trim())}`);
  if (notes.trim()) lines.push(`DESCRIPTION:${escapeText(notes.trim())}`);
  lines.push('END:VEVENT', 'END:VCALENDAR');
  return `${lines.map(fold).join('\r\n')}\r\n`;
}

/** Event creation page of Google Calendar, filled in: opens the app on Android when installed. */
export function googleCalendarUrl(event: CalendarEvent): string {
  const parameters = new URLSearchParams({
    action: 'TEMPLATE',
    text: event.title.trim(),
    dates: `${compact(event.start)}/${compact(endOf(event))}`,
  });
  if (event.location.trim()) parameters.set('location', event.location.trim());
  if (event.notes.trim()) parameters.set('details', event.notes.trim());
  return `https://calendar.google.com/calendar/render?${parameters}`;
}

/** "mercredi 10 décembre 2026 à 14:30", read in the device time zone like the event itself. */
export function formatLocal(local: string): string {
  const date = parse(local);
  if (!date) return local;
  return new Date(
    date.getUTCFullYear(),
    date.getUTCMonth(),
    date.getUTCDate(),
    date.getUTCHours(),
    date.getUTCMinutes(),
  ).toLocaleString('fr-FR', { dateStyle: 'full', timeStyle: 'short' });
}
