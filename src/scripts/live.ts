/**
 * Live view while a trip is on: the status plate counts down or points to today, plans are marked
 * past / now / up next, a red dotted line marks the current time, and a "Jump to now" sign appears
 * when that line is off screen. Not started once the trip is marked complete.
 */
import { whenMinutes } from '../lib/when';

const MINUTE = 60_000;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;
/** An overnight sign counts as over at noon the next day. */
const NIGHT_OVER_AFTER = 12 * HOUR;
/** Keep the now-line this far above the bottom edge, clear of the Jump to now sign. */
const JUMP_SIGN_CLEARANCE_PX = 110;
/** Jump to now puts the line this far down the screen. */
const JUMP_TARGET_SHARE = 0.4;

const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? '' : 's'}`;

/** Starts the live view and returns a function that refreshes it (for when the tab comes back). */
export function startLive(): () => void {
  const body = document.body.dataset;
  const tripStart = Number(body.tripStart);
  const tripEnd = Number(body.tripEnd);
  const status = document.querySelector<HTMLAnchorElement>('[data-status]');
  const days = [...document.querySelectorAll<HTMLElement>('.day')];
  const stops = [...document.querySelectorAll<HTMLElement>('.stop')];
  const jumpNow = document.querySelector<HTMLButtonElement>('[data-jump-now]');
  const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
  const clockFormat = new Intl.DateTimeFormat('en-US', { timeZone: body.timezone, hour: 'numeric', minute: '2-digit' });

  const dayStartOf = (day: HTMLElement) => Number(day.dataset.dayStart);
  // When each day ends: local midnight before the next day.
  const dayEnd = new Map(days.map((day, i) => [day, i + 1 < days.length ? dayStartOf(days[i + 1]) : tripEnd]));

  function currentDayNumber(now: number) {
    let n = 1;
    days.forEach((day, i) => {
      if (dayStartOf(day) <= now) n = i + 1;
    });
    return n;
  }

  /* ── Status plate and past / now / up next ── */
  function updateStates() {
    const now = Date.now();
    const during = now >= tripStart && now < tripEnd;

    if (status) {
      if (now < tripStart) {
        const ms = tripStart - now;
        status.textContent =
          ms > DAY ? `${plural(Math.ceil(ms / DAY), 'day')} to go` : `Starts in ${plural(Math.max(1, Math.ceil(ms / HOUR)), 'hour')}`;
        status.href = '#day-1';
      } else if (during) {
        const n = currentDayNumber(now);
        status.textContent = `Go to today's plans (day ${n})`;
        status.href = `#day-${n}`;
      } else {
        status.textContent = 'Trip complete';
        status.href = '#day-1';
      }
      status.hidden = false;
    }

    let nextFound = false;
    for (const stop of stops) {
      let state = '';
      if (!stop.dataset.start) {
        // Plans without a clock time ("All day", "Morning") fade once their day is over.
        const end = dayEnd.get(stop.closest<HTMLElement>('.day')!) ?? tripEnd;
        if (during && now >= end) state = 'past';
      } else if (during) {
        const start = Number(stop.dataset.start);
        const end = Number(stop.dataset.end);
        if (now >= end) state = 'past';
        else if (now >= start) state = 'now';
        else if (!nextFound) {
          state = 'next';
          nextFound = true;
        }
      }
      if (state) stop.dataset.state = state;
      else delete stop.dataset.state;
      const label = stop.querySelector('[data-live-label]');
      if (label) label.textContent = state === 'now' ? 'Now' : state === 'next' ? 'Up next' : '';
    }

    for (const night of document.querySelectorAll<HTMLElement>('.night')) {
      const end = (dayEnd.get(night.closest<HTMLElement>('.day')!) ?? tripEnd) + NIGHT_OVER_AFTER;
      if (during && now >= end) night.dataset.state = 'past';
      else delete night.dataset.state;
    }
  }

  /* ── Red dotted line at the current time ── */
  const nowLine = document.createElement('div');
  nowLine.className = 'now-line';
  nowLine.setAttribute('role', 'img');

  /** A plan's start: its clock time, else a typical hour for words like "Morning". */
  function approxStart(stop: HTMLElement, dayStart: number): number | null {
    if (stop.dataset.start) return Number(stop.dataset.start);
    const minutes = whenMinutes(stop.dataset.when);
    return minutes === null || Number.isNaN(dayStart) ? null : dayStart + minutes * MINUTE;
  }

  function placeNowLine() {
    const now = Date.now();
    // The road to mark: the one with a plan happening now, else today's.
    const current = document.querySelector<HTMLElement>('.stop[data-state="now"]');
    let road = current?.closest<HTMLElement>('.road') ?? null;
    if (!road && now >= tripStart && now < tripEnd) {
      road = days[currentDayNumber(now) - 1]?.querySelector<HTMLElement>('.road') ?? null;
    }
    const all = road ? [...road.querySelectorAll<HTMLElement>('.stop')] : [];
    const dayStart = Number(road?.closest<HTMLElement>('.day')?.dataset.dayStart);
    const starts = all.map((s) => approxStart(s, dayStart));
    if (!road || !all.length || starts.every((t) => t === null)) {
      nowLine.remove();
      return;
    }
    let top: number;
    const inside = all.find((s) => s.dataset.start && now >= Number(s.dataset.start) && now < Number(s.dataset.end));
    if (inside) {
      // Partway through the plan, in proportion to how much of it has passed.
      const start = Number(inside.dataset.start);
      const fraction = (now - start) / (Number(inside.dataset.end) - start);
      top = inside.offsetTop + Math.min(Math.max(fraction, 0), 1) * inside.offsetHeight;
    } else {
      // Just above the first plan that hasn't started yet.
      const nextIndex = starts.findIndex((t) => t !== null && t > now);
      const last = all[all.length - 1];
      top = nextIndex >= 0 ? all[nextIndex].offsetTop : last.offsetTop + last.offsetHeight;
    }
    nowLine.style.top = `${Math.round(top)}px`;
    nowLine.setAttribute('aria-label', `Current time, ${clockFormat.format(now)}`);
    if (nowLine.parentElement !== road) road.append(nowLine);
  }

  /* ── Jump to now: shown while the now-line is off screen ── */
  function updateJumpNow() {
    if (!jumpNow) return;
    if (!nowLine.isConnected) {
      jumpNow.hidden = true;
      return;
    }
    const top = nowLine.getBoundingClientRect().top;
    const navBottom = document.querySelector('.day-nav')?.getBoundingClientRect().bottom ?? 0;
    const onScreen = top >= navBottom && top <= window.innerHeight - JUMP_SIGN_CLEARANCE_PX;
    jumpNow.hidden = false;
    jumpNow.dataset.shown = String(!onScreen);
    jumpNow.tabIndex = onScreen ? -1 : 0;
    if (!onScreen) jumpNow.dataset.dir = top < navBottom ? 'up' : 'down';
  }

  jumpNow?.addEventListener('click', () => {
    const y = nowLine.getBoundingClientRect().top + window.scrollY - window.innerHeight * JUMP_TARGET_SHARE;
    window.scrollTo({ top: Math.max(0, y), behavior: reduceMotion.matches ? 'auto' : 'smooth' });
  });

  let jumpFrame = 0;
  window.addEventListener(
    'scroll',
    () => {
      cancelAnimationFrame(jumpFrame);
      jumpFrame = requestAnimationFrame(updateJumpNow);
    },
    { passive: true },
  );

  function refresh() {
    updateStates();
    placeNowLine();
    updateJumpNow();
  }

  refresh();
  setInterval(refresh, MINUTE);
  new ResizeObserver(() => {
    placeNowLine();
    updateJumpNow();
  }).observe(document.querySelector('main') as HTMLElement);
  return refresh;
}
