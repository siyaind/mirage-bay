from playwright.sync_api import sync_playwright
from shutil import which
from time import monotonic
import os,sys
url=os.environ.get('URL','http://localhost:3000/')
with sync_playwright() as pl:
 b=pl.chromium.launch(executable_path=which('chromium'),args=['--no-sandbox','--enable-unsafe-swiftshader','--disable-dev-shm-usage'])
 w,h=map(int,sys.argv[1:3]) if len(sys.argv)>2 else (1440,900)
 p=b.new_page(viewport={'width':w,'height':h},has_touch=(w<800))
 p.set_default_timeout(30000)
 p.on('pageerror',lambda e:print('error',e))
 p.on('console',lambda e:print(e.type,e.text[:300]) if e.type!='warning' else None)
 start=monotonic()
 p.goto(url)
 p.wait_for_selector('#loading.loaded',state='attached',timeout=13000)
 p.wait_for_timeout(500)
 def shot(name):
    print(name,round(monotonic()-start,2))
    p.screenshot(path='/tmp/mb-'+name+'.jpg',quality=94,timeout=30000)
 shot(sys.argv[3] if len(sys.argv)>3 else 'initial')
 if 'more' in sys.argv:
    p.keyboard.press("m");p.wait_for_timeout(280);shot('map')
    p.keyboard.press("Escape")
    p.keyboard.press("h");p.wait_for_timeout(320);shot('help')
 b.close()
