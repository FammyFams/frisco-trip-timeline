# frisco-trip-timeline

A day-by-day timeline of a family Thanksgiving trip to Frisco, Texas (Nov 23 – Dec 2, 2026). It's a static site built with [Astro](https://astro.build) and hosted on GitHub Pages.

**Live site:** https://fammyfams.github.io/frisco-trip-timeline/ (updates automatically on every push to `main`)

- Every plan shows its start time, a category, notes, and an "Open in Google Maps" button. Plans from Google Maps Timeline open the exact spot via its place ID. Places marked `private: true` (homes) get no map button.
- **Trip complete.** With `complete: true` in `trip.yaml`, the page is a keepsake: a "This trip is over" sign with the family photo on every visit (tap the photo to see it full size), no live view, nothing faded, and a thank-you sign (`thanks`) at the end of the road. A "Next time" list (`nextTime`) closes the page.
- **During a trip** (with `complete` off), the header counts down, today's plans are marked "Now" and "Up next" in Frisco time, a red dotted line marks the current time, a "Jump to now" sign brings you back to it, and "Add trip to calendar" downloads every plan as `trip.ics`.
- **Always current.** Opening the page, or coming back to the tab, checks `version.json` and reloads once if a newer version has been published. Every load starts at the top of the page.
- Built for older and less technical family members on any phone, tablet or computer: large text, big buttons, strong contrast, and a layout that holds up with large text or 200% zoom. It follows the device's light or dark mode and respects reduced motion. See [DESIGN.md](DESIGN.md).

## Editing the trip

The trip lives in [`src/data/trip.yaml`](src/data/trip.yaml):

```yaml
days:
  - date: 2026-11-28
    title: Hockey game
    summary: Pizza, hockey in Plano, burgers, and ice cream.
    events:
      - time: "15:58"          # 24-hour, in quotes, Texas time
        end: "16:48"           # optional
        title: Hockey game
        category: sports       # travel | stay | food | sights | sports | family | shopping | nightlife | other
        place: Children's Health StarCenter Plano   # becomes a Google Maps button
        address: 4020 W Plano Pkwy, Plano, TX       # optional, if the name alone isn't enough
        notes: On the plans board for 3:30–4:30.
        booked: true           # optional "Booked" tag
```

- Leave out `time` for a loose plan and say when in words instead (`when: Morning`, `All day`, `After dinner`). [`src/lib/when.ts`](src/lib/when.ts) turns those words into a rough hour for ordering.
- `nights` maps each date to where you slept; each day ends with an "Overnight at …" sign.
- `art: turkey` on a day puts a picture in its background (Thanksgiving has the turkey). Pictures live in `src/assets/` and are listed in `Day.astro`.
- `knownPlaces` fills in a place (like the Airbnb) on every plan whose title mentions it.
- `note` is shown in the "About this trip" footer.

If something is the wrong shape (for example `time: 4pm`), the build stops and names the exact field to fix.

### The family plans board

Some days come from the family plans board at https://plans.yaylinda.com, saved in `src/data/plans.json` by `npm run import-plans` ([`tools/import-plans.cjs`](tools/import-plans.cjs); read-only, and it needs Playwright installed). A date in `trip.yaml` replaces the board's day unless it says `addToBoard: true`; then its plans are added to the board's, a plan with the same title as a board plan updates that plan (say, with a real time), and `skip: true` drops one. The trip is over, so there's no need to re-import.

## Running it locally

Requires Node 22.23.4 or newer.

```bash
npm install
npm run dev       # http://localhost:4321/frisco-trip-timeline/
npm run build     # outputs to dist/
npm run preview   # serves the built site
npm test          # builds, then runs the click-through test below
```

### Click-through test

[`tests/clickthrough.py`](tests/clickthrough.py) drives the built site in a headless browser: the "trip is over" sign and photo, Maps buttons, overnight signs, the date bar and its dot, starting at the top on reload, the automatic update reload, and (for a trip that isn't complete) the live view with a faked clock. It needs Python Playwright (`pip install playwright`).

```bash
npm test
```

That builds the site, serves it, and runs the test. To point it at another copy, set `SITE_URL` (and `SCREENSHOT_DIR` for where screenshots go):

```bash
SITE_URL=http://localhost:4321/frisco-trip-timeline/ python3 tests/clickthrough.py
```

## Deploying

[`.github/workflows/deploy.yml`](.github/workflows/deploy.yml) builds the site with the official `withastro/action` and publishes it to GitHub Pages on every push to `main`. Each job gets only the permissions it needs.

Pages is set to **Settings → Pages → Build and deployment → Source: GitHub Actions**. The site's address is set in [`astro.config.mjs`](astro.config.mjs) (`site` + `base`); for a custom domain, set `site` to it and remove `base`.

## Project layout

```
src/
  data/trip.yaml            ← the trip (edit this)
  data/plans.json           ← saved copy of the family plans board
  content.config.ts         ← schema that checks trip.yaml, and the merge with the board
  pages/index.astro         ← the page
  pages/trip.ics.ts         ← the calendar file
  pages/version.json.ts     ← this build's ID, so open pages know to reload
  components/Day.astro      ← one day on the road
  components/PlanCard.astro ← one plan's card
  components/Icon.astro     ← icons
  scripts/                  ← code that runs in the browser: start at top, live view, update
                              check, "trip is over" sign and photo viewer, date bar
  lib/time.ts               ← date/time formatting and time-zone math
  lib/when.ts               ← loose timing words ("Morning") → rough hours
  lib/maps.ts               ← Google Maps links
  lib/categories.ts         ← plan types and their labels
  assets/                   ← the family photo (served resized as WebP)
  styles/global.css         ← all styles (light + dark)
tools/import-plans.cjs      ← reads the family plans board (npm run import-plans)
tests/clickthrough.py       ← browser test (npm test)
tests/with_server.py        ← starts the preview server around the test
public/favicon.svg          ← the tab icon
```

## Credits

Icons from [Lucide](https://lucide.dev) (ISC license). Font: Overpass (SIL Open Font License), self-hosted via Fontsource. `tests/with_server.py` comes from Anthropic's [webapp-testing skill](https://github.com/anthropics/skills/tree/e4bb5d960d87126ff3b3a8af1a104b7db67560ba/skills/webapp-testing) (Apache License 2.0, see `tests/with_server.LICENSE.txt`).
