"""Read-only Sepolia spectator check using the built game, Chromium and Playwright.

From the repository root, run python test/relay/receipt.py while the game is
running locally. No wallet, signatures, or gas required.
"""
from pathlib import Path
from shutil import which
from urllib.parse import urlparse
import json
import os

from playwright.sync_api import expect, sync_playwright

base = os.getenv("URL", "http://127.0.0.1:3000/").rstrip("/") + "/"
assert urlparse(base).hostname in ("localhost", "127.0.0.1", "::1")
receipt = Path("src/sepolia-race.json")
sample = json.loads(receipt.read_text())
assert sample["contract"] == json.loads(Path("miragecup.json").read_text())["address"]
expect.set_options(timeout=45000)

with sync_playwright() as play:
    browser = play.chromium.launch(executable_path=which("chromium"),
                                   args=["--enable-unsafe-swiftshader", "--disable-dev-shm-usage"])
    try:
        for width in (1230, 390):
            errors = []
            page = browser.new_page(viewport={"width": width, "height": 850})
            page.on("pageerror", lambda err: errors.append(str(err)[:160]))
            page.goto(base + "?play=cup&game=proof")
            picker = page.locator("[data-claim]")
            verify = page.locator("[data-proof-action=verify]")
            report = page.locator(".vc-verdict .vc-verification")
            expect(picker).to_have_value(str(sample["winnerIndex"]))
            verify.click()
            expect(report).to_contain_text("Accepted")
            expect(report).to_contain_text(sample["winnerName"])
            assert page.locator(".play-body").evaluate("el => el.scrollWidth <= el.clientWidth + 1")
            page.screenshot(path=f"/tmp/mirage-sepolia-{width}.jpg", quality=93)
            picker.select_option(str((sample["winnerIndex"] + 1) % 4))
            verify.click()
            expect(report).to_contain_text("Rejected")
            page.locator("[data-proof-file]").set_input_files(receipt)
            imported = page.locator("[data-import-report]")
            expect(imported).to_contain_text("Verified")
            expect(imported).to_contain_text(str(sample["round"]))
            page.locator('[data-proof-action="audit"]').click()
            panel = page.locator("[data-inspect-result]")
            for game in ("Slots", "Cipher Poker"):
                page.locator("[data-inspect-game]").select_option(game)
                page.locator('[data-proof-action="check"]').click()
                expect(panel).to_contain_text(game + " · Encrypted execution verified")
                assert page.locator(".play-body").evaluate("el => el.scrollWidth <= el.clientWidth + 1")
            page.locator('[data-proof-action="gas"]').click()
            page.locator("[data-inspect-hash]").fill("0x948d3ec6bb839668052cdadeffa305afbceca2e1c148cf4dd0c6388bcb474111")
            page.locator('[data-proof-action="check"]').click()
            expect(panel).to_contain_text("sender paid gas")
            assert not errors, errors
            print(width, "verified real Sepolia receipt, rejected false winner, checked JSON import")
            page.close()
    finally:
        browser.close()
