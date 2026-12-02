import type { APIRoute } from 'astro';
import { getEntry } from 'astro:content';
import { eventWindows, nextDate } from '../lib/time';

// Builds /trip.ics so the whole itinerary can be added to a phone calendar in one tap.

const escapeText = (s: string) => s.replace(/\\/g, '\\\\').replace(/;/g, '\\;').replace(/,/g, '\\,').replace(/\r?\n/g, '\\n');

const utcStamp = (ms: number) => new Date(ms).toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '');

const dateStamp = (date: string) => date.replace(/-/g, '');

/** A short stable ID from the date and title, so re-importing updates events instead of duplicating them. */
const uid = (date: string, title: string) => {
  let h = 5381;
  for (const ch of `${date}|${title}`) h = ((h * 33) ^ ch.codePointAt(0)!) >>> 0;
  return `${date}-${h.toString(36)}`;
};

/** Fold lines longer than 75 octets, as the iCalendar spec requires. */
const fold = (line: string) => {
  const bytes = new TextEncoder().encode(line);
  if (bytes.length <= 75) return line;
  const parts: string[] = [];
  let current = '';
  let size = 0;
  for (const char of line) {
    const charSize = new TextEncoder().encode(char).length;
    const limit = parts.length === 0 ? 75 : 74;
    if (size + charSize > limit) {
      parts.push(current);
      current = '';
      size = 0;
    }
    current += char;
    size += charSize;
  }
  parts.push(current);
  return parts.join('\r\n ');
};

export const GET: APIRoute = async () => {
  const entry = await getEntry('trip', 'trip');
  if (!entry) throw new Error('Could not load src/data/trip.yaml');
  const trip = entry.data;
  const stamp = utcStamp(Date.now());

  const lines = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//frisco-trip-timeline//EN',
    'CALSCALE:GREGORIAN',
    `X-WR-CALNAME:${escapeText(trip.title)}`,
  ];

  for (const day of trip.days) {
    const windows = eventWindows(day.date, day.events, trip.timezone);
    day.events.forEach((event, i) => {
      const w = windows[i];
      const location = event.private ? undefined : (event.address ?? event.place);
      const description = [event.notes, event.link].filter(Boolean).join('\n');
      lines.push(
        'BEGIN:VEVENT',
        `UID:${uid(day.date, `${event.time ?? event.when ?? ''}|${event.title}`)}@frisco-trip-timeline`,
        `DTSTAMP:${stamp}`,
        ...(w
          ? [`DTSTART:${utcStamp(w.start)}`, `DTEND:${utcStamp(w.end)}`]
          : [`DTSTART;VALUE=DATE:${dateStamp(day.date)}`, `DTEND;VALUE=DATE:${dateStamp(nextDate(day.date))}`]),
        `SUMMARY:${escapeText(event.title)}`,
        ...(location ? [`LOCATION:${escapeText(location)}`] : []),
        ...(description ? [`DESCRIPTION:${escapeText(description)}`] : []),
        ...(event.link ? [`URL:${event.link}`] : []),
        'END:VEVENT',
      );
    });
  }

  lines.push('END:VCALENDAR');

  return new Response(lines.map(fold).join('\r\n') + '\r\n', {
    headers: { 'Content-Type': 'text/calendar; charset=utf-8' },
  });
};
