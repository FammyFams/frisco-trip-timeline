# frisco-trip-timeline

A day-by-day timeline for a trip to Frisco, Texas. It's a static site built with [Astro](https://astro.build) and hosted on GitHub Pages.

**Live site:** https://fammyfams.github.io/frisco-trip-timeline/ (hosted on GitHub Pages; updates automatically on every push to `main`)

- Every plan shows its time, a category, notes, a Google Maps link, and an optional website or booking link.
- Before the trip, the header counts down the days. During the trip it highlights what's **happening now** and what's **up next** (in Frisco local time), and fades plans that are over.
- **Google Maps** button on every place. Plans from Google Maps Timeline open the exact spot via its place ID. Places marked `private: true` (homes, the Airbnb) get no map button.
- **Check off** plans as you do them. Check-offs are saved on that phone or computer.
- **Add trip to calendar** downloads every plan as a calendar file (`trip.ics`).
- **Trip complete.** Setting `complete: true` in `trip.yaml` turns the page into a keepsake: no now-line, no "Jump to now", and nothing fades. `thanks` adds a thank-you sign at the end of the road.
- **Always current.** When you open the page or come back to the tab, it checks `version.json` and reloads if a newer version has been published, keeping your place on the page.
- It works on phones, follows the device's light or dark mode, and prints cleanly.

The look is based on Texas highway signs; see [DESIGN.md](DESIGN.md).

## Editing the trip

The whole itinerary lives in one file: [`src/data/trip.yaml`](src/data/trip.yaml).

```yaml
days:
  - date: 2026-12-18
    title: Touchdown in Frisco
    summary: Land, settle in, and spend the evening around The Star.
    events:
      - time: "16:00"          # 24-hour, in quotes
        end: "17:30"           # optional
        title: Tour The Star
        category: sports       # travel | stay | food | sights | sports | family | shopping | nightlife | other
        place: The Star in Frisco   # becomes a Google Maps link
        notes: Reserve a tour time ahead.
        link: https://example.com   # optional website / tickets
        booked: true           # optional "Booked" tag
```

Leave out `time` for a flexible, do-it-whenever plan, and add `when: All day` (or `Morning`, and so on) to label it. The top-level `nights` list says where you slept each night; each day ends with an overnight sign that carries the road into the next morning, so you don't need a separate "night at the hotel" plan. The top-level `knownPlaces` list fills in a place, like the Airbnb at Central Square at Frisco, on every plan whose title mentions it, including plans imported from the family board. A top-level `note:` shows a short message above the timeline (handy for "still filling this in").

The current trip (Frisco Thanksgiving, Nov 23–28, 2026) was built from a Google Maps Timeline export. Stops titled "Stop in …" with the note "Name to come" are places that still need a name: change the title, pick a category, and add `place` to get a map link.

If something in the file is the wrong shape (for example `time: 4pm`), the build stops and names the exact field to fix.

## Running it locally

Requires Node 22.23.4 or newer.

```bash
npm install
npm run dev       # http://localhost:4321/frisco-trip-timeline/
npm run build     # outputs to dist/
npm run preview   # serves the built site
```

### Click-through test

[`tests/clickthrough.py`](tests/clickthrough.py) drives the built site in a headless browser. It checks the Maps buttons, checks plans off, downloads the calendar, and fakes the clock to mid-trip to check the live highlights. It needs Python Playwright (`pip install playwright`).

```bash
npm run build
python3 .claude/skills/webapp-testing/scripts/with_server.py \
  --server "npx astro preview --port 4321" --port 4321 \
  -- python3 tests/clickthrough.py
```

## Deploying

[`.github/workflows/deploy.yml`](.github/workflows/deploy.yml) builds the site with the official `withastro/action` and publishes it to GitHub Pages on every push to `main`.

Pages is set to **Settings → Pages → Build and deployment → Source: GitHub Actions**. No other host is used; if Vercel or a similar service emails you offering to deploy this repo, you can ignore it.

The site's address is set in [`astro.config.mjs`](astro.config.mjs) (`site` + `base`). If you move to a custom domain, set `site` to that domain and remove `base`.

## Project layout

```
src/
  data/trip.yaml          ← the itinerary (edit this)
  content.config.ts       ← schema that checks trip.yaml
  pages/index.astro       ← the page, plus the script for live status, the now-line, and check-offs
  pages/trip.ics.ts       ← builds the calendar file
  pages/version.json.ts   ← this build's ID, so open pages know to reload
  components/Day.astro    ← one day of the timeline
  components/Icon.astro   ← icons
  lib/time.ts             ← date/time formatting and time-zone math
  lib/categories.ts       ← plan types and their labels
  styles/global.css       ← all styles (light + dark)
tests/clickthrough.py     ← browser test
.claude/skills/           ← Claude Code skills used on this project (see its README)
```

## Credits

Icons from [Lucide](https://lucide.dev) (ISC license). Font: Overpass (SIL Open Font License), self-hosted via Fontsource.

## Upcoming plans from the family board

Days after the ones in `trip.yaml` come from the family plans board at https://plans.yaylinda.com (its "Main plan" agenda). The board's unscheduled ideas are no longer shown; the "Next time" list at the end of the page comes from `nextTime` in `trip.yaml`. When the board changes, re-import and rebuild:

```bash
node scripts/import-plans.cjs   # reads the board in headless Chromium → src/data/plans.json
npm run build
```

The importer only reads the board; it never clicks, moves, or saves anything there. A date that's in `trip.yaml` always wins over the board, so what actually happened isn't overwritten by old plans.

During the trip, a red dotted line marks the current time on today's timeline.
