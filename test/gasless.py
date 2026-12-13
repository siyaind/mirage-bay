"""Run after npm run build with Chromium and Python Playwright installed.

Use a real local profile challenge and WebSocket. The test wallet and simulated
Sepolia service never leave this browser. No Privy account or test ETH needed.
"""
import json
import os
import socket
import subprocess
import sys
from pathlib import Path
from shutil import which
from tempfile import TemporaryDirectory

from playwright.sync_api import sync_playwright, expect

ROOT = Path(__file__).resolve().parents[1]
TABLES = ["roulette", "blackjack", "craps", "baccarat"]

# The provider can only sign this server's human-readable login challenge.
PRIVY = """
import {Wallet, getBytes, toUtf8String} from 'ethers'
const wallet = Wallet.createRandom()
let connected = false
window.testPlay = {logins:0, opens:0, sessions:0, sends:[], ends:0, closes:0}
window.bayAuth = {
  isLoggedIn: () => connected,
  logout: async () => {connected = false},
  async connect() {
    connected = true
    return {address:wallet.address, requiresSponsor:true, provider:{
      async request({method,params}) {
        if(method!=='personal_sign' || params[1]!==wallet.address ||
            !toUtf8String(params[0]).startsWith('Sign in to Mirage Bay at '+location.origin+'\\n'))
          throw Error('Unexpected wallet request')
        window.testPlay.logins++
        return wallet.signMessage(getBytes(params[0]))
      }
    }}
  }
}
"""

RELAY = """
export default async function connect(pair) {
  const log = window.testPlay
  log.opens++
  let active = false, remaining = 0, expires = 0, balance = 10000, spin = null, quick = null
  const handle = n => '0x'+n.toString(16).padStart(64,'0')
  const info = () => ({active,remaining,expires})
  const spend = (name,amount) => {
    if(!active || !remaining || !pair.requiresSponsor) throw Error('Unapproved action')
    remaining--
    balance -= amount
    log.sends.push(name)
    return handle(log.sends.length)
  }
  return {
    account:pair.address, address:'0x'+'2'.repeat(40),
    requiresSponsor:pair.requiresSponsor, sponsored:!window.readOnly,
    sessionInfo:info,
    beginSession(){
      log.sessions++
      active = true
      remaining = 20
      expires = Date.now()+1800000
      return info()
    },
    endSession(){ active = false; log.ends++ },
    disconnect(){ active = false; log.closes++ },
    async read(){
      return {round:Math.floor(Date.now()/180000), entrants:0, latest:0,
        pools:[], balance:spin?handle(1+log.sends.length):'',
        spin:spin && {a:handle(11)}, quick:quick && {game:quick.game,stake:handle(22)}}
    },
    async spin(stake){
      spin = {a:1,b:2,c:3,payout:0,stake}
      return spend('spin',stake)
    },
    async quick(game,side,stake){
      quick = {game,side,stake,first:32,payout:0}
      return spend('quick',stake)
    },
    async decrypt(){ return {balance,spin,quick} }
  }
}
"""


