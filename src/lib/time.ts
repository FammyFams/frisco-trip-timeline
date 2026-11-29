const DEFAULT_LENGTH_MIN = 90;

/** Minutes that `timeZone` is ahead of UTC at the given instant (negative for the Americas). */
function offsetMinutes(epochMs: number, timeZone: string): number {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone,
    hourCycle: 'h23',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  }).formatToParts(new Date(epochMs));
  const get = (type: string) => Number(parts.find((p) => p.type === type)?.value);
  const asUtc = Date.UTC(get('year'), get('month') - 1, get('day'), get('hour'), get('minute'), get('second'));
  return Math.round((asUtc - epochMs) / 60_000);
}

/** Epoch ms for a wall-clock date + time in a given IANA time zone (DST-safe). */
export function zonedEpoch(date: string, time: string, timeZone: string): number {
  const naive = Date.parse(`${date}T${time}:00Z`);
  let epoch = naive - offsetMinutes(naive, timeZone) * 60_000;
  const corrected = naive - offsetMinutes(epoch, timeZone) * 60_000;
  if (corrected !== epoch) epoch = corrected;
  return epoch;
}

/** "09:00" → "9:00 AM" */
export function formatClock(time: string): string {
  const [h, m] = time.split(':').map(Number);
  const suffix = h < 12 ? 'AM' : 'PM';
  return `${h % 12 || 12}:${String(m).padStart(2, '0')} ${suffix}`;
}

function asUtcDate(date: string) {
  return new Date(`${date}T12:00:00Z`);
}

/** "2026-12-18" → "Friday, December 18" */
export function formatLongDate(date: string): string {
  return asUtcDate(date).toLocaleDateString('en-US', {
    timeZone: 'UTC',
    weekday: 'long',
    month: 'long',
    day: 'numeric',
  });
}

/** "2026-12-18" → { weekday: "Fri", day: "18", month: "Dec" } */
export function dateParts(date: string) {
  const d = asUtcDate(date);
  const fmt = (opts: Intl.DateTimeFormatOptions) => d.toLocaleDateString('en-US', { timeZone: 'UTC', ...opts });
  return { weekday: fmt({ weekday: 'short' }), day: fmt({ day: 'numeric' }), month: fmt({ month: 'short' }) };
}

/** "Dec 18 – 20, 2026", or "Dec 30, 2026 – Jan 2, 2027" across years. */
export function formatRange(start: string, end: string): string {
  const a = asUtcDate(start);
  const b = asUtcDate(end);
  const opts = { timeZone: 'UTC' } as const;
  const sameYear = a.getUTCFullYear() === b.getUTCFullYear();
  const sameMonth = sameYear && a.getUTCMonth() === b.getUTCMonth();
  const month = (d: Date) => d.toLocaleDateString('en-US', { ...opts, month: 'short' });
  if (start === end) return `${month(a)} ${a.getUTCDate()}, ${a.getUTCFullYear()}`;
  if (sameMonth) return `${month(a)} ${a.getUTCDate()} – ${b.getUTCDate()}, ${b.getUTCFullYear()}`;
  if (sameYear) return `${month(a)} ${a.getUTCDate()} – ${month(b)} ${b.getUTCDate()}, ${b.getUTCFullYear()}`;
  return `${month(a)} ${a.getUTCDate()}, ${a.getUTCFullYear()} – ${month(b)} ${b.getUTCDate()}, ${b.getUTCFullYear()}`;
}

function nextDate(date: string): string {
  const d = new Date(`${date}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + 1);
  return d.toISOString().slice(0, 10);
}

/**
 * Start/end instants for each timed event in a day. An event without an `end`
 * runs until the next timed event, but at most 90 minutes.
 */
export function eventWindows(
  date: string,
  events: { time?: string; end?: string }[],
  timeZone: string,
): ({ start: number; end: number } | null)[] {
  const starts = events.map((e) => (e.time ? zonedEpoch(date, e.time, timeZone) : null));
  return events.map((e, i) => {
    const start = starts[i];
    if (start === null) return null;
    if (e.end) {
      let end = zonedEpoch(date, e.end, timeZone);
      if (end <= start) end = zonedEpoch(nextDate(date), e.end, timeZone); // runs past midnight
      return { start, end };
    }
    const following = starts.slice(i + 1).find((s): s is number => s !== null && s > start);
    return { start, end: Math.min(following ?? Infinity, start + DEFAULT_LENGTH_MIN * 60_000) };
  });
}

/** Local midnight at the start of `first` through local midnight after `last`. */
export function tripWindow(first: string, last: string, timeZone: string) {
  return { start: zonedEpoch(first, '00:00', timeZone), end: zonedEpoch(nextDate(last), '00:00', timeZone) };
}
