/*
 * Import upcoming plans from the family plans board (plans.yaylinda.com)
 * into src/data/plans.json.
 *
 *   node scripts/import-plans.cjs
 *
 * The board renders its plans with JavaScript, so this loads it in headless
 * Chromium (Playwright), reads the "Main plan" agenda exactly as a visitor
 * sees it, and converts each tile into the event shape trip.yaml uses.
 * It only reads the board; it never clicks, moves, rates, or saves anything.
 *
 * The site merges plans.json into the trip for any date that trip.yaml
 * doesn't already cover (see src/content.config.ts). Re-run this whenever
 * the board changes, then rebuild.
 */
const { chromium } = require('playwright');
const fs = require('node:fs');
const path = require('node:path');

const BOARD_URL = 'https://plans.yaylinda.com/';
const OUT = path.join(__dirname, '..', 'src', 'data', 'plans.json');

const clean = (s, { prose = false } = {}) => {
  let out = (s ?? '').replace(/ /g, ' ').replace(/\s+/g, ' ').trim();
  // In sentences, "5 p.m. These…" or a closing "p.m." also ends the sentence: keep that period.
  if (prose) out = out.replace(/\b([ap])\.m\.(?=\s+[A-Z]|$)/g, (_, ap) => `${ap.toUpperCase()}M.`);
  return out.replace(/a\.m\./g, 'AM').replace(/p\.m\./g, 'PM');
};

/** "3:30–4:30 PM" | "6:30 PM" | "From 4 PM" | "By 11 AM" | "After 11 PM" → times; anything else → a label. */
function parseTime(label) {
  const m = label.match(
    /^(?:(From|By|After)\s+)?(\d{1,2})(?::(\d{2}))?\s*(AM|PM)?(?:\s*[–-]\s*(\d{1,2})(?::(\d{2}))?\s*(AM|PM))?$/,
  );
  if (!m) return { when: label };
  const [, prefix, h1, m1 = '00', ap1, h2, m2 = '00', ap2] = m;
  const to24 = (h, ap) => {
    let n = Number(h) % 12;
    if (ap === 'PM') n += 12;
    return String(n).padStart(2, '0');
  };
  const startAp = ap1 ?? ap2;
  if (!startAp) return { when: label };
  const result = { time: `${to24(h1, startAp)}:${m1}` };
  if (h2) result.end = `${to24(h2, ap2)}:${m2}`;
  if (prefix) result.when = label; // keep "By 11 AM" / "After 11 PM" wording visible
  return result;
}

const CATEGORY_RULES = [
  [/hockey|gun club/, 'sports'],
  [/flight|airport|pickup|ride to/, 'travel'],
  [/mamani|melting pot|dinner|lunch|coffee|burger|bakery|boba|pastr|sweet hut|pizza|fish and chips/, 'food'],
  [/hexed|movie|cinemark|showtime/, 'nightlife'],
  [/museum|library/, 'sights'],
  [/buc-ee/, 'shopping'],
  [/games/, 'family'],
  [/airbnb|hotel|check-?in|checkout|check out/, 'stay'],
];

// Details only decide the category for these, so a passing mention ("before the pickup",
// "stays at the Airbnb") doesn't turn an activity into travel or a stay.
const DETAIL_CATEGORIES = new Set(['food', 'sports', 'sights', 'shopping', 'nightlife']);

function category(tile) {
  const text = `${tile.title} ${tile.detail} ${tile.address}`.toLowerCase();
  // Title wins over details, so "Games at the Airbnb" is family, not stay.
  for (const [re, cat] of CATEGORY_RULES) if (re.test(tile.title.toLowerCase())) return cat;
  for (const [re, cat] of CATEGORY_RULES) if (DETAIL_CATEGORIES.has(cat) && re.test(text)) return cat;
  return 'other';
}

