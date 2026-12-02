"""
Click through the built site in a headless browser and check that the
interactive parts work. Follows the webapp-testing skill (.claude/skills).
Reads the trip from the page itself, so it works with any trip.yaml.

    npm run build
    python3 .claude/skills/webapp-testing/scripts/with_server.py \
      --server "npx astro preview --port 4321" --port 4321 \
      -- python3 tests/clickthrough.py

Screenshots go to test-results/ (git-ignored).
"""

import os
import re
import sys
from datetime import datetime, timezone

from playwright.sync_api import sync_playwright

URL = os.environ.get("SITE_URL", "http://localhost:4321/frisco-trip-timeline/")
OUT = os.environ.get("SCREENSHOT_DIR", "test-results")
os.makedirs(OUT, exist_ok=True)

failures: list[str] = []
page_errors: list[str] = []
checks = 0


def check(label: str, ok: bool, detail: str = "") -> None:
    global checks
    checks += 1
    print(f"{'PASS' if ok else 'FAIL'}  {label}{f' ({detail})' if detail else ''}")
    if not ok:
        failures.append(label)


def at(ms: int) -> datetime:
    return datetime.fromtimestamp(ms / 1000, tz=timezone.utc)


def open_page(browser, when: datetime | None = None, **context_options):
    context = browser.new_context(**context_options)
    page = context.new_page()
    page.on("console", lambda m: m.type == "error" and page_errors.append(f"console: {m.text}"))
    page.on("pageerror", lambda e: page_errors.append(f"page error: {e}"))
    if when:
        page.clock.install(time=when)
    page.goto(URL)
    page.wait_for_load_state("networkidle")
    # A finished trip greets every visit with a "This trip is over" sign.
    if page.locator("[data-trip-over][open]").count():
        page.get_by_role("button", name="View timeline").click()
    return context, page


