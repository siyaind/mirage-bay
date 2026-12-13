"""Exercise two independent poker clients on the local game server."""
import asyncio,time,os
from shutil import which
from playwright.async_api import async_playwright
BASE=os.getenv('URL','http://127.0.0.1:3000/').rstrip('/')+'/'
URL=BASE+'?play=poker'
start=time.monotonic()
def log(*a):print(int(time.monotonic()-start),*a,flush=True)
async def main():
 async with async_playwright() as pl:
  b=await pl.chromium.launch(executable_path=which('chromium'),args=['--no-sandbox','--disable-dev-shm-usage','--enable-unsafe-swiftshader'])
  errors=[]
  async def setup(i):
   c=await b.new_context(viewport={'width':550 if i else 920,'height':770},device_scale_factor=.85)
   async def safe(route):
    if route.request.url.startswith(BASE):await route.continue_()
    else:await route.abort()
   await c.route('**/*',safe)
   p=await c.new_page()
   p.on('pageerror',lambda err:errors.append(str(err)))
   p.on('console',lambda msg:log('console',i,msg.type,msg.text[:140]) if msg.type in ['error','info'] else None)
   p.set_default_timeout(18000)
   await p.goto(URL,timeout=36000)
   log('page loaded',i)
   await p.locator('button[data-pk=join]').wait_for(timeout=32000)
   log('ready',i,await p.locator('#myname').text_content(),await p.locator('#bay-stack span').text_content())
   return p
  pages=await asyncio.gather(setup(0),setup(1))
  A,B=pages
  try:
   assert await A.locator('#myname').text_content()!=await B.locator('#myname').text_content()
   await A.locator('button[data-pk=join]').click()
   await B.locator('button[data-pk=join]').filter(has_text="Join Guest").wait_for()
   await B.locator('button[data-pk=join]').click()
   await asyncio.gather(*(p.locator('.pk-active').wait_for() for p in pages))
   async def info(p):
    return await p.locator('.pk-game').evaluate("""el=>{
     const get=s=>el.querySelector(s)?.textContent;
     const cards=s=>Array.from(el.querySelectorAll(s+' .pk-card')).map(item=>item.getAttribute('aria-label')).filter(Boolean);
     return {street:get('.pk-street'),my:cards('.pk-mine'),their:cards('.pk-rival'),board:cards('.pk-board'),pot:get('.pk-pot'),turn:get('.pk-turn strong'),result:get('.pk-result'),chips:document.querySelector('#bay-stack span').textContent}
    }""")
   # Match every decision by checking public progress and whose turn it is.
   async def both():
    return await asyncio.gather(*(info(p) for p in pages))
   async def wait_sync(condition):
    for _ in range(140):
     pair=await both()
     if condition(pair):return pair
     await asyncio.sleep(.06)
    raise AssertionError(pair)
   pair=await both()
   own=[x['my'] for x in pair]
   assert len(set(own[0]+own[1]))==4
   log('Preflop',pair)
   for i in range(8):
    n=[0,0,3,3,4,4,5,5][i]
    assert pair[0]['board']==pair[1]['board'] and len(pair[0]['board'])==n
    assert all(x['their']==['Face down','Face down'] for x in pair)
    actor=next(k for k,x in enumerate(pair) if x['turn']=='Your turn')
    assert sum(1 for x in pair if x['turn']=='Your turn')==1
    if i==2:
     await asyncio.gather(*(p.screenshot(path='/tmp/pair-flop-'+str(j)+'.jpg',quality=88) for j,p in enumerate(pages)))
    action='call' if i==0 else 'check'
    log('decision',i,pair[actor]['street'],actor,action)
    await pages[actor].locator('[data-pk='+action+']').click()
    if i==7:break
    nextN=[0,0,3,3,4,4,5,5][i+1]
    pair=await wait_sync(lambda two:all(len(x['board'])==nextN for x in two) and (nextN!=n or two[actor]['turn']!='Your turn') and sum(1 for x in two if x['turn']=='Your turn')==1)
   pair=await wait_sync(lambda two: all(x['street']=='Showdown' and x['result'] for x in two))
   log('showdown',pair)
   assert all(pair[i]['their']==own[1-i] for i in range(2))
   assert sum(int(x['chips'].replace(',','')) for x in pair)==20000
   assert len(set(pair[0]['board']+own[0]+own[1]))==9
   assert pair[0]['board']==pair[1]['board']
   await asyncio.sleep(.5)
   await asyncio.gather(*(p.screenshot(path='/tmp/pair-done-'+str(j)+'.jpg',quality=92) for j,p in enumerate(pages)))
   await asyncio.gather(*(p.locator('#exit-play').click() for p in pages))
   await asyncio.gather(*(p.locator('#interface').wait_for() for p in pages))
   log('passed both clients',errors)
   assert not errors
  except Exception:
   log('errors',errors)
   await asyncio.gather(*(p.screenshot(path='/tmp/pair-fail-'+str(j)+'.jpg') for j,p in enumerate(pages)))
   raise
  finally:
   await b.close()
asyncio.run(main())
