# Design notes

Made with the frontend-design and interaction-design skills in `.claude/skills/`, and checked with the accessibility and best-practices skills.

## Concept: Texas highway signage

Getting around Frisco means driving between stops, so the page borrows from road signs.

- **The header is a guide sign.** The trip name is the main text, the dates sit on an exit tab, and the up arrow means "straight ahead". A yellow plate on the posts shows the status: the countdown, today's plans, or "Trip complete".
- **The timeline is a road.** It's an asphalt strip with a dashed yellow center line, and each plan's start time sits on a green mile-marker plate. Each card repeats its start time in large, dark text, because the plate is small.
- **Color has a fixed meaning.** Green is navigation: signs, day plates, the current day in the date bar. Yellow is live or needs attention: the center line, "Now", the status plate, and the dot in the date bar. Category colors only tint small icons.
- **Thanksgiving gets a turkey.** A faded cartoon turkey sits behind the Thanksgiving heading like a small wallpaper print, tilted a little and spilling above the day. Its white background was cut away so it works in dark mode too; at 20–24% strength the words on top stay easy to read.
- **A finished trip is a keepsake.** With `complete: true`, a green "This trip is over" sign with the family photo greets every visit (tap the photo to see it full size), and a green thank-you sign ends the road.

## Built for everyone in the family

The audience includes older and less technical relatives, on every kind of phone, tablet and computer:

- **Readable text.** Body text is 17px on phones and 18px on tablets and computers. Times, dates, addresses and button labels are 16px or larger. Secondary gray text is 7:1 against its background.
- **Big targets.** Buttons are at least 44px tall with a clearly visible outline. Map buttons say "Open in Google Maps" and show an arrow because they open a new tab (screen readers hear "opens in a new tab").
- **Large text and zoom.** On a narrow phone, or any phone with large text or 200% zoom, the road slims down and its time plates become plain markers, so the words get the width. Long words break with a hyphen instead of spilling sideways. The "View timeline" button stays in reach even when the sign has to scroll.
- **Keyboard.** A thick dark focus ring (light in dark mode) shows on any background, and focused items stay clear of the sticky date bar.
- **The date bar** fades at its edges to hint that it scrolls sideways. On a phone held sideways it stops being sticky so it doesn't take a quarter of the screen.
- **Plain words.** Categories read "Home base" and "Sightseeing", and nothing says "plans may change" now that the trip is over.

## Tokens

| Name | Light | Dark | Use |
|--|--|--|--|
| Sign green | `#0E6B47` | `#12784F` | signs, plates, current day |
| Caution yellow | `#F4B400` | `#FFC21A` | center line, live state, status plate, date-bar dot |
| Asphalt | `#3A4044` | `#30373B` | the road |
| Concrete | `#E8EAE5` | `#1E2326` | page background |
| Ink | `#1F2427` | `#E7EBE5` | text, focus ring |
| Muted | `#464D51` | `#B9C0C3` | secondary text (7:1) |
| Control line | `#6B7377` | `#8A9296` | button outlines (3:1 or more) |

Type is Overpass only, an open-source typeface modeled on US highway-sign lettering. Sizes and weights carry the hierarchy.

Radius follows the role: the hero sign 16px, cards 8px, plates 7px, buttons 6px.

## Motion

Motion answers something the visitor does, with two quiet exceptions:

- The "This trip is over" sign rises in over 220ms when the page opens.
- In the date bar, a small yellow dot sits under the dates at how far you've scrolled. It glides (easing each frame) rather than jumping, and the bar slides along with it. The green highlight marks the day you're in.
- During a trip, the "Jump to now" sign (a yellow advisory plate on a post at the screen edge) rises into view in 220ms when the red now-line scrolls away and drops out in 160ms when you're back; pressing it nudges the plate down 2px.
- Buttons press in slightly (about 120ms).

Once `complete: true` is set, the live parts (now-line, Jump to now, fading) are switched off and every plan stays at full strength. Reduced-motion settings turn all motion off.

## Avoided on purpose

These came from the first version or are common generated-page defaults: dusk gradient washes, pill-shaped stat badges, all-caps labels, `A · B · C` meta strings, soft shadows under every card, and Inter.
