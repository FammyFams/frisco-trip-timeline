import { defineCollection } from 'astro:content';
import { file } from 'astro/loaders';
import { z } from 'astro/zod';
import { parse } from 'yaml';

export const categories = [
  'travel',
  'stay',
  'food',
  'sights',
  'sports',
  'family',
  'shopping',
  'nightlife',
] as const;

export type Category = (typeof categories)[number];

const clock = z
  .string()
  .regex(/^([01]\d|2[0-3]):[0-5]\d$/, 'Use 24-hour time in quotes, like "09:00" or "18:30"');

const event = z.object({
  /** Start time, 24-hour "HH:MM". Leave out for flexible / anytime plans. */
  time: clock.optional(),
  /** Optional end time, 24-hour "HH:MM". */
  end: clock.optional(),
  title: z.string(),
  category: z.enum(categories).default('sights'),
  /** Place name. Becomes a Google Maps link. */
  place: z.string().optional(),
  /** Exact address, if the place name alone won't find it on a map. */
  address: z.string().optional(),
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

// The whole trip lives in one YAML file, so it's easy to edit by hand.
const trip = defineCollection({
  loader: file('src/data/trip.yaml', {
    parser: (text) => [{ id: 'trip', ...parse(text) }],
  }),
  schema: z.object({
    title: z.string(),
    subtitle: z.string().optional(),
    destination: z.string(),
    /** IANA time zone used for the live "happening now" highlights. */
    timezone: z.string().default('America/Chicago'),
    /** Shows a banner saying this is placeholder data. */
    sample: z.boolean().default(false),
    homeBase: z
      .object({
        name: z.string(),
        address: z.string().optional(),
      })
      .optional(),
    days: z.array(day).min(1),
  }),
});

export const collections = { trip };
