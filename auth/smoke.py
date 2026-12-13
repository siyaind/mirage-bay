"""Check local bundles offline, or open, dismiss and reopen the public login dialog."""
import sys
from http.server import ThreadingHTTPServer, BaseHTTPRequestHandler
from playwright.sync_api import sync_playwright
from threading import Thread
from shutil import which
from pathlib import Path

if '--offline' in sys.argv:
    # The Privy bundle requires an origin with Web Crypto and local storage.
    # Supply a blank localhost page entirely within Playwright's router.
    with sync_playwright() as pl:
        browser=pl.chromium.launch(executable_path=which('chromium'))
        page=browser.new_page(viewport={'width':390,'height':756})
        errors=[]
        unexpected=[]
        page.on('pageerror',lambda error:errors.append(str(error)))
        def route_request(route):
            if route.request.url=='http://localhost:37913/':
                return route.fulfill(body='<html><body></body></html>',content_type='text/html')
            unexpected.append(route.request.url.split('?')[0])
            route.abort()
        page.route('**/*',route_request)
        page.goto('http://localhost:37913/')
        page.add_script_tag(path=Path('dist/privy.js').resolve())
        assert not errors,errors
        assert page.evaluate("""Boolean(window.bayAuth && !window.bayAuth.isLoggedIn()
             && typeof window.bayAuth.connect==='function' && typeof window.bayAuth.logout==='function')""")
        assert not unexpected,unexpected
        browser.close()
        print('Privy bridge loaded in Chromium with no login, network requests or errors.')
    sys.exit(0)

# Run against the local game and live anonymous Privy SDK. The test never
# provides an email, authorizes a wallet, or requests a transaction.
game_url = 'http://localhost:3000/?play=cup&game=proof'
screens = Path(__file__).resolve().parent / '.tmp'
screens.mkdir(exist_ok=True)


class Preview(BaseHTTPRequestHandler):
    """Serve the game under a second localhost origin outside Privy's allowlist."""
    def do_GET(self):
        if self.path != '/':
            self.send_error(404)
            return
        self.send_response(200)
        self.send_header('Content-Type', 'text/html; charset=utf-8')
        self.end_headers()
        self.wfile.write(b"""<!doctype html><link rel="icon" href="data:,">
          <style>body {margin:0} iframe {display:block;width:100vw;height:100vh;border:0}</style>
          <iframe name="game" allow="clipboard-write 'none'"
            src="http://localhost:3000/?play=cup&amp;game=proof&amp;extra=remove#discard"></iframe>""")


def check_login(context, preview_url):
    # Record only the anonymous wallet frame's readiness signal.
    context.add_init_script("""
        if (location.origin === 'http://localhost:3000') {
          window.privyReady = false
          window.addEventListener('message', event => {
            if (event.origin === 'https://auth.privy.io' &&
                event.data?.event === 'privy:iframe:ready' && !event.data.error)
              window.privyReady = true
          })
        }
    """)
    connect = '.mc-primary[data-fn="connect"]:enabled'
    preview = context.new_page()
    preview.goto(preview_url)
    game = preview.frame(name='game')
    game.locator(connect).click()
    help_dialog = game.locator('#wallet-help')
    help_dialog.wait_for(state='visible')
    assert help_dialog.locator('small').inner_text() == 'MB-FRAME · Embedded'
    assert not game.evaluate('window.privyReady || window.bayAuth.isLoggedIn()')
    assert game.locator('#privy-modal-content input').count() == 0
    link = help_dialog.locator('[data-open]')
    assert link.get_attribute('href') == game_url
    preview.screenshot(path=screens / 'wallet-help.jpg', quality=92)
    preview.set_viewport_size({'width': 390, 'height': 760})
    # The parent disallows clipboard writes, so the manual copy field must work.
    help_dialog.locator('[data-copy]').click()
    manual = help_dialog.locator('input[readonly]')
    manual.wait_for(state='visible', timeout=5000)
    assert manual.input_value() == game_url
    assert manual.evaluate('el => el.selectionStart === 0 && el.selectionEnd === el.value.length')
    preview.screenshot(path=screens / 'wallet-help-phone.jpg', quality=92)
    print('Blocked wallet frame stopped before email. Clean link and manual copy passed.')

    with context.expect_page() as opened:
        link.click()
    direct = opened.value
    direct.wait_for_url(game_url)
    assert direct.evaluate('window.opener === null && window.top === window')
    preview.close()
    direct.locator(connect).click()
    direct.wait_for_function('window.privyReady === true')
    email = direct.locator('#privy-modal-content input[type="email"]')

    def check_form(filename):
        # Ensure the input is usable after the entrance animation, without
        # clicking it or sending any data.
        email.click(trial=True, timeout=10000)
        assert not direct.evaluate('window.bayAuth.isLoggedIn()')
        direct.screenshot(path=screens / filename, quality=92, animations='disabled')

    check_form('login.jpg')
    direct.keyboard.press('Escape')
    email.wait_for(state='hidden', timeout=8000)
    direct.locator(connect).wait_for(state='visible', timeout=8000)
    direct.set_viewport_size({'width': 390, 'height': 760})
    direct.locator(connect).click()
    check_form('phone.jpg')
    print('Standalone wallet frame ready. Login opened, dismissed and reopened on mobile.')
    direct.goto(game_url + '&checkWallet=1')
    ready = direct.locator('#wallet-help [data-done]')
    ready.wait_for(state='visible')
    assert direct.evaluate('window.privyReady && !window.bayAuth.isLoggedIn()')
    assert email.count() == 0
    direct.screenshot(path=screens / 'wallet-check.jpg', quality=92)
    ready.click()
    direct.locator(connect).wait_for(state='visible')
    print('Wallet check completed without starting a sign-in.')


with ThreadingHTTPServer(('127.0.0.1', 0), Preview) as server, sync_playwright() as pl:
    Thread(target=server.serve_forever, daemon=True).start()
    browser = pl.chromium.launch(executable_path=which('chromium'),
                                 args=['--enable-unsafe-swiftshader', '--disable-dev-shm-usage'])
    try:
        context = browser.new_context(viewport={'width': 1120, 'height': 820})
        check_login(context, f'http://localhost:{server.server_port}/')
    finally:
        browser.close()
        server.shutdown()
