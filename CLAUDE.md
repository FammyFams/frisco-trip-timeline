# Frisco trip timeline

A static one-page journal of Matt's Thanksgiving 2026 trip to the Frisco, Texas area. There's no build step; `index.html` and `style.css` are served directly (GitHub Pages from `main`).

## Where things stand

- `index.html` / `style.css`: the journal layout (hero, sticky day nav, one `<article class="day">` per day, photo gallery). Days 1–3 are still placeholders.
- `data/trip-stops.js`: stops pulled from Matt's Google Timeline export, setting `window.TRIP_STOPS = { days: [...] }`. Each stop has a time, minutes spent, area, and a generic name ("Stop in Frisco"). Public stops also carry `lat`, `lng` and a Google `placeId`.
- `scripts/build_trip.py`: regenerates that file: `python3 scripts/build_trip.py Timeline.json data/trip-stops.js`. Never commit the Timeline export; it holds 12 years of location history.

## Trip outline (from the Timeline data)

- Mon Nov 23: flew Portland (PDX) → Dallas Love Field, landing about 10 pm; drove to Frisco, arriving just before midnight.
- Tue Nov 24: short stops around Frisco in the morning, a long midday stop on the south side of Frisco, downtown McKinney about 3:15 pm, then north to the home base for the holiday (44 mi driven).
- Wed Nov 25: errands around Prosper/Celina, morning and afternoon.
- Thu Nov 26: Thanksgiving, at the home base all day.
- Fri Nov 27: back to Frisco in the afternoon, about 3.5 hours in Allen that evening, overnight in Frisco.
- Sat Nov 28: a walk around Frisco, then the afternoon in Plano.

## Next steps

1. Render `data/trip-stops.js` into the page: six days instead of three, each with its stop list, plus a Leaflet map (OSM tiles from a CDN) of stops that have coordinates. Link each stop to `https://www.google.com/maps/search/?api=1&query=LAT,LNG&query_place_id=PLACE_ID` so tapping it shows the real place name.
2. Ask Matt for the real names and highlights of the stops; the export has no place names, only IDs and coordinates.
3. Merge to `main` and turn on GitHub Pages.

## Privacy rules

- Never put coordinates, addresses or map pins for "Home base" (family's house) or "Where we stayed" on the site; the script already strips them. The site may go public.
- Keep `.gitignore` excluding `*.json` exports.
