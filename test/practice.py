"""Test the local Hardhat browser flow. Run npm run practice first."""
import os
from shutil import which
from playwright.sync_api import sync_playwright
with sync_playwright() as pl:
    browser=pl.chromium.launch(executable_path=which('chromium'),args=['--enable-unsafe-swiftshader','--disable-dev-shm-usage'])
    page=browser.new_page(viewport={'width':1060,'height':760})
    errors=[]
    page.on('pageerror',lambda e:errors.append(e.stack))
    page.set_default_timeout(20000)
    def press(selector):
        page.locator(selector).first.click()
    def ready(selector):
        page.wait_for_selector(selector, state='visible')
    def snap(name):
        page.screenshot(path='/tmp/mirage-'+name+'.jpg',quality=92,timeout=35000)
    try:
        page.goto(os.getenv('URL','http://127.0.0.1:3000/')+'?play=cup')
        ready('[data-fn="practice"]')
        press('[data-fn="practice"]')
        ready('.mc-primary[data-fn="enter"]')
        assert 'local simulation' in page.locator('#play-sub').inner_text().lower()
        press('.mc-track [data-horse="1"]')
        press('[data-mc-stake="100"]')
        press('.mc-primary[data-fn="enter"]')
        page.wait_for_selector('.mc-primary[data-fn=""]')
        assert not page.locator('[data-fn="replay"]').is_visible()
        print('Entered round',page.locator('.mc-msg').inner_text())
        press('[data-fn="advance"]')
        press('.mc-primary[data-fn="settle"]')
        ready('[data-fn="watch"]')
        assert 'won' not in page.locator('.mc-msg').inner_text()
        press('[data-fn="watch"]')
        ready('.mr-replay')
        press('[data-mr-action="skip"]')
        ready('[data-mr-action="again"]')
        assert 'wins' in page.locator('.mr-story').inner_text()
        page.wait_for_timeout(900)
        snap('finish')
        press('[data-mr-action="back"]')
        ready('[data-fn="replay"]')
        outcome=page.locator('.mc-msg').inner_text()
        assert 'Blue Comet' in outcome and 'won' in outcome
        print('Settled round',outcome)
        snap('receipt')
        press('[data-fn="replay"]')
        ready('.mr-replay')
        press('[data-mr-camera="3"]')
        page.wait_for_timeout(1100)
        snap('replay')
        if page.locator('.mr-replay').is_visible():
            press('[data-mr-action="back"]')
        ready('.mc-primary')
        press('[data-tab="slots"]')
        press('.mc-primary[data-fn="spin"]')
        press('.mc-primary[data-fn="decrypt"]')
        ready('.mc-primary[data-fn="spin"]')
        page.wait_for_timeout(1450)
        print('Slot outcome',page.locator('.mc-msg').inner_text())
        assert not page.locator('.mc-error').count()
        assert not page.locator('.mc-proof').is_visible()
        snap('practice-spin')
        press('#exit-play')
        ready('#games')
        assert not errors,errors
        print('Passed local browser contract flow')
    except Exception:
        print(errors, page.locator('body').inner_text()[:1500])
        snap('error')
        raise
    finally:
        browser.close()
