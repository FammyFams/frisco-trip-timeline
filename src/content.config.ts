import { defineCollection } from 'astro:content';
import { file } from 'astro/loaders';
import { z } from 'astro/zod';
import { parse } from 'yaml';
import { categories } from './lib/categories';
import plans from './data/plans.json';

const clock = z
  .string()
  .regex(/^([01]\d|2[0-3]):[0-5]\d$/, 'Use 24-hour time in quotes, like "09:00" or "18:30"');

const event = z.object({
  /** Start time, 24-hour "HH:MM". Leave out for flexible / anytime plans. */
  time: clock.optional(),
  /** Optional end time, 24-hour "HH:MM". */
  end: clock.optional(),
  /** Loose timing in words, like "Morning" or "After 11 PM". Shown instead of an end time. */
  when: z.string().optional(),
  title: z.string(),
  category: z.enum(categories).default('other'),
  /** set (default), tentative, or optional. Tentative and optional plans get a tag. */
  status: z.enum(['set', 'tentative', 'optional']).default('set'),
  /** Place name. Becomes a Google Maps link. */
  place: z.string().optional(),
  /** Exact address, if the place name alone won't find it on a map. */
  address: z.string().optional(),
  /** A Google Maps place ID, so the Maps button opens the exact spot. */
  placeId: z.string().optional(),
  /** A private place (a home, the Airbnb): no map button. */
  private: z.boolean().default(false),
  /** Explicit map links (for example two places in one plan). Used instead of the place link. */
  maps: z.array(z.object({ label: z.string(), url: z.url() })).default([]),
  notes: z.string().optional(),
  /** Website, ticket page, or reservation link. */
  link: z.url().optional(),
  /** Show a "Booked" tag once tickets or reservations are confirmed. */
  booked: z.boolean().default(false),
});

/** Where you slept that night. Shown as an overnight sign that carries the road into the next day. */
const night = z.object({
  name: z.string(),
  /** Place to search on Google Maps, if different from the name. */
  place: z.string().optional(),
  /** Full address or search, used as is for the map (no destination added). */
  address: z.string().optional(),
  placeId: z.string().optional(),
  /** A private home: no map button. */
  private: z.boolean().default(false),
});

const day = z.object({
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Use YYYY-MM-DD, like 2026-12-18'),
  title: z.string(),
  summary: z.string().optional(),
  events: z.array(event).default([]),
  night: night.optional(),
});

type PlanEvent = { title: string; private?: boolean; place?: string; address?: string; placeId?: string; maps?: unknown[] };
type PlanDay = { date: string; title: string; events: PlanEvent[] };
type KnownPlace = { match: string; place: string; placeId?: string; address?: string };

/** Fill in a known place (like the Airbnb) on any plan whose title mentions it and has no place of its own. */
function withKnownPlace(known: KnownPlace[]) {
  return (event: PlanEvent): PlanEvent => {
    if (event.private || event.place || event.address || event.placeId || event.maps?.length) return event;
    const hit = known.find((k) => event.title.toLowerCase().includes(k.match.toLowerCase()));
    if (!hit) return event;
    const { match: _match, ...fields } = hit;
    return { ...event, ...fields };
  };
}

/**
 * trip.yaml is the hand-edited record. plans.json comes from the family plans
 * board (scripts/import-plans.cjs). Board days are added only for dates
 * trip.yaml doesn't already have, so what actually happened always wins.
 */
/** Rough order for plans: clock time if there is one, else a typical hour for words like "Morning". */
const WHEN_MINUTES: [RegExp, number][] = [
  [/late morning/i, 10 * 60],
  [/early/i, 5 * 60],
  [/all day/i, 0],
  [/morning/i, 8 * 60],
  [/daytime/i, 9 * 60],
  [/mid-?afternoon/i, 14 * 60],
  [/noon|midday/i, 12 * 60],
  [/afternoon/i, 13 * 60],
  [/evening|after dinner/i, 19 * 60],
  [/dinner/i, 18 * 60],
  [/night|late/i, 22 * 60],
];
function knownKey(e: { time?: string; when?: string }): number | null {
  if (e.time) {
    const [h, m] = e.time.split(':').map(Number);
    return h * 60 + m;
  }
  return WHEN_MINUTES.find(([re]) => re.test(e.when ?? ''))?.[1] ?? null;
}
const sortKey = (e: { time?: string; when?: string }) => knownKey(e) ?? 24 * 60;

