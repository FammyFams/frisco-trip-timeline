/**
 * The date bar at the top: a small yellow dot slides along under the dates as you scroll through
 * the days, the bar slides with it, and the day you're in is highlighted.
 */
const EASE = 0.15; // share of the remaining distance covered each frame
const SETTLE_PX = 0.5;

export function startDayBar() {
  const navList = document.querySelector<HTMLElement>('.day-nav ol');
  const dot = document.querySelector<HTMLElement>('[data-traveled]');
  const sections = [...document.querySelectorAll<HTMLElement>('.day, .next-time')];
  if (!navList || !dot || sections.length === 0) return;
  const links = new Map(
    [...navList.querySelectorAll<HTMLAnchorElement>('a')].map((a) => [a.hash.slice(1), a]),
  );
  const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
  let gap = parseFloat(getComputedStyle(navList).columnGap) || 0;

  let current: HTMLAnchorElement | undefined;
  function setCurrent(link: HTMLAnchorElement | undefined) {
    if (link === current) return;
    current = link;
    for (const a of links.values()) a.removeAttribute('aria-current');
    link?.setAttribute('aria-current', 'true');
  }

  // Where the dot belongs: as far along the bar as the middle of the screen is through the trip.
  // Each day's stretch runs from the middle of the gap before its date to the middle of the gap
  // after it, so the dot never jumps between dates.
  function measure() {
    const mid = window.innerHeight / 2;
    let index = 0;
    let part = 0;
    for (let i = 0; i < sections.length; i++) {
      const r = sections[i].getBoundingClientRect();
      if (r.top > mid) break;
      index = i;
      part = Math.min(1, Math.max(0, (mid - r.top) / r.height));
    }
    const beforeTrip = sections[0].getBoundingClientRect().top > mid;
    const link = links.get(sections[index].id);
    if (!link) return null;
    const x = beforeTrip ? link.offsetLeft : link.offsetLeft - gap / 2 + part * (link.offsetWidth + gap);
    return { x, link: beforeTrip ? undefined : link, beforeTrip };
  }

  let target = 0;
  let shown: number | null = null;
  let frame = 0;

  function place(x: number) {
    dot!.style.transform = `translateX(${x}px)`;
    dot!.dataset.x = x.toFixed(1);
    navList!.scrollLeft = x - navList!.clientWidth / 2;
  }

  // Ease toward the target instead of snapping, so the dot and the bar glide.
  function glide() {
    frame = 0;
    if (shown === null) return;
    const diff = target - shown;
    shown = reduceMotion.matches || Math.abs(diff) < SETTLE_PX ? target : shown + diff * EASE;
    place(shown);
    if (shown !== target) frame = requestAnimationFrame(glide);
  }

  function update() {
    const spot = measure();
    if (!spot) return;
    dot!.hidden = spot.beforeTrip; // no dot until you reach day 1
    setCurrent(spot.link);
    target = spot.x;
    if (shown === null) {
      shown = target; // first paint: start in place
      place(shown);
    } else if (!frame) {
      frame = requestAnimationFrame(glide);
    }
  }

  update();
  // Measure at most once per frame, however many scroll events arrive.
  let measurePending = false;
  window.addEventListener(
    'scroll',
    () => {
      if (measurePending) return;
      measurePending = true;
      requestAnimationFrame(() => {
        measurePending = false;
        update();
      });
    },
    { passive: true },
  );
  new ResizeObserver(() => {
    gap = parseFloat(getComputedStyle(navList).columnGap) || 0;
    update();
  }).observe(document.querySelector('main') as HTMLElement);
}