function toEvent(tile) {
  const status = { Set: 'set', Tentative: 'tentative', Optional: 'optional' }[tile.badge];
  const parts = tile.address.split(' · ').map((s) => s.trim()).filter(Boolean);
  const event = {
    ...parseTime(tile.time),
    title: tile.title,
    category: category(tile),
    ...(status ? { status } : {}),
    ...(parts.length > 1 ? { place: parts[0] } : {}),
    ...(parts.length ? { address: parts[parts.length - 1] } : {}),
    ...(tile.detail ? { notes: tile.detail } : {}),
    ...(tile.maps.length ? { maps: tile.maps } : {}),
    ...(/reservation (confirmed|for)/i.test(tile.detail) ? { booked: true } : {}),
  };
  return event;
}

/** Name a day after its main set plan: the first timed one by category priority, else the first set plan. */
const HEADLINE_PRIORITY = ['sports', 'food', 'sights', 'family', 'nightlife', 'travel'];
function dayTitle(events, weekday) {
  const set = events.filter((e) => e.status === 'set');
  const timed = set.filter((e) => e.time && !e.when);
  const headline =
    HEADLINE_PRIORITY.map((cat) => timed.find((e) => e.category === cat)).find(Boolean) ?? set[0] ?? events[0];
  return headline ? headline.title : `${weekday} plans`;
}

(async () => {
  const browser = await chromium.launch();
  const page = await browser.newPage();
  const writes = [];
  page.on('request', (r) => r.method() !== 'GET' && writes.push(`${r.method()} ${r.url()}`));
  await page.goto(BOARD_URL, { waitUntil: 'networkidle' });
  await page.waitForSelector('#board .lane', { state: 'attached' });

  const agenda = await page.evaluate(() => {
    const sel = document.querySelector('#scenario');
    return sel ? sel.options[sel.selectedIndex]?.textContent?.trim() : '';
  });

  const lanes = await page.evaluate(() =>
    [...document.querySelectorAll('#board .lane')].map((lane) => ({
      date: lane.dataset.date ?? '',
      day: lane.dataset.day ?? '',
      weekday: lane.querySelector('.laneHead h3')?.textContent ?? '',
      tiles: [...lane.querySelectorAll('article.tile')].map((t) => ({
        id: t.id,
        time: t.querySelector('.tileTime .time')?.textContent ?? '',
        badge: t.querySelector('.tileTime .badge')?.textContent ?? '',
        title: t.querySelector('h4')?.textContent ?? '',
        address: t.querySelector('.address')?.textContent ?? '',
        detail: t.querySelector('.tileDetail')?.textContent ?? '',
        maps: [...t.querySelectorAll('a.mapLink')].map((a) => ({ label: a.textContent, url: a.href })),
      })),
    })),
  );
  await browser.close();

  if (writes.length) throw new Error(`Refusing to continue: the import made non-GET requests: ${writes.join(', ')}`);

  const tidy = (t) => ({
    ...t,
    time: clean(t.time),
    badge: clean(t.badge),
    title: clean(t.title),
    address: clean(t.address),
    detail: clean(t.detail, { prose: true }),
    maps: t.maps.map((m) => ({ label: clean(m.label), url: m.url })),
  });

  const days = lanes
    .filter((l) => /^\d{4}-\d{2}-\d{2}$/.test(l.date))
    .map((l) => {
      const events = l.tiles.map(tidy).map(toEvent);
      return { date: l.date, title: dayTitle(events, clean(l.weekday)), events };
    })
    // The board shows every trip day, even ones with nothing planned; skip those.
    .filter((d) => d.events.length > 0);

  const ideas = lanes
    .filter((l) => !/^\d{4}-\d{2}-\d{2}$/.test(l.date))
    .flatMap((l) => l.tiles.map(tidy).map(toEvent));

  const out = { source: BOARD_URL, agenda, importedAt: new Date().toISOString(), days, ideas };
  fs.writeFileSync(OUT, JSON.stringify(out, null, 2) + '\n');
  console.log(`Wrote ${path.relative(process.cwd(), OUT)}: agenda "${agenda}", ${days.length} days, ${ideas.length} ideas.`);
  for (const d of days) console.log(`  ${d.date}  ${d.title}  (${d.events.length} plans)`);
})().catch((err) => {
  console.error(err);
  process.exit(1);
});