function mergeTrip(text: string) {
  const { knownPlaces = [], nights = {}, ...trip } = parse(text) ?? {};
  const fill = withKnownPlace(knownPlaces);
  const boardSummary = 'From the family plans board. Plans may still change.';
  const boardDays = new Map((plans.days as PlanDay[]).map((d) => [d.date, d]));
  // A day marked `addToBoard: true` adds its plans to that date's board day instead of replacing it.
  const days: PlanDay[] = (trip.days ?? []).map((d: PlanDay & { addToBoard?: boolean }) => {
    const { addToBoard, ...day } = d;
    const board = addToBoard ? boardDays.get(String(day.date)) : undefined;
    if (!board) return day;
    // A plan here with the same title as a board plan updates that plan (say, to give it a real time),
    // or drops it with `skip: true`.
    const own = (day.events ?? []) as (PlanEvent & { time?: string; when?: string; skip?: boolean })[];
    const sameTitle = (a: PlanEvent, b: PlanEvent) => a.title.toLowerCase() === b.title.toLowerCase();
    const skipped = own.filter((e) => e.skip);
    const updated = board.events.filter((b) => !skipped.some((e) => sameTitle(e, b))).map((b) => {
      const mine = own.find((e) => sameTitle(e, b));
      if (!mine) return b;
      const { when, ...rest } = { ...b, ...mine } as typeof mine;
      return mine.time && !mine.when ? rest : { ...rest, when };
    });
    const added = own.filter((e) => !e.skip && !board.events.some((b) => sameTitle(e, b)));
    const events = [...updated, ...added] as { time?: string; when?: string }[];
    const keys = new Map<object, number>(updated.map((e) => [e, sortKey(e)]));
    // A plan here with no time and no known word ("After checkout") follows the plan listed before it.
    let last = -1;
    for (const e of own.filter((o) => !o.skip)) {
      const merged = updated.find((b) => sameTitle(b, e));
      const k = merged ? keys.get(merged)! : (knownKey(e) ?? last + 0.01);
      if (!merged) keys.set(e, k);
      last = k;
    }
    // Same rough time: a plan with a clock time goes first.
    const order = (a: (typeof events)[number], b: (typeof events)[number]) =>
      keys.get(a)! - keys.get(b)! || Number(!a.time) - Number(!b.time);
    return { summary: boardSummary, ...board, ...day, events: events.sort(order) };
  });
  const covered = new Set(days.map((d) => String(d.date)));
  const upcoming = (plans.days as PlanDay[])
    .filter((d) => !covered.has(d.date))
    .map((d) => ({ ...d, summary: boardSummary }));
  return {
    id: 'trip',
    ...trip,
    days: [...days, ...upcoming]
      .sort((a, b) => String(a.date).localeCompare(String(b.date)))
      .map((d) => ({ ...d, events: d.events.map(fill), ...(nights[d.date] ? { night: nights[d.date] } : {}) })),
    ideas: (trip.ideas ?? []).map(fill),
  };
}

const trip = defineCollection({
  loader: file('src/data/trip.yaml', { parser: (text) => [mergeTrip(text)] }),
  schema: z.object({
    title: z.string(),
    subtitle: z.string().optional(),
    destination: z.string(),
    /** IANA time zone used for the live "happening now" highlights. */
    timezone: z.string().default('America/Chicago'),
    /** Shows a banner saying this is placeholder data. */
    sample: z.boolean().default(false),
    /** Optional note shown above the timeline, e.g. what's still missing. */
    note: z.string().optional(),
    homeBase: z
      .object({
        name: z.string(),
        address: z.string().optional(),
      })
      .optional(),
    days: z.array(day).min(1),
    /** Unscheduled ideas, shown after the days. */
    ideas: z.array(event).default([]),
    /** Things to do on a future trip, shown as a plain list after the days. */
    nextTime: z.array(z.string()).default([]),
    /** The trip is over: no live highlights, now-line, or "Jump to now", and nothing fades. */
    complete: z.boolean().default(false),
    /** A thank-you sign at the end of the road. */
    thanks: z.object({ to: z.string(), text: z.string() }).optional(),
  }),
});

export const collections = { trip };
