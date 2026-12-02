import { defineCollection } from 'astro:content';
import { file } from 'astro/loaders';
import { z } from 'astro/zod';
import { parse } from 'yaml';
import { categories } from './lib/categories';
import plans from './data/plans.json';
import { planMinutes } from './lib/when';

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
  /** A picture in the background of the day, like the Thanksgiving turkey. */
  art: z.enum(['turkey']).optional(),
  events: z.array(event).default([]),
  night: night.optional(),
});

type PlanEvent = {
  title: string;
  time?: string;
  when?: string;
  skip?: boolean;
  private?: boolean;
  place?: string;
  address?: string;
  placeId?: string;
  maps?: unknown[];
};
type PlanDay = { date: string; title?: string; summary?: string; events: PlanEvent[] };
type KnownPlace = { match: string; place: string; placeId?: string; address?: string; category?: string };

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

const sameTitle = (a: PlanEvent, b: PlanEvent) => a.title.toLowerCase() === b.title.toLowerCase();

/**
 * One day's plans: the board's plans for that date (if the day is marked `addToBoard`), updated or
 * dropped by plans in trip.yaml with the same title, plus trip.yaml's own plans, in time order.
 */
function mergeDay(own: PlanEvent[], board: PlanEvent[]): PlanEvent[] {
  // A plan here with a board plan's title updates it (say, with a real time), or drops it with `skip: true`.
  const kept = board.filter((b) => !own.some((e) => e.skip && sameTitle(e, b)));
  const updated = kept.map((b) => {
    const mine = own.find((e) => !e.skip && sameTitle(e, b));
    if (!mine) return b;
    const { when, ...rest } = { ...b, ...mine };
    return mine.time && !mine.when ? rest : { ...rest, when };
  });
  const added = own.filter((e) => !e.skip && !board.some((b) => sameTitle(e, b)));

  // Rough order: clock time, else a typical hour for words like "Morning". A plan with neither
  // ("After checkout") follows the plan listed just before it in trip.yaml.
  const keys = new Map<PlanEvent, number>(updated.map((e) => [e, planMinutes(e) ?? 24 * 60]));
  let last = -1;
  for (const e of own.filter((o) => !o.skip)) {
    const merged = updated.find((b) => sameTitle(b, e));
    const key = merged ? keys.get(merged)! : (planMinutes(e) ?? last + 0.01);
    if (!merged) keys.set(e, key);
    last = key;
  }
  // Same rough time: the plan with a clock time goes first.
  return [...updated, ...added].sort((a, b) => keys.get(a)! - keys.get(b)! || Number(!a.time) - Number(!b.time));
}

/**
 * trip.yaml is the hand-edited record. plans.json comes from the family plans board
 * (tools/import-plans.cjs). A date in trip.yaml replaces the board's day for that date unless
 * it's marked `addToBoard: true`; board days trip.yaml doesn't mention are shown as they are.
 */
function mergeTrip(text: string) {
  const { knownPlaces = [], nights = {}, ...trip } = parse(text) ?? {};
  const fill = withKnownPlace(knownPlaces);
  const boardDays = new Map((plans.days as PlanDay[]).map((d) => [d.date, d]));
  const days: PlanDay[] = (trip.days ?? []).map((d: PlanDay & { addToBoard?: boolean }) => {
    const { addToBoard, ...day } = d;
    const board = addToBoard ? boardDays.get(String(day.date)) : undefined;
    return { title: board?.title, ...day, events: mergeDay(day.events ?? [], board?.events ?? []) };
  });
  const covered = new Set(days.map((d) => String(d.date)));
  const boardOnly = (plans.days as PlanDay[]).filter((d) => !covered.has(d.date));
  return {
    id: 'trip',
    ...trip,
    days: [...days, ...boardOnly]
      .sort((a, b) => String(a.date).localeCompare(String(b.date)))
      .map((d) => ({ ...d, events: d.events.map(fill), ...(nights[d.date] ? { night: nights[d.date] } : {}) })),
  };
}

const trip = defineCollection({
  loader: file('src/data/trip.yaml', { parser: (text) => [mergeTrip(text)] }),
  schema: z.object({
    title: z.string(),
    subtitle: z.string().optional(),
    destination: z.string(),
    /** IANA time zone for every time on the page. */
    timezone: z.string().default('America/Chicago'),
    /** A note in the "About this trip" footer, e.g. where the times came from. */
    note: z.string().optional(),
    days: z.array(day).min(1),
    /** Things to do on a future trip, shown as a plain list after the days. */
    nextTime: z.array(z.string()).default([]),
    /** The trip is over: no live highlights, now-line, or "Jump to now", and nothing fades. */
    complete: z.boolean().default(false),
    /** A thank-you sign at the end of the road. */
    thanks: z.object({ to: z.string(), text: z.string() }).optional(),
  }),
});

export const collections = { trip };
