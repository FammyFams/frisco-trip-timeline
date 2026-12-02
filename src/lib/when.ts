/**
 * Loose timing words on plans without a clock time ("Morning", "After dinner").
 * One table for the whole site: sorting plans at build time, the marker icon,
 * and placing the now-line in the browser all read it.
 */

/** Rough start in minutes after midnight. Checked in order, so specific phrases come first. */
const WHEN_MINUTES: [RegExp, number][] = [
  [/all day/i, 0],
  [/late morning/i, 10 * 60],
  [/early afternoon/i, 13 * 60],
  [/mid-?afternoon/i, 14 * 60],
  [/late afternoon/i, 16 * 60],
  [/early/i, 5 * 60],
  [/morning/i, 8 * 60],
  [/daytime/i, 9 * 60],
  [/noon|midday/i, 12 * 60],
  [/afternoon/i, 13 * 60],
  [/evening|after dinner/i, 19 * 60],
  [/dinner/i, 18 * 60],
  [/night|late|after 1[01]/i, 22 * 60],
];

/** Minutes after midnight for a loose word like "Morning", or null if it isn't one we know. */
export function whenMinutes(when: string | undefined): number | null {
  if (!when) return null;
  return WHEN_MINUTES.find(([re]) => re.test(when))?.[1] ?? null;
}

/** "09:30" → 570 */
export function clockMinutes(time: string): number {
  const [h, m] = time.split(':').map(Number);
  return h * 60 + m;
}

/** Rough start of a plan in minutes after midnight: its clock time, else its loose word, else null. */
export function planMinutes(plan: { time?: string; when?: string }): number | null {
  return plan.time ? clockMinutes(plan.time) : whenMinutes(plan.when);
}
