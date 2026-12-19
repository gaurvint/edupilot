"""End-to-end regression test of a disposable local study workspace.

Run from the project root with python -m tests.browser_flow after installing
Playwright for Python and its Chromium browser. No account or external calls.
"""
from pathlib import Path
from threading import Thread
import os
import time
import tempfile

import uvicorn
from playwright.sync_api import sync_playwright
from app import app


def exercise(playwright, directory):
    browser = playwright.chromium.launch(executable_path=os.getenv("TEST_CHROMIUM") or None)
    try:
        page = browser.new_page(viewport={"width": 1366, "height": 900})
        page.set_default_timeout(4500)
        errors = []
        page.on("pageerror", lambda e: errors.append(str(e)))
        page.goto("http://127.0.0.1:8794/")
        click = lambda action: page.locator('[data-do="'+action+'"]').first.click()
        page.get_by_text("Quick actions").wait_for()
        for size in [1366, 1024, 768, 390, 320]:
            page.set_viewport_size({"width": size, "height": 900})
            page.screenshot(path=directory / (str(size)+".png"))
            assert page.evaluate("document.documentElement.scrollWidth <= innerWidth"), size
        page.set_viewport_size({"width": 1280, "height": 860})
        click("start:flash:distributed")
        click("flip")
        click("grade:no")
        click("flip")
        click("grade:yes")
        click("go:progress")
        assert "1 of 1 recalled" in page.inner_text("main")
        page.reload()
        assert page.locator(".goal strong").inner_text().split() == ["2", "/", "35"]
        click("go:quiz")
        page.select_option("#level", "write")
        click("start:quiz")
        page.fill("#written input", "a vector clock")
        page.locator("#written button").click()
        page.get_by_text("Correct", exact=True).wait_for()
        for _ in range(4):
            click("next")
            page.fill("#written input", "I forgot")
            page.locator("#written button").click()
        click("next")
        click("retry")
        click("go:plan")
        click("scheduled")
        click("go:home")
        click("add")
        click("paste")
        page.fill("#title", "My test <notes>")
        page.fill("#raw", "A cache is a small store for recently requested data.\n\nA cache hit is a successful lookup in the cache.")
        page.locator("#importForm button").click()
        page.get_by_text("Key passages").wait_for()
        click("go:tutor")
        page.fill("#query", "What is a cache hit?")
        page.locator("#askForm button").click()
        page.get_by_text("Source excerpts",exact=True).wait_for()
        click("cite:1")
        assert "successful lookup" in page.inner_text("#modal")
        click("close")
        click("search")
        page.fill("#find", "lookup")
        page.locator("#matches button").click()
        click("go:library")
        page.locator('[data-do^="remove:"]').first.click()
        page.locator('[data-do^="delete:"]').first.click()
        page.get_by_text("3 materials").wait_for()
        click("settings")
        page.fill("#goal", "12")
        page.locator("#prefs button").click()
        click("go:home")
        page.get_by_text("/ 12", exact=True).wait_for()
        page.set_viewport_size({"width": 375, "height": 800})
        page.get_by_label("Open menu").click()
        click("go:quiz")
        click("start:quiz")
        click("answer:0")
        click("next")
        assert not errors, errors
        print("PASS: 5 viewport sizes, practice, grading, persistence, plan, upload, citations, search, deletion and settings.")
    finally:
        browser.close()


if __name__ == "__main__":
    server = uvicorn.Server(uvicorn.Config(app, host="127.0.0.1", port=8794, log_level="warning"))
    Thread(target=server.run, daemon=True).start()
    for _ in range(100):
        if server.started:
            break
        time.sleep(0.05)
    with sync_playwright() as p, tempfile.TemporaryDirectory() as tmp:
        exercise(p, Path(os.getenv("TEST_SHOTS", tmp)))
    server.should_exit = True
