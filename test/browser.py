"""Local browser tour. Run the server first. Screenshots go to /tmp/."""
from playwright.sync_api import sync_playwright
from shutil import which
from pathlib import Path
import os,sys
mobile='mobile' in sys.argv
width,height=(390,844) if mobile else (1250,800)
with sync_playwright() as pl:
 b=pl.chromium.launch(executable_path=which('chromium'),args=['--no-sandbox','--enable-unsafe-swiftshader','--disable-dev-shm-usage'])
 p=b.new_page(viewport={'width':width,'height':height},is_mobile=mobile,has_touch=mobile)
 errors=[]
 p.on('pageerror',lambda e:(errors.append(str(e)),print('ERROR',str(e)[:160])))
 p.on('console',lambda e:print(e.type,e.text[:150]) if e.type=='error' else None)
 p.set_default_timeout(30000)
 p.goto(os.getenv('URL','http://localhost:3000/'))
 p.wait_for_selector('#loading.loaded',state='attached')
 p.wait_for_selector('#online.connected')
 def shot(name):
    p.wait_for_timeout(320)
    print(name,p.locator('#chips').text_content(),p.locator('#bay-screen:not([hidden]) .play-body').evaluate_all('els=>els.map(e=>[e.offsetWidth,e.scrollWidth,e.offsetHeight,e.scrollHeight])'))
    p.screenshot(path='/tmp/view-'+('m-' if mobile else '')+name+'.jpg',quality=90,timeout=45000)
 def click(s):
    p.locator(s).first.click(force=True,timeout=15000)
 def got(s):
    p.wait_for_selector(s,state='visible',timeout=16000)
 shot('first')
 click('#games');got('.play-menu');shot('menu')
 games=[('slots','.ss-spin'),('blackjack','[data-act="deal"]'),('baccarat','.bac-deal'),('craps','.cr-controls .cr-roll'),('roulette','[data-spot="red"]'),('poker','[data-pk="bot"]'),('derby','[data-camera="0"]'),('cup','.mc-portrait')]
 for name,action in games:
    print('starting',name)
    click('[data-play="'+name+'"]')
    got('#bay-screen[data-view="'+name+'"] .play-body > :first-child:not(.bay-wait)')
    p.wait_for_timeout(350)
    if name!='cup' and not mobile:
       if p.locator(action).first.is_visible() and p.locator(action).first.is_enabled():
          click(action)
          p.wait_for_timeout(1700 if name=='slots' else 700)
    shot(name)
    if name=='poker':p.once('dialog',lambda d:d.accept())
    click('#bay-back');got('.play-menu')
 click('#exit-play')
 click('#profile');got('#handle');shot('profile')
 p.locator('#handle').fill('CoralGuest')
 click('[data-portrait="3"]')
 click('#editplayer .solid')
 p.wait_for_function("document.querySelector('#myname').textContent==='CoralGuest'")
 shot('after')
 print('Page errors',errors)
 assert not errors
 b.close()