with sync_playwright() as p:
    browser = p.chromium.launch(headless=True)

    # ── Read the trip off the page ──────────────────────────
    context, page = open_page(browser)
    trip = page.evaluate(
        """() => ({
          start: Number(document.body.dataset.tripStart),
          end: Number(document.body.dataset.tripEnd),
          title: document.querySelector('h1').textContent.trim(),
          complete: document.body.dataset.complete !== undefined,
          days: [...document.querySelectorAll('.day')].map((d) => ({
            start: Number(d.dataset.dayStart),
            categories: [...d.querySelectorAll('.stop')].map((s) => s.dataset.category),
          })),
          stops: [...document.querySelectorAll('.stop')].map((s) => ({
            title: s.querySelector('h3').textContent.trim(),
            day: Number(s.closest('.day').id.replace('day-', '')),
            start: s.dataset.start ? Number(s.dataset.start) : null,
            end: s.dataset.end ? Number(s.dataset.end) : null,
          })),
        })"""
    )
    context.close()
    total = len(trip["stops"])
    print(f"Trip: {trip['title']}, {len(trip['days'])} days, {total} plans\n")

    # ── Before the trip, desktop, light ─────────────────────
    context, page = open_page(
        browser, at(trip["start"] - 3 * 86_400_000), viewport={"width": 1280, "height": 900}, color_scheme="light"
    )
    status = page.locator("[data-status]").inner_text()
    if trip["complete"]:
        context2 = browser.new_context(**p.devices["iPhone 13"])
        page2 = context2.new_page()
        page2.on("pageerror", lambda e: page_errors.append(f"page error: {e}"))
        page2.on("console", lambda m: m.type == "error" and page_errors.append(f"console: {m.text}"))
        page2.goto(URL)
        page2.wait_for_load_state("networkidle")
        sign = page2.locator("[data-trip-over]")
        text = sign.inner_text() if sign.count() else ""
        check("'trip is over' sign shows on opening", sign.count() == 1 and sign.is_visible(), " / ".join(text.split("\n")[:3]))
        page2.screenshot(path=f"{OUT}/phone-trip-over.png")
        page2.locator("[data-photo-open]").click()
        viewer = page2.locator("[data-photo-view]")
        viewer.wait_for(state="visible", timeout=3000)
        check("tapping the photo shows it full size", viewer.is_visible())
        page2.get_by_role("button", name="Close photo").click()
        viewer.wait_for(state="hidden", timeout=3000)
        check("'Close photo' goes back to the sign", sign.is_visible())
        page2.get_by_role("button", name="View timeline").click()
        page2.wait_for_timeout(300)
        check("'View timeline' closes it", not sign.is_visible())
        page2.reload()
        page2.wait_for_load_state("networkidle")
        check("sign shows again on every visit", sign.is_visible())
        page2.keyboard.press("Escape")
        page2.wait_for_timeout(300)
        check("Escape closes it", not sign.is_visible())
        context2.close()
        check("status plate says the trip is complete", status == "Trip complete", status)
    else:
        check("countdown plate before the trip", status.endswith("to go"), status)
    check("no live highlights before the trip", page.locator(".stop[data-state]").count() == 0)
    check("no now-line before the trip", page.locator(".now-line").count() == 0)
    check("no Jump to now button before the trip", not page.locator("[data-jump-now]").is_visible())
    page.screenshot(path=f"{OUT}/desktop-light-hero.png")

    # Google Maps buttons: every place gets one, except private places (homes, the Airbnb)
    maps = page.locator('.stop a.action[href^="https://www.google.com/maps/search/?api=1"]')
    check("places have Google Maps buttons", maps.count() > 0, f"{maps.count()} buttons")
    check("private places have no map button", page.locator('.stop[data-private] a[href*="google.com/maps"]').count() == 0,
          f"{page.locator('.stop[data-private]').count()} private")
    bad = page.evaluate("""() => [...document.querySelectorAll('.stop a.action[href*="google.com/maps"]')]
        .filter((a) => a.target !== '_blank').length""")
    check("map buttons open in a new tab", bad == 0)
    nights = page.locator(".night")
    check("days end with an overnight sign", nights.count() > 0, f"{nights.count()} nights")
    check("private overnights have no map button", page.locator('.night[data-private] a').count() == 0)
    check("one continuous road", page.locator(".days").count() == 1 and page.locator(".days .day").count() == len(trip["days"]))

    # Day nav jumps to the last day
    n_days = len(trip["days"])
    page.locator(".day-nav a").nth(n_days - 1).click()
    page.wait_for_function(f"location.hash === '#day-{n_days}'", timeout=3000)
    check(f"day nav jumps to day {n_days}", page.url.endswith(f"#day-{n_days}"))
    try:
        page.wait_for_function(
            f"document.querySelector('.day-nav a[aria-current=\"true\"]')?.hash === '#day-{n_days}'", timeout=3000
        )
        marked = True
    except Exception:
        marked = False
    check(f"day nav marks day {n_days} current", marked)

    # Calendar download (a finished trip doesn't offer one: it would only add past events)
    if trip["complete"]:
        check("no calendar button on a finished trip", page.get_by_role("link", name="Add trip to calendar").count() == 0)
        ics = page.request.get(URL + "trip.ics").text()
        check("calendar file still has every plan", ics.startswith("BEGIN:VCALENDAR") and ics.count("BEGIN:VEVENT") == total)
    else:
        page.evaluate("window.scrollTo(0, 0)")
        with page.expect_download() as download_info:
            page.get_by_role("link", name="Add trip to calendar").click()
        download = download_info.value
        ics = open(download.path(), encoding="utf-8").read()
        slug = re.sub(r"(^-|-$)", "", re.sub(r"[^a-z0-9]+", "-", trip["title"].lower())) or "trip"
        check("calendar file downloads", download.suggested_filename == f"{slug}.ics", download.suggested_filename)
        check("calendar file has every plan", ics.startswith("BEGIN:VCALENDAR") and ics.count("BEGIN:VEVENT") == total)
    page.screenshot(path=f"{OUT}/desktop-light-full.png", full_page=True)
    context.close()

    # ── A finished trip: a keepsake, with nothing live or faded ──
    if trip["complete"]:
        mid = (trip["start"] + trip["end"]) // 2
        for label, when in (("mid-trip", mid), ("after the trip", trip["end"] + 86_400_000)):
            context, page = open_page(browser, at(when), **p.devices["iPhone 13"], color_scheme="dark")
            check(f"finished trip, {label}: no highlights or fading", page.locator("[data-state]").count() == 0)
            check(f"finished trip, {label}: no now-line", page.locator(".now-line").count() == 0)
            check(f"finished trip, {label}: no Jump to now", page.locator("[data-jump-now]").count() == 0)
            check(f"finished trip, {label}: status plate", page.locator("[data-status]").inner_text() == "Trip complete")
            if label == "mid-trip":
                page.screenshot(path=f"{OUT}/phone-dark-complete.png")
                overflow = page.evaluate("document.documentElement.scrollWidth > document.documentElement.clientWidth")
                check("no sideways scrolling on a phone", not overflow)
            context.close()

    # Live highlights only apply to a trip that isn't marked complete.
    if not trip["complete"]:
        # ── Mid-trip on a phone, dark ───────────────────────────
        # Pick a timed plan in the middle of the trip that stays within its own day.
        day_starts = [d["start"] for d in trip["days"]] + [trip["end"]]
        candidates = [
            s for s in trip["stops"]
            if s["start"] and s["end"] and day_starts[s["day"] - 1] <= (s["start"] + s["end"]) // 2 < day_starts[s["day"]]
        ]
        target = candidates[len(candidates) // 2]
        now = (target["start"] + target["end"]) // 2
        later = [s for s in trip["stops"] if s["start"] and s["start"] > now]
        context, page = open_page(browser, at(now), **p.devices["iPhone 13"], color_scheme="dark")
        status = page.locator("[data-status]")
        check("status points to today", status.inner_text() == f"Go to today's plans (day {target['day']})", status.inner_text())
        current = page.locator('.stop[data-state="now"] h3')
        check("current plan is highlighted", current.count() >= 1 and target["title"] in current.all_inner_texts(), target["title"])
        line = page.evaluate(
            """(start) => {
              const line = document.querySelector('.now-line');
              const stop = document.querySelector(`.stop[data-start="${start}"]`);
              if (!line || !stop) return null;
              const top = line.offsetTop;
              return { sameRoad: line.parentElement === stop.parentElement, within: top >= stop.offsetTop && top <= stop.offsetTop + stop.offsetHeight };
            }""",
            target["start"],
        )
        check("red now-line sits inside the current plan", bool(line) and line["sameRoad"] and line["within"], str(line))
        page.evaluate("document.documentElement.style.scrollBehavior = 'auto'; window.scrollTo(0, 0)")
        page.wait_for_timeout(300)
        jump = page.locator("[data-jump-now]")
        check("Jump to now button shows when the now-line is off screen", jump.is_visible())
        jump.click()
        # Smooth scrolling down a long page takes a moment; wait for it to settle.
        line_top, last = None, None
        for _ in range(30):
            page.wait_for_timeout(150)
            line_top = page.evaluate("document.querySelector('.now-line').getBoundingClientRect().top")
            if last is not None and abs(line_top - last) < 1:
                break
            last = line_top
        vh = page.evaluate("window.innerHeight")
        check("Jump to now scrolls the now-line into view", 0 < line_top < vh, f"line at {line_top:.0f}px of {vh}")
        page.wait_for_timeout(400)  # let the sign finish dropping out of view
        check("Jump to now hides once the line is on screen", not jump.is_visible())
        nxt = page.locator('.stop[data-state="next"] h3')
        check("next plan is marked", nxt.count() == (1 if later else 0), nxt.all_inner_texts()[0] if nxt.count() else "none")
        status.click()
        page.wait_for_timeout(800)
        check("status plate jumps to today", page.url.endswith(f"#day-{target['day']}"))
        page.locator('.stop[data-state="now"]').first.scroll_into_view_if_needed()
        page.screenshot(path=f"{OUT}/phone-dark-midtrip.png")
        overflow = page.evaluate("document.documentElement.scrollWidth > document.documentElement.clientWidth")
        check("no sideways scrolling on a phone", not overflow)
        context.close()

        # ── All-day plans fade once their day is over, like timed ones ──
        untimed = [s for s in trip["stops"] if s["start"] is None and s["day"] < len(trip["days"])]
        if untimed:
            plan = untimed[0]
            after = trip["days"][plan["day"]]["start"] + 3_600_000  # an hour into the next day
            context, page = open_page(browser, at(after), viewport={"width": 1280, "height": 900})
            faded = page.evaluate(
                """(title) => [...document.querySelectorAll('.stop:not([data-start])')]
                    .filter((s) => s.querySelector('h3').textContent.trim() === title)
                    .map((s) => s.dataset.state)""",
                plan["title"],
            )
            check("all-day plans fade after their day", "past" in faded, f"{plan['title']}: {faded}")
            nights_past = page.locator('.night[data-state="past"]').count()
            check("overnight signs fade once the night is over", nights_past >= plan["day"] - 1, f"{nights_past} faded")
            context.close()

    # ── Scrolling: the day bar's yellow dot glides along with the page ──
    context, page = open_page(browser, **p.devices["iPhone 13"])
    page.evaluate("document.documentElement.style.scrollBehavior = 'auto'")
    last_day = len(trip["days"])
    page.locator(f'.day-nav a[href="#day-{last_day}"]').click()
    page.wait_for_timeout(500)
    target_day = max(1, last_day - 1)
    readings = []
    for frac in (0.2, 0.8):
        page.evaluate(f"""(() => {{
          const r = document.querySelector('#day-{target_day}').getBoundingClientRect();
          window.scrollTo(0, r.top + scrollY + r.height * {frac} - innerHeight / 2);
        }})()""")
        page.wait_for_timeout(700)  # let the dot glide into place
        readings.append(page.evaluate("""[parseFloat(document.querySelector('[data-traveled]').dataset.x),
          document.querySelector('.day-nav ol').scrollLeft,
          [...document.querySelectorAll('.day-nav a[aria-current]')].map((a) => a.hash)]"""))
    (w1, s1, cur1), (w2, s2, cur2) = readings
    check("day bar marks only the day being scrolled through", cur1 == cur2 == [f"#day-{target_day}"], f"{cur1} {cur2}")
    check("yellow dot moves within a day", w2 > w1, f"{w1:.0f}px -> {w2:.0f}px")
    check("day bar glides with it", s2 > s1, f"{s1:.0f} -> {s2:.0f}")
    context.close()

    # ── Phone, light, reduced motion ──
    context, page = open_page(
        browser, at(trip["start"] - 3 * 86_400_000), **p.devices["iPhone 13"], color_scheme="light", reduced_motion="reduce"
    )
    page.screenshot(path=f"{OUT}/phone-light-hero.png")
    context.close()

    # ── Every reload starts at the very top ─────────────────
    context, page = open_page(browser, **p.devices["iPhone 13"])
    page.evaluate("window.scrollTo({top: 4000, behavior: 'instant'})")
    page.wait_for_timeout(300)
    page.reload()
    page.wait_for_load_state("networkidle")
    page.wait_for_timeout(300)
    check("a reload starts at the very top", page.evaluate("window.scrollY") == 0, str(page.evaluate("window.scrollY")))
    fresh = context.new_page()  # opening a shared link to one day, like from a text message
    fresh.goto(URL + "#day-5")
    fresh.wait_for_load_state("networkidle")
    fresh.wait_for_timeout(300)
    check("a link to a day still opens at the top", fresh.evaluate("window.scrollY") == 0 and fresh.url == URL, fresh.url)
    context.close()

    # ── Reloads itself when a newer version is published ───
    context, page = open_page(browser, viewport={"width": 1280, "height": 900})
    page.wait_for_timeout(500)
    check("no reload when the page is current", page.url == URL, page.url)
    context.close()

    context = browser.new_context(viewport={"width": 1280, "height": 900})
    page = context.new_page()
    page.on("pageerror", lambda e: page_errors.append(f"page error: {e}"))
    page.route("**/version.json*", lambda route: route.fulfill(json={"build": "newer"}))
    loads = []
    page.on("load", lambda: loads.append(page.url))
    page.goto(URL + "#day-3")
    page.wait_for_timeout(1500)
    check("reloads once for a newer version", len(loads) == 2, f"{len(loads)} loads")
    check("address bar is tidy after the reload", page.url == URL, page.url)
    check("no 'trip is over' sign after an automatic update", page.locator("[data-trip-over][open]").count() == 0)
    check("an update reload starts at the top", page.evaluate("window.scrollY") == 0)
    context.close()

    browser.close()

check("no console or page errors", not page_errors, "; ".join(page_errors))
print(f"\n{checks - len(failures)}/{checks} checks passed. Screenshots in {OUT}/")
sys.exit(1 if failures else 0)
