"""
Click through the built site in a headless browser and check that the
interactive parts work. Follows the webapp-testing skill (.claude/skills).

    npm run build
    python3 .claude/skills/webapp-testing/scripts/with_server.py \
      --server "npx astro preview --port 4321" --port 4321 \
      -- python3 tests/clickthrough.py

Screenshots go to test-results/ (git-ignored).
"""

import os
import sys
from datetime import datetime, timedelta, timezone

from playwright.sync_api import expect, sync_playwright

URL = os.environ.get("SITE_URL", "http://localhost:4321/frisco-trip-timeline/")
OUT = os.environ.get("SCREENSHOT_DIR", "test-results")
CENTRAL = timezone(timedelta(hours=-6))  # December, so no daylight saving

BEFORE_TRIP = datetime(2026, 11, 29, 12, 0, tzinfo=CENTRAL)
MID_TRIP = datetime(2026, 12, 19, 13, 15, tzinfo=CENTRAL)

os.makedirs(OUT, exist_ok=True)
errors: list[str] = []
checks = 0


def check(label: str, ok: bool, detail: str = "") -> None:
    global checks
    checks += 1
    print(f"{'PASS' if ok else 'FAIL'}  {label}{f' ({detail})' if detail else ''}")
    if not ok:
        errors.append(label)


def open_page(browser, when: datetime, **context_options):
    context = browser.new_context(**context_options)
    page = context.new_page()
    page.on("console", lambda m: m.type == "error" and errors.append(f"console: {m.text}"))
    page.on("pageerror", lambda e: errors.append(f"page error: {e}"))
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

    # ── Before the trip, desktop, light ─────────────────────
    context, page = open_page(browser, BEFORE_TRIP, viewport={"width": 1280, "height": 900}, color_scheme="light")
    stops = page.locator(".stop")
    total = stops.count()

    check("countdown plate", page.locator("[data-status]").inner_text() == "19 days to go")
    check("no live highlights before the trip", page.locator(".stop[data-state]").count() == 0)
    page.screenshot(path=f"{OUT}/desktop-light-hero.png")

    # Filter to one type, then to a type that some days don't have
    choose_filter(page, "Food")
    visible = page.locator(".stop:visible")
    cats = {visible.nth(i).get_attribute("data-category") for i in range(visible.count())}
    check("Food filter shows only food", cats == {"food"}, f"{visible.count()} visible")
    check("Food chip is pressed", page.get_by_role("button", name="Food").get_attribute("aria-pressed") == "true")

    choose_filter(page, "Night out")
    empty = page.locator("[data-day-empty]:visible")
    check("days without night plans say so", empty.count() == 2, empty.first.inner_text())
    page.locator(".filters").scroll_into_view_if_needed()
    page.screenshot(path=f"{OUT}/desktop-filtered.png")

    choose_filter(page, "All plans")
    check("All plans shows everything again", page.locator(".stop:visible").count() == total, f"{total} plans")

    # Check off a plan, reload, and make sure it stuck
    first = stops.first
    first.get_by_role("button", name="Done: Land at DFW").click()
    check("Done toggle pressed", first.locator("[data-done-toggle]").get_attribute("aria-pressed") == "true")
    check("day progress updates", page.locator("#day-1 [data-day-progress]").inner_text() == "1 of 5 done")
    check("trip total updates", page.locator("[data-total-done]").inner_text() == f"1 of {total} done so far.")
    page.reload()
    page.wait_for_load_state("networkidle")
    check("check-off survives a reload", page.locator(".stop").first.get_attribute("data-done") is not None)
    page.get_by_role("button", name="Done: Land at DFW").click()
    check("Done toggle turns off", page.locator(".stop[data-done]").count() == 0)

    # Day nav jumps to a day
    page.locator(".day-nav a").nth(2).click()
    page.wait_for_timeout(800)
    check("day nav jumps to day 3", page.url.endswith("#day-3") and page.locator("#day-3 h2").is_visible())
    expect(page.locator('.day-nav a[aria-current="true"]')).to_have_attribute("href", "#day-3")
    check("day nav marks day 3 current", True)

    # Calendar download
    page.evaluate("window.scrollTo(0, 0)")
    with page.expect_download() as download_info:
        page.get_by_role("link", name="Add trip to calendar").click()
    download = download_info.value
    ics = open(download.path(), encoding="utf-8").read()
    check("calendar file downloads", download.suggested_filename == "frisco-weekend.ics", download.suggested_filename)
    check("calendar file has every plan", ics.count("BEGIN:VEVENT") == total and ics.startswith("BEGIN:VCALENDAR"))
    page.screenshot(path=f"{OUT}/desktop-light-full.png", full_page=True)
    context.close()

    # ── Mid-trip on a phone, dark ───────────────────────────
    context, page = open_page(browser, MID_TRIP, **p.devices["iPhone 13"], color_scheme="dark")
    status = page.locator("[data-status]")
    check("status points to today", status.inner_text() == "Go to today's plans (day 2)")
    now = page.locator('.stop[data-state="now"] h3')
    check("current plan is highlighted", now.count() == 1 and now.inner_text() == "Universal Kids Resort")
    nxt = page.locator('.stop[data-state="next"] h3')
    check("next plan is marked", nxt.count() == 1 and nxt.inner_text() == "Pool and downtime")
    status.click()
    page.wait_for_timeout(800)
    check("status plate jumps to today", page.url.endswith("#day-2"))
    page.locator('.stop[data-state="now"]').scroll_into_view_if_needed()
    page.screenshot(path=f"{OUT}/phone-dark-midtrip.png")
    overflow = page.evaluate("document.documentElement.scrollWidth > document.documentElement.clientWidth")
    check("no sideways scrolling on a phone", not overflow)
    context.close()

    # ── Phone, light, reduced motion: hero + filter still work ──
    context, page = open_page(browser, BEFORE_TRIP, **p.devices["iPhone 13"], color_scheme="light", reduced_motion="reduce")
    page.screenshot(path=f"{OUT}/phone-light-hero.png")
    choose_filter(page, "Sports")
    cats = {page.locator(".stop:visible").nth(i).get_attribute("data-category") for i in range(page.locator(".stop:visible").count())}
    check("filter works with reduced motion", cats == {"sports"})
    context.close()

    browser.close()

console_problems = [e for e in errors if e.startswith(("console", "page error"))]
check("no console or page errors", not console_problems, "; ".join(console_problems))
failed = [e for e in errors if not e.startswith(("console", "page error"))]
print(f"\n{checks - len(failed) - (1 if console_problems else 0)}/{checks} checks passed. Screenshots in {OUT}/")
sys.exit(1 if failed or console_problems else 0)
