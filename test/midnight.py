"""Play the Zama Lounge with two local guests. Requires a fresh practice server."""
import os
from pathlib import Path
from shutil import which
from urllib.parse import urlparse
from playwright.sync_api import sync_playwright, expect

BASE=os.getenv('URL','http://127.0.0.1:3000/').rstrip('/')+'/'
assert urlparse(BASE).hostname in ['localhost','127.0.0.1','::1']
errors=[]
expect.set_options(timeout=28000)
def setup(browser,mobile):
    context=browser.new_context(viewport={'width':390 if mobile else 1230,'height':844 if mobile else 830},
                                is_mobile=mobile,has_touch=mobile)
    p=context.new_page()
    p.set_default_timeout(32000)
    p.on('pageerror',lambda e:errors.append(e.stack))
    p.goto(BASE+'?play=cup')
    expect(p.locator('.mc-park')).to_be_visible()
    p.locator('[data-fn=practice]').click()
    expect(p.locator('.mc-local-note')).to_be_visible()
    return p

def snap(p,name):
    p.screenshot(path='/tmp/midnight-'+name+'.jpg',quality=92)
    assert p.locator('.play-body').evaluate("e=>e.scrollWidth<=e.clientWidth+1")
    assert not p.locator('.mc-error').count(),p.locator('.mc-msg').inner_text()
def tab(p,name):p.locator('.mc-menu [data-tab='+name+']').click()
def main(p,name):p.locator('.mc-primary[data-fn='+name+']').click()
def button(p,name):p.locator('.vc-cipher [data-fn='+name+']').click()
def reveal(p):main(p,'decrypt')
def current(p):return int(p.locator('.mc-balance').inner_text().replace(',',''))
def tour(browser):
    a=setup(browser,False)
    snap(a,'derby')
    b=setup(browser,True)
    snap(b,'phone')
    for i,p in enumerate([a,b]):
        p.locator('[data-horse="'+str(i+1)+'"]').click()
        p.locator('[data-mc-stake="100"]').click()
        main(p,'enter')
        expect(p.locator('.mc-msg')).to_contain_text('Advance')
    expect(b.locator('.mc-seats')).to_have_text('2 / 20 tickets')
    a.locator('[data-fn=advance]').click()
    main(a,'settle')
    reveal(a)
    expect(a.locator('[data-fn=replay]')).to_be_visible()
    tab(a,'proof')
    picker=a.locator('[data-claim]')
    claim=int(picker.input_value())
    check=a.locator('[data-proof-action=verify]')
    check.click()
    expect(a.locator('.vc-good')).to_be_visible()
    snap(a,'proof')
    picker.select_option(str((claim+1)%4))
    check.click()
    expect(a.locator('.vc-bad')).to_be_visible()
    snap(a,'tamper')
    b.locator('.mc-receipt [data-fn=read]').click()
    main(b,'settle')
    reveal(b)
    expect(b.locator('[data-fn=replay]')).to_be_visible()
    tab(b,'proof')
    assert int(b.locator('[data-claim]').input_value())==claim
    print('Two guests confirmed the same Derby winner and rejected an altered claim.')
    tab(a,'tables')
    for game in range(4):
        a.locator('[data-vgame="'+str(game)+'"]').click()
        a.locator('[data-fn=quick'+str(game)+str(game%2)+']').click()
        reveal(a)
        expect(a.locator('.vc-draw')).to_contain_text('returned')
        snap(a,'quick'+str(game))
    before=current(a)+current(b)
    for p in [a,b]:tab(p,'poker')
    button(a,'pokerJoin')
    expect(a.locator('.vc-turn')).to_contain_text('Waiting')
    button(b,'pokerJoin')
    for p in [b,a]:
        reveal(p)
        expect(p.locator('.vc-face')).to_have_count(1)
    assert a.locator('.vc-face').get_attribute('aria-label')!=b.locator('.vc-face').get_attribute('aria-label')
    a.wait_for_timeout(450)
    snap(a,'poker')
    snap(b,'poker-phone')
    button(a,'pokerMove1')
    button(b,'pokerMove2')
    for p in [b,a]:
        expect(p.locator('.vc-turn')).to_contain_text('Showdown')
        reveal(p)
        expect(p.locator('.vc-turn')).to_contain_text('You ')
        expect(p.locator('.vc-face')).to_have_count(1)
    assert current(a)+current(b)==before
    print('All four quick tables and a two-wallet Cipher Poker hand passed.')
    b.close()
    a.locator('#exit-play').click()
    a.locator('#profile').click()
    a.locator('[data-tab=club]').click()
    a.locator('[data-join]').click()
    expect(a.locator('.club-score')).to_be_visible()
    snap(a,'club')
    a.locator('.club-games [data-game=slots]').click()
    expect(a.locator('.ss-spin')).to_be_visible()
    a.locator('#bay-private').click()
    expect(a.locator('.mc-cabinet')).to_be_visible()
    print('Club entry, navigation and return to the Zama Lounge passed.')
    assert not errors,errors

with sync_playwright() as pl:
    browser=pl.chromium.launch(executable_path=which('chromium'),args=['--enable-unsafe-swiftshader','--disable-dev-shm-usage'])
    try:tour(browser)
    except Exception:
        for i,c in enumerate(browser.contexts):
            if c.pages:
                p=c.pages[0]
                print('Screen',i,p.locator('body').inner_text()[:1200],errors)
                p.screenshot(path='/tmp/midnight-fail-'+str(i)+'.jpg',quality=85)
        raise
    finally:browser.close()
