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

const day = z.object({
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Use YYYY-MM-DD, like 2026-12-18'),
  title: z.string(),
  summary: z.string().optional(),
  events: z.array(event).default([]),
});

type PlanDay = { date: string; title: string; events: unknown[] };

/**
 * trip.yaml is the hand-edited record. plans.json comes from the family plans
 * board (scripts/import-plans.cjs). Board days are added only for dates
 * trip.yaml doesn't already have, so what actually happened always wins.
 */
function mergeTrip(text: string) {
  const trip = parse(text) ?? {};
  const days: PlanDay[] = trip.days ?? [];
  const covered = new Set(days.map((d) => String(d.date)));
  const upcoming = (plans.days as PlanDay[])
    .filter((d) => !covered.has(d.date))
    .map((d) => ({ ...d, summary: 'From the family plans board. Plans may still change.' }));
  return {
    id: 'trip',
    ...trip,
    days: [...days, ...upcoming].sort((a, b) => String(a.date).localeCompare(String(b.date))),
    ideas: [...(trip.ideas ?? []), ...plans.ideas],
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
  }),
});

export const collections = { trip };
