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

from playwright.sync_api import expect, sync_playwright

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
    return context, page


def choose_filter(page, name: str) -> None:
    """Click a filter chip and wait for the (view-transition-wrapped) update to land."""
    chip = page.get_by_role("button", name=name, exact=True)
    chip.click()
    expect(chip).to_have_attribute("aria-pressed", "true")


with sync_playwright() as p:
    browser = p.chromium.launch(headless=True)

    # ── Read the trip off the page ──────────────────────────
    context, page = open_page(browser)
    trip = page.evaluate(
        """() => ({
          start: Number(document.body.dataset.tripStart),
          end: Number(document.body.dataset.tripEnd),
          title: document.querySelector('h1').textContent.trim(),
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
          chips: [...document.querySelectorAll('[data-filter]')].map((c) => ({
            filter: c.dataset.filter, name: c.textContent.trim(),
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
    check("countdown plate before the trip", status.endswith("to go"), status)
    check("no live highlights before the trip", page.locator(".stop[data-state]").count() == 0)
    check("no now-line before the trip", page.locator(".now-line").count() == 0)
    page.screenshot(path=f"{OUT}/desktop-light-hero.png")

    # Filter: prefer a type that some days don't have, so the empty message is exercised
    chips = [c for c in trip["chips"] if c["filter"] != "all"]
    partial = [c for c in chips if any(c["filter"] not in d["categories"] for d in trip["days"])]
    pick = (partial or chips)[0]
    choose_filter(page, pick["name"])
    visible = page.locator(".stop:visible")
    cats = {visible.nth(i).get_attribute("data-category") for i in range(visible.count())}
    expected = sum(d["categories"].count(pick["filter"]) for d in trip["days"])
    check(f"{pick['name']} filter shows only {pick['name']}", cats == {pick["filter"]} and visible.count() == expected, f"{visible.count()} visible")
    days_without = sum(pick["filter"] not in d["categories"] for d in trip["days"])
    check("days without matches say so", page.locator("[data-day-empty]:visible").count() == days_without, f"{days_without} days")
    page.locator(".filters").scroll_into_view_if_needed()
    page.screenshot(path=f"{OUT}/desktop-filtered.png")
    choose_filter(page, "All plans")
    check("All plans shows everything again", page.locator(".stop:visible").count() == total, f"{total} plans")

    # Check off the first plan, reload, and make sure it stuck
    first = trip["stops"][0]
    day1_count = sum(1 for s in trip["stops"] if s["day"] == 1)
    page.get_by_role("button", name=f"Done: {first['title']}").first.click()
    check("Done toggle pressed", page.locator(".stop").first.locator("[data-done-toggle]").get_attribute("aria-pressed") == "true")
    check("day progress updates", page.locator("#day-1 [data-day-progress]").inner_text() == f"1 of {day1_count} done")
    check("trip total updates", page.locator("[data-total-done]").inner_text() == f"1 of {total} done so far.")
    page.reload()
    page.wait_for_load_state("networkidle")
    check("check-off survives a reload", page.locator(".stop").first.get_attribute("data-done") is not None)
    page.locator(".stop").first.locator("[data-done-toggle]").click()
    check("Done toggle turns off", page.locator(".stop[data-done]").count() == 0)

    # Day nav jumps to the last day
    n_days = len(trip["days"])
    page.locator(".day-nav a").nth(n_days - 1).click()
    page.wait_for_timeout(800)
    check(f"day nav jumps to day {n_days}", page.url.endswith(f"#day-{n_days}"))
    expect(page.locator('.day-nav a[aria-current="true"]')).to_have_attribute("href", f"#day-{n_days}")
    check(f"day nav marks day {n_days} current", True)

    # Calendar download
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

    # ── Phone, light, reduced motion: hero + filter still work ──
    context, page = open_page(
        browser, at(trip["start"] - 3 * 86_400_000), **p.devices["iPhone 13"], color_scheme="light", reduced_motion="reduce"
    )
    page.screenshot(path=f"{OUT}/phone-light-hero.png")
    last = chips[-1]
    choose_filter(page, last["name"])
    vis = page.locator(".stop:visible")
    cats = {vis.nth(i).get_attribute("data-category") for i in range(vis.count())}
    check("filter works with reduced motion", cats == {last["filter"]}, last["name"])
    context.close()

    browser.close()

check("no console or page errors", not page_errors, "; ".join(page_errors))
print(f"\n{checks - len(failures)}/{checks} checks passed. Screenshots in {OUT}/")
sys.exit(1 if failures else 0)
