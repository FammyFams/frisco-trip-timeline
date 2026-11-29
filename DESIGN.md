# Design notes

Made with the frontend-design and interaction-design skills in `.claude/skills/`.

## Concept: Texas highway signage

Getting around Frisco means driving between stops, so the page borrows from road signs.

- **The header is a guide sign.** The trip name is the main text, the dates sit on an exit tab, and the up arrow means "straight ahead". A yellow plate on the posts shows the live status: the countdown, today's plans, or "Trip complete".
- **The timeline is a road.** It's an asphalt strip with a dashed yellow center line, and each plan's start time sits on a green mile-marker plate.
- **Color has a fixed meaning.** Green is navigation: signs, day plates, the current day in the nav. Yellow is live or needs attention: the center line, "Now", and the status plate. Category colors only tint small icons.

## Tokens

| Name | Light | Dark | Use |
|--|--|--|--|
| Sign green | `#0E6B47` | `#12784F` | signs, plates, active nav, done |
| Caution yellow | `#F4B400` | `#FFC21A` | center line, live state, focus ring |
| Asphalt | `#3A4044` | `#30373B` | the road |
| Concrete | `#E8EAE5` | `#1E2326` | page background |
| Ink | `#1F2427` | `#E7EBE5` | text |

Type is Overpass only, an open-source typeface modeled on US highway-sign lettering. Sizes and weights carry the hierarchy.

Radius follows the role: the hero sign 16px, cards 8px, buttons 6px, filter chips fully round, so chips read as different from actions.

## Motion

Motion only happens in response to something the visitor does:

- Filters crossfade through the View Transitions API (180ms).
- The Done check pops in with a small spring.
- Buttons press in slightly (about 120ms).

Nothing animates on load or on scroll. Reduced-motion settings turn all of it off.

## Avoided on purpose

These came from the first version or are common generated-page defaults: dusk gradient washes, pill-shaped stat badges, all-caps labels, `A · B · C` meta strings, soft shadows under every card, and Inter.