def check(page, url):
    errors, frames = [], []
    page.on("pageerror", lambda error: errors.append(str(error)))
    page.on("websocket", lambda ws: ws.on("framesent", lambda data: frames.append(json.loads(data))))
    privy = subprocess.check_output(
        [ROOT / "node_modules/.bin/esbuild", "--bundle", "--minify", "--log-level=error"],
        input=PRIVY.encode(), cwd=ROOT)

    def intercept(route):
        target = route.request.url
        if target == url + "/privy.js":
            route.fulfill(body=privy, content_type="application/javascript")
        elif target == url + "/relay.js":
            route.fulfill(body=RELAY, content_type="application/javascript")
        elif target.startswith(url + "/"):
            route.continue_()
        else:
            route.abort()

    page.route("**/*", intercept)
    page.add_init_script("navigator.clipboard.writeText = async url => {window.invite = url}")
    page.set_default_timeout(20000)
    find = page.locator

    def click(selector):
        find(selector).click()

    def primary(action):
        return '.mc-primary[data-fn="' + action + '"]:enabled'

    def game(name):
        tab = "tables" if name in TABLES else name
        find(f'.mc[data-active="{tab}"]').wait_for()
        if name in TABLES:
            find(f'.vc-variants [data-vgame="{TABLES.index(name)}"][aria-pressed="true"]').wait_for()
        assert not find("#bay-stack").is_visible()
        assert not find('[data-fn="practice"]').is_visible()

    def log():
        return page.evaluate("window.testPlay")

    page.goto(url + "/?play=blackjack")
    game("blackjack")
    click("#bay-back")
    for name in ["poker", "derby", *TABLES, "slots"]:
        click(f'[data-play="{name}"]')
        game(name)
        click("#bay-invite")
        assert page.evaluate("window.invite") == f"{url}/?play=cup&game={name}"
        if name != "slots":
            click("#bay-back")
    click(primary("connect"))
    find(primary("enable")).wait_for()
    expect(find(".mc-balance")).to_have_text("10,000")
    click(primary("enable"))
    approve = 'dialog.mc-consent [data-fn="begin"]'
    find(approve).wait_for()
    page.keyboard.press("Escape")
    find(approve).wait_for(state="hidden")
    assert log()["sessions"] == 0 and not log()["sends"]
    click(primary("enable"))
    click(approve)
    find(primary("spin")).wait_for()
    assert not log()["sends"]
    click('[data-mc-stake="100"]')
    click(primary("spin"))
    click(primary("decrypt"))
    expect(find(".mc-balance")).to_have_text("9,900")

    # Remount a different game using the same wallet and session.
    click("#exit-play")
    click("#games")
    click('[data-play="roulette"]')
    game("roulette")
    click('[data-mc-stake="25"]')
    click(".vc-s0:enabled")
    click(primary("decrypt"))
    expect(find(".mc-balance")).to_have_text("9,875")
    click('[data-tab="poker"]')
    expect(find('[data-fn="pokerJoin"]')).to_be_enabled()
    click('.mc-receipt [data-fn="endSession"]')
    find(primary("enable")).wait_for()
    expect(find('[data-fn="pokerJoin"]')).to_be_disabled()
    click('[data-tab="tables"]')
    expect(find(".vc-s0")).to_be_disabled()
    click("#exit-play")
    click("#profile")
    assert not find("#refill, #history, [data-tab=club]").count()
    click("#auth")
    expect(find("#auth")).to_contain_text("Sign in")
    assert log() == dict(logins=1, opens=1, sessions=1, sends=["spin", "quick"], ends=1, closes=1)

    # A wallet without sponsorship can read but has no paid play controls.
    page.evaluate("window.readOnly=true")
    click("#open-vault")
    click('[data-tab="tables"]')
    click(primary("connect"))
    find('.mc-links a[href*="/address/"]').wait_for()
    expect(find(".vc-s0")).to_be_disabled()
    assert not find(primary("enable")).is_visible()
    assert log()["sends"] == ["spin", "quick"]
    assert not errors, errors
    assert not any(frame["kind"] in ("act", "join", "refill", "club") for frame in frames)
    visits = {frame["id"] for frame in frames if frame["kind"] == "venue"}
    assert visits.issuperset(["poker", "derby", "slots", *TABLES]), visits

    if "links" in sys.argv:
        for name in ["poker", "derby", *TABLES, "slots"]:
            page.goto(f"{url}/?play=cup&game={name}")
            game(name)
            find(primary("connect")).wait_for()
        assert not errors, errors


def main():
    mobile = "mobile" in sys.argv
    with TemporaryDirectory() as tmp, socket.socket() as sock, sync_playwright() as pl:
        sock.bind(("127.0.0.1", 0))
        port = sock.getsockname()[1]
        sock.close()
        # Explicit environment prevents even a developer's local Redis from being used.
        server = subprocess.Popen(["node", "server.mjs"], cwd=ROOT, stdout=subprocess.PIPE,
                                  env={"PORT": str(port), "PATH": os.environ["PATH"],
                                       "BAY_STATE": tmp + "/profiles.json"})
        try:
            assert server.stdout.readline().startswith(b"Mirage Bay at ")
            browser = pl.chromium.launch(executable_path=which("chromium"),
                                         args=["--enable-unsafe-swiftshader", "--disable-dev-shm-usage"])
            page = browser.new_page(viewport={"width": 390, "height": 844} if mobile
                                    else {"width": 1200, "height": 820},
                                    is_mobile=mobile, has_touch=mobile, reduced_motion="reduce")
            check(page, "http://127.0.0.1:" + str(port))
            browser.close()
        finally:
            server.terminate()
            server.wait(timeout=10)
    print("Passed all seven vault routes, simulated sponsored moves, logout and read-only mode")


if __name__ == "__main__":
    main()
