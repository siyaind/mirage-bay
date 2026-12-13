import * as T from 'three'

import {createElement, ExternalLink, Coins,Gamepad2, LockKeyhole, UserRound, UsersRound, Activity, LogOut, Wallet, Flag, Spade, Diamond, Club, ChevronRight, Footprints, X, CircleDot, Cherry, Check, Smile, Share2, RefreshCw, Copy, Dice5, ArrowLeft} from 'lucide'
import {sites,local} from './plaza.js'
import {replay} from './replay.js'
import {session} from './session.js'
import {social} from './social.js'
import {person} from './people.js'
import {poster} from './posters.js'
import blackjack from './games/blackjack.js'
import poker from './games/poker.js'
import roulette from './games/roulette.js'
import slots from './games/slots.js'
import craps from './games/craps.js'
import baccarat from './games/baccarat.js'
import derby from './games/derby.js'
import cup from './cup.js'
import {progressPanel} from './progression.js'

const icon=n=>createElement(n).outerHTML
const places={
  cup:['Zama Lounge','Midnight Derby + 6',LockKeyhole,cup],
  derby:['Royal Derby','Live racing',Flag,derby,0,-7.75],
  poker:['Poker','Heads-up Hold’em',Spade,poker,-6.47,-15.71],
  blackjack:['Blackjack','Beat the dealer',Club,blackjack,-6.47,-7.27],
  roulette:['Roulette','Live European wheel',CircleDot,roulette,6.47,-7.27],
  slots:['Sunset Sevens','Three-reel slots',Cherry,slots,-12.5,-7.95],
  craps:['Craps','Pass line & field',Dice5,craps,0,-15.71],
  baccarat:['Baccarat','Punto banco',Diamond,baccarat,6.47,-15.71]
}
// The legacy simulator exists only on the development server with --practice.
const classic=typeof window.__bayPractice==='function'
if(!classic){
  for(const [id,labels] of Object.entries({
    derby:['Midnight Derby','Live racing · 3 min'],
    poker:['Cipher Poker','Heads-up Kuhn'],
    blackjack:['Blackjack','Dealer on 16'],
    roulette:['Roulette','Low or high'],
    slots:['Slots','Encrypted reels'],
    craps:['Craps','Under or over 7'],
    baccarat:['Baccarat','Point duel']
  }))places[id].splice(0,2,...labels)
}
const ids=Object.keys(places)
const $=s=>document.querySelector(s)
const money=n=>n.toLocaleString('en-US')
const bind=(sel,fn)=>$(sel).onclick=fn
const emotes=['👋','👏','🔥','💎']
const gameLink=new URL(location.href).searchParams.get('play')
const tabBtn=(id,title,sym)=>`<button type="button" id="${id}" aria-label="${title}" title="${title}">${icon(sym)}</button>`
let loadingPrivy
const waitForPrivy=()=>{
 if(window.bayAuth)return Promise.resolve()
 if(loadingPrivy)return loadingPrivy
 loadingPrivy=new Promise((resolve,reject)=>{
   const script=document.createElement('script')
   if(!document.querySelector('link[rel=preconnect][href="https://auth.privy.io"]')){
     const hint=document.createElement('link')
     hint.rel='preconnect';hint.href='https://auth.privy.io'
     document.head.append(hint)
   }
   const error=()=>{
     clearTimeout(timer)
     loadingPrivy=null
     reject(Object.assign(Error('Could not load sign-in. Please refresh the game.'),{code:'MB-LOAD'}))
   }
   const timer=setTimeout(error,45000)
   script.src='/privy.js';script.onload=()=>{clearTimeout(timer);window.bayAuth?resolve():error()}
   script.onerror=error
   document.head.append(script)
 })
 return loadingPrivy
}
// Anchor the menu and the proximity triggers to the same points on the resort map.
function anchor(id,x=places[id][4],z=places[id][5]){
 const race=id==='derby'
 const [cx,cz,r]=sites[race?'derby':'casino']
 const at=(a,b,y)=>new T.Vector3(cx+a*Math.cos(r)+b*Math.sin(r),y,cz+b*Math.cos(r)-a*Math.sin(r))
 const slot=id==='slots'
 const home=race?at(x,z,0):slot?at(x-Math.sign(x)*1.71,z,0):at(x,z+2.65,0)
 const focal=at(x,z,slot?1.65:1.18)
 const cam=slot?at(x-Math.sign(x)*2.66,z,1.92):at(x,z+3.36,2.78)
 return {id,home,focal,cam,yaw:slot?Math.sign(x)*Math.PI/2-r:-r,tag:at(x,z,slot?2.68:2.05)}
}
export const points=ids.filter(id=>id!=='cup').map(id=>anchor(id))
for(const x of [-12.5,12.5])for(const z of [-7.95,-15.48])if(x>0||z!==-7.95)points.push(anchor('slots',x,z))
export function resort(game,input,hero,shadow,sonic){
 const {position:p,camera}=game,sceneGuests=social(game)
 game.ticks.push(sceneGuests.tick)
 let me=null,avatar=0,outfit=0,loungeTab="derby",roster=[],panel='',busy=false,requested=null,active='',mount,focused
 let toastTimer,newPlayer=true,lastSend=0,near,lastView=null,walletBusy=false
 let vault,privateChips=null,venue=''
 const chipText=()=>Number.isSafeInteger(privateChips)?money(privateChips):me?.wallet?'Encrypted':'Private'
 function clearVault(){
    const previous=vault
    vault=null
    privateChips=null
    previous?.pair.sponsor?.end?.()
    previous?.ready.then(service=>service.disconnect(),()=>{})
    balance()
 }
 // Reuse one wallet-bound service across game visits. Its viewing key and
 // approval remain in this page and never enter storage or the social socket.
 async function openVault(pair,status){
    if(net.wallet!==pair)throw Error('Reconnect your wallet to play.')
    if(vault?.pair!==pair){
       clearVault()
       const entry=vault={pair,status}
       const path='/relay.js'
       entry.ready=import(path).then(m=>m.default({...pair,requiresSponsor:!classic||pair.requiresSponsor},
         message=>entry.status?.(message)))
       entry.ready.catch(()=>{if(vault===entry)clearVault()})
    }
    const entry=vault
    entry.status=status
    const service=await entry.ready
    if(vault!==entry||net.wallet!==pair)throw Error('Reconnect your wallet to play.')
    return service
 }
 function currentTab(id){
    if(id==='tables')return
    loungeTab=id
    if(classic)return
    const next=id==='proof'?'cup':id
    if(next===venue)return
    venue=next
    if(net.online)net.request('venue',{id:venue})
 }
 let returningFromPrivy=new URLSearchParams(location.search).has('privy_oauth_code')
 let focusAt=0,resetAngle,focusPoint,ownMesh=hero.root.children[0]
 const originalHero={...hero}
 const visitor=()=>me?.name||'Guest'
 const setAvatar=(index,look=0)=>{
   if(avatar===index&&outfit===look)return
   const model=index||look?person(index,look):originalHero
   hero.root.remove(ownMesh)
   ownMesh=index||look?model.root.children[0]:originalHero.mesh
   hero.root.add(ownMesh)
   hero.update=model.update;avatar=index;outfit=look
 }
 originalHero.mesh=ownMesh
 const hud=$('#interface')
 hud.insertAdjacentHTML('beforeend',`
  <div id="bank-strip"><button id="profile" title="Profile and chips" aria-label="Profile and chips" class="glass"><i>${icon(UserRound)}</i><span><small id="myname">Guest</small><strong>${icon(Coins)}<span id="chips">…</span></strong></span></button>
  <button class="glass" id="online" title="Players and invites"><i></i><span>Connecting</span>${icon(UsersRound)}</button></div>
  <div id="live-marks"></div>
  <div id="play-dock">
   <button class="glass" id="zama" aria-label="Zama Lounge">${icon(LockKeyhole)}<span>Zama Lounge</span></button>
   <button class="solid" id="games">${icon(Gamepad2)} Games <kbd>G</kbd></button>
  </div>
  <button class="glass" id="nearby" hidden></button>
  <div id="cheers"><button class="glass" id="emotes" aria-label="Reactions">${icon(Smile)}</button>
  <div class="glass" id="reactions" hidden>${emotes.map((e,i)=>`<button data-emoji="${i+1}">${e}</button>`).join('')}</div></div>`)
 document.body.insertAdjacentHTML('beforeend',`
 <div id="bay-screen" hidden><section id="bay-box" role="dialog" aria-modal="true" aria-labelledby="play-name">
  <div class="bay-bar"><button id="bay-back" title="All games" aria-label="All games">${icon(ArrowLeft)}</button><span class="bay-symbol"></span><div><small id="play-sub"></small><strong id="play-name"></strong></div><div class="bay-spacer"></div>
  <button id="bay-stack" title="Test chips · no cash value">${icon(Coins)} <span></span></button>
  ${tabBtn('bay-invite','Invite a friend',Share2)}
  <button id="exit-play" title="Exit" aria-label="Exit"><span>Leave</span>${icon(X)}</button></div>
  <div class="play-body"></div>
 </section></div>
 <div id="bay-toast" role="status" hidden></div>`)
 const screen=$('#bay-screen'),box=$('#bay-box'),body=()=>box.querySelector('.play-body')
 const nearby=$('#nearby')
 const iconTags=points.map((a,i)=>{
    const label=document.createElement('button')
    label.className='table-mark'
    label.innerHTML=icon(places[a.id][2])+places[a.id][0]
    label.onclick=()=>walkTo(a)
    $('#live-marks').appendChild(label);label.hidden=true
    return label
 })
 function toast(s){
    const m=$('#bay-toast');m.textContent=s;m.hidden=false
    clearTimeout(toastTimer);toastTimer=setTimeout(()=>m.hidden=true,4100)
 }
 function balance(){
    if(!me)return
    $('#myname').textContent=visitor()
    $('#chips').textContent=classic?money(me.chips):chipText()
    if(classic){
       $('#bay-stack span').textContent=me.chips<100?'Refill':money(me.chips)
       $('#bay-stack').classList.toggle('needs-refill',me.chips<100)
    }
    $('#profile').classList.toggle('member',!!me.wallet)
 }
 function onlineText(){
   $('#online').classList.toggle('connected',net.online)
   $('#online span').textContent=net.online?Math.max(1,roster.length)+' online':'Connecting'
   if(panel==='games')for(const b of document.querySelectorAll('[data-count]')){
      const count=roster.filter(a=>a.game===b.dataset.count).length
      b.hidden=!count;b.textContent=count+' playing'
   }
 }
 const net=session({
    warn:toast,
    online(on,code){
       if(on&&venue)net.request('venue',{id:venue})
       if(!on&&code===4001&&vault){clearVault();if(active==='cup')close()}
       queueMicrotask(()=>{onlineText();if(code===4001)$('#online span').textContent='Reconnect'})
    },
    world(people,track){
       game.derbyStatus=track;roster=people;sceneGuests.update(people,me?.id);onlineText()
    },
    state(player,view){
       if(vault&&net.wallet!==vault.pair){clearVault();if(active==='cup')close()}
       me=player;balance();setAvatar(me.avatar,me.outfit||0)
       if(active&&active!=='cup'&&active!==me.game&&mount){
          close();toast('Your seat expired while you were away. Choose a game to sit down again.')
       }
       if(classic&&me.game&&active===me.game&&view){lastView=view;mount?.update(view)}
       if(newPlayer){
          newPlayer=false
          const id=ids.includes(gameLink)?gameLink:me.game
          if(id&&ids.includes(id)&&!game.layer)setTimeout(()=>{if(!panel)play(id,undefined,id==='cup'?new URLSearchParams(location.search).get('game')||'derby':'derby')},100)
          if(returningFromPrivy&&(!id||classic&&id!=='cup')){returningFromPrivy=false;connectProfile()}
       }
    }
 })
 game.now=net.now
 function frame(type,title,sub,symbol){
   if($('#panel').open)$('#close').click()
   game.layer=true;input.paused=true;input.cancel();requested=null
   $('#reactions').hidden=true
   panel=type;screen.dataset.view=type;screen.hidden=false
   hud.hidden=true
   $('#play-sub').textContent=sub
   $('#play-name').textContent=title
   $('.bay-symbol').innerHTML=icon(symbol)
   $('#bay-back').hidden=!ids.includes(type)
   $('#bay-invite').hidden=type==='profile'
   $('#bay-stack').hidden=!classic||type==='cup'||type==='profile'
   $('#exit-play span').hidden=!ids.includes(type)
   body().replaceWith(Object.assign(document.createElement('div'),{className:'play-body'}))
   $('#exit-play').focus({preventScroll:true})
   return body()
 }
 let stopReplay
 function playReplay(data){
   if(stopReplay||active!=='cup')return
   return new Promise((resolve,reject)=>{
      const host=document.createElement('div')
      host.style.cssText='position:fixed;inset:0;z-index:6'
      document.body.append(host)
      hero.root.visible=shadow.visible=false;screen.hidden=true;game.playing=true
      let restore
      const done=()=>{
         restore?.();host.remove()
         game.playing=false;game.paint=true;screen.hidden=false
         delete game.overrideTrack
         hero.root.visible=shadow.visible=!input.eye
         stopReplay=null;resolve()
      }
      try{stopReplay=done;restore=replay(host,game,data,done)}
      catch(e){reject(e);done()}
   })
 }
 function end(){
   stopReplay?.()
   $('#bay-private')?.remove()
   mount?.destroy?.();mount=null
   if(vault)vault.status=null
   if(venue)currentTab('')
   if(active&&active!=='cup')net.request('leave')
   active='';game.playing=false;focused=null;game.pauseWorld=false
   hero.root.visible=shadow.visible=true
 }
 function close(){
   end();game.layer=false;panel='';hud.hidden=false;screen.hidden=true
   body().replaceChildren();input.paused=false;$('#view').focus({preventScroll:true})
 }
 function leave(home=false){
   if(!panel||walletBusy&&!window.bayAuth?.cancelWait?.())return
   if(active==='poker'&&lastView?.phase==='hand'&&!confirm('Leave the hand and fold?'))return
   if(home){end();menu()}else close()
 }
 bind('#exit-play',()=>leave())
 bind('#bay-back',()=>leave(true))
 bind('#bay-invite',share)
 bind('#bay-stack',async()=>{
   if(me?.chips<100){if(await net.request('refill'))toast('Your play balance is back to 10,000 chips.')}
   else toast('Free play chips have no cash value. Refill below 100.')
 })
 screen.onpointerdown=e=>{if(e.target===screen&&!active)leave()}
 document.addEventListener('keydown',e=>{
    if(e.altKey||e.ctrlKey||e.metaKey||e.repeat||walletBusy||$('#panel').open||$('#wallet-help')?.open||$('.mc-consent')?.open)return
    if(stopReplay){if(e.key==='Escape')stopReplay();return}
    if(e.key==='Escape'&&panel){e.preventDefault();leave();return}
    if(e.target.matches('input,textarea')||panel)return
    if(e.code==='KeyG'){e.preventDefault();menu()}
    if(e.code==='KeyE'&&near){e.preventDefault();play(near.id,near)}
 })
 async function share(){
   const url=new URL(location.origin+location.pathname)
   if(active)url.searchParams.set('play',active)
   if(active==='cup')url.searchParams.set('game',loungeTab)
   try{await navigator.clipboard.writeText(url.href);toast('Invite link copied. Share it to meet here.')}
   catch{prompt('Copy this invite link',url.href)}
 }
 function walkTo(a){
    if(panel)close()
    const d=p.distanceTo(a.home)
    if(d<1.1)return play(a.id,a)
    input.go(a.home.x,a.home.z,places[a.id][0])
    requested=a
    if(!input.path.length){requested=null;toast('Move a little closer to the table.')}
 }
 game.manual=()=>{requested=null}
 game.arrive=()=>{const a=requested;requested=null;if(a&&!panel&&a.home.distanceTo(p)<1.05)queueMicrotask(()=>play(a.id,a))}
 function menu(){
    const content=frame('games','Choose a game','Mirage Bay',Gamepad2)
    content.innerHTML=`<section class="play-menu">${ids.map(id=>{
      const [title,desc]=places[id]
      return `<article class="tile tile-${id}"><button data-play="${id}">
      <div class="picture">${poster(id)}<small hidden data-count="${id}"></small></div>
      <div class="tile-info"><strong>${title}</strong><span>${desc}</span></div></button>
      ${id==='cup'?'<span class="chain-chip">FHE</span>':`<button class="walk-here" data-walk="${id}" title="Walk to ${title}" aria-label="Walk to ${title}">${icon(Footprints)}</button>`}</article>`
    }).join('')}</section><div class="bay-note">${icon(Footprints)} Select a game to sit down, or tap its footprints to walk there.</div><div class="bay-notice">This project is not audited, endorsed or operated by Zama. Use at your own risk.</div>`
    content.onclick=e=>{
       const {play:id,walk}=e.target.closest('button')?.dataset||{}
       if(id)play(id)
       if(walk)walkTo(points.find(a=>a.id===walk))
    }
    onlineText()
 }
 async function play(id,a=points.find(pt=>pt.id===id),initial='derby'){
    if(busy||active||!ids.includes(id))return
    if(!classic&&id!=='cup'){initial=id;id='cup'}
    if(id!=='cup'&&!net.online){toast('Connecting to the resort. Try again shortly.');return}
    busy=true
    const [title,,sym,load]=places[id]
    const root=frame(id,title,id==='cup'?'Zama · Ethereum Sepolia':id==='derby'?'Mirage Bay':'Aurora Casino',sym)
    const api={replay:playReplay,tab:currentTab,practice:window.__bayPractice,world:game,now:net.now,me:()=>me,initial,close:()=>leave(),connect:login,
       resumeLogin:id==='cup'&&(returningFromPrivy||!!net.wallet),
       balance:value=>{if(!classic&&root.isConnected&&vault){privateChips=value;balance()}},
       canSignOut:()=>window.bayAuth?.isLoggedIn()||!!net.me?.wallet,signOut,
       mode:practice=>{if(root.isConnected)$('#play-sub').textContent=practice?'Hardhat · Local simulation':'Zama · Ethereum Sepolia'},
       chain:openVault,
       sound:s=>sonic[s]?.(),
       async send(action){
          if(busy||active!==id||!root.isConnected)return false
          busy=true
          try{return await net.request('act',{id,action})}finally{busy=false}
       }}
    try{
       if(id!=='cup'){
          // Preserve the character's location on leaving, with a clear path away from the table.
          hero.root.visible=shadow.visible=false;game.playing=true
          input.place(a.home.x,a.home.z,a.yaw)
          net.move(p,hero.root.rotation.y)
          focused=a
          focusAt=performance.now()
          const viewMatrix=new T.Matrix4().lookAt(a.cam,a.focal,new T.Vector3(0,1,0))
          resetAngle=new T.Quaternion().setFromRotationMatrix(viewMatrix)
          focusPoint=a.cam
          active=id;lastView=null
          root.innerHTML='<div class="bay-wait">Taking your seat…</div>'
          const ok=await net.request('join',{id})
          if(!root.isConnected||active!==id)return
          if(!ok||!lastView){close();return}
          if(id==='derby')game.derbyStatus=lastView.track
       }else active=id
       root.replaceChildren()
       mount=load(root,api)
       if(id==='cup'&&!returningFromPrivy&&new URLSearchParams(location.search).get('checkWallet')==='1'){
         history.replaceState(history.state,'',gameUrl())
         checkWallet()
       }
       if(id==='cup')returningFromPrivy=false
       if(id!=='cup')mount.update(lastView)
       if(id!=='cup'){
          const special=document.createElement('button')
          special.id='bay-private';special.title='Open '+({poker:'Cipher Poker',derby:'Midnight Derby',slots:'Private slots'}[id]||'this table’s private side game')+' in the Zama Lounge'
          special.setAttribute('aria-label',special.title)
          special.innerHTML=icon(LockKeyhole)+'<span>Zama</span>'
          special.onclick=()=>{
             if(busy)return
             if(id==='poker'&&lastView?.phase==='hand'&&!confirm('Leave the hand and fold?'))return
             end();play('cup',null,id)
          }
          $('#bay-stack').before(special)
       }
       sonic.step()
    }catch(e){console.error(e);toast('Unable to open the game. Try again.');close()}
    finally{busy=false}
 }
 bind('#games',menu)
 bind('#zama',()=>play('cup'))
 bind('#nearby',()=>{if(near)play(near.id,near)})
 bind('#emotes',()=>$('#reactions').hidden=!$('#reactions').hidden)
 bind('#reactions',e=>{
    const index=Number(e.target.dataset.emoji)
    if(!index)return
    $('#reactions').hidden=true;net.request('emote',{emote:index});toast(emotes[index-1]+'  Sent to nearby players')
 })


 function gameUrl(){
    // Do not carry OAuth parameters, session details or fragments into a new tab.
    const url=new URL('/',location.origin)
    url.searchParams.set('play','cup')
    if(active==='cup'&&loungeTab!=='derby')url.searchParams.set('game',loungeTab)
    return url
 }
 function walletDialog(){
    const dialog=document.createElement('dialog')
    dialog.id='wallet-help'
    dialog.setAttribute('aria-labelledby','wallet-help-title')
    dialog.innerHTML=`
      <div class="wh-title"><span>${icon(LockKeyhole)} Mirage Bay · Privy</span>
      <button type="button" aria-label="Close wallet help" data-dismiss>${icon(X)}</button></div>
      <div data-result aria-live="polite"></div>`
    dialog.querySelector('[data-dismiss]').onclick=()=>dialog.close()
    dialog.onclose=()=>dialog.remove()
    document.body.append(dialog)
    return dialog
 }
 async function checkWallet(){
    if(walletBusy||$('#wallet-help')?.open)return
    const dialog=walletDialog()
    const result=dialog.querySelector('[data-result]')
    result.innerHTML=`<h2 id="wallet-help-title">Checking Privy…</h2>
      <p>Waiting for the secure wallet window to respond. This check won’t sign you in or create a wallet.</p>`
    dialog.showModal()
    try{
      await waitForPrivy()
      if(!dialog.open)return
      const cancel=()=>window.bayAuth.cancelWait?.()
      dialog.addEventListener('close',cancel,{once:true})
      try{
        await window.bayAuth.check(status=>{
          if(dialog.open)result.querySelector('p').textContent=status
        })
      }finally{dialog.removeEventListener('close',cancel)}
      if(!dialog.open)return
      result.innerHTML=`<h2 id="wallet-help-title">Privy is ready</h2>
        <p>The secure wallet window responded. Choose <strong>Connect wallet</strong> in the lounge to continue. Use your original email if prompted.</p>
        <button type="button" data-done>${icon(Check)} Return to the lounge</button>`
      result.querySelector('button').onclick=()=>dialog.close()
    }catch(e){
      if(dialog.open)walletHelp(e.code||'MB-LOAD',dialog)
    }
 }
 function walletHelp(code,dialog=walletDialog()){
    const url=gameUrl()
    const embedded=window.self!==window.top
    const setup=code==='MB-CREATE'
    const showLink=embedded&&!setup
    const [title,description]=setup?
      ['Wallet setup paused','Your account signed in, but Privy hasn’t confirmed a wallet yet. Choose <strong>Connect wallet</strong> again to check for an existing wallet first.']:
      showLink?
      ['Open the game in a browser tab','Privy couldn’t finish connecting here. Open Mirage Bay directly in Chrome or Safari and choose <strong>Connect wallet</strong> with the same email.']:
      code==='MB-ISOLATED'?
      ['Wallet window unavailable','This page uses cross-origin isolation, which can block Privy. Use the game’s local server at <strong>localhost:3000</strong> or its configured production site.']:
      code==='MB-WINDOW'?
      ['Wallet window missing','Privy loaded, but its secure wallet window is missing. Try a clean browser profile and run the check again.']:
      code==='MB-POLICY'?
      ['Wallet window blocked','The page’s security policy blocked Privy. The site owner needs to allow <strong>auth.privy.io</strong> for wallet windows.']:
      code==='MB-SDK'?
      ['Wallet connection delayed','Privy responded, but the wallet connection is still starting. Reload to check again.']:
      code==='MB-LOAD'?
      ['Privy didn’t load','Check your network connection and reload to try again.']:
      code==='MB-REACH'?
      ['Couldn’t reach Privy','The connection check to <strong>auth.privy.io</strong> failed. Try a mobile hotspot or a different network, then check again.']:
      ['Wallet window unavailable','The secure window at <strong>auth.privy.io</strong> didn’t respond. Try a Chrome Guest window without extensions, then a different network. No email code is needed for this check.']
    dialog.querySelector('[data-result]').innerHTML=`
      <h2 id="wallet-help-title">${title}</h2>
      <p>${description}</p>
      ${showLink?`<a data-open target="_blank" rel="noopener noreferrer">${icon(ExternalLink)} Open in new tab</a>`:
          setup?`<button type="button" data-done>Return to the game</button>`:
          `<a data-reload>${icon(RefreshCw)} Reload and check again</a>`}
      ${!setup?`<button type="button" data-copy>${icon(Copy)} Copy game link</button>
      <input hidden readonly aria-label="Game link">`:''}
      <div role="status">You can close this message and keep playing as a guest.</div>
      <small></small>`
    dialog.querySelector('small').textContent=code+' · '+(embedded?'Embedded':'Browser tab')
    if(!dialog.open)dialog.showModal()
    if(setup){dialog.querySelector('[data-done]').onclick=()=>dialog.close();return}
    const input=dialog.querySelector('input')
    const report=dialog.querySelector('[role=status]')
    input.value=url.href
    const retry=new URL(url)
    retry.searchParams.set('checkWallet','1')
    dialog.querySelector('a').href=showLink?url.href:retry.href
    dialog.querySelector('[data-copy]').onclick=async()=>{
      try{
        await navigator.clipboard.writeText(url.href)
        report.textContent='Link copied. Paste it into a regular browser tab.'
      }catch{
        input.hidden=false
        input.select()
        report.textContent='Copy the selected link and paste it into your browser.'
      }
    }
 }
 async function login(status=toast){
    if(net.wallet)return net.wallet
    if(walletBusy)throw Error('A wallet request is already open.')
    if(!net.online)throw Error('Reconnect to the resort first. If the game is open in another tab, close that tab and reload here.')
    walletBusy=true
    try{
      status('Opening Privy…')
      await waitForPrivy()
      const pair=await window.bayAuth.connect(status)
      status('Approve the Mirage Bay sign-in message in your wallet. No gas is needed.')
      await net.login(pair)
      if(venue)net.request('venue',{id:venue})
      toast('Wallet connected')
      return pair
    }catch(e){
      if(/^MB-(FRAME|REACH|WINDOW|ISOLATED|POLICY|SDK|LOAD|CREATE)$/.test(e?.code)&&!$('#wallet-help')?.open)walletHelp(e.code)
      throw e
    }finally{walletBusy=false}
 }
 async function signOut(){
    if(walletBusy)return
    walletBusy=true
    clearVault()
    try{
      await waitForPrivy()
      await window.bayAuth.logout()
      await net.logout()
      if(venue)net.request('venue',{id:venue})
    }finally{walletBusy=false}
 }
 async function connectProfile(){
   try{await login();if(panel==='profile')profile()}
   catch(e){toast(e.code===4001?'Wallet request cancelled.':String(e.message).slice(0,120))}
 }
 function profile(tab='player'){
    if(!net.me){toast('Connecting to the resort…');return}
    const who=net.me
    const b=frame('profile',tab==='player'?'Your profile':tab==='club'?'Midnight Club':'Players online','Mirage Bay',tab==='player'?UserRound:UsersRound)
    const users=tab==='online',club=tab==='club'
    const pics=sceneGuests.portraits()
    const actionName=id=>places[id]?.[0]||'Free roam'
    let look=who.avatar
    b.innerHTML=`<section class="account"><div class="tabrow"><button data-tab="player" class="${tab==='player'?'sel':''}">${icon(UserRound)} My player</button>${classic?`<button data-tab="club" class="${club?'sel':''}">${icon(Flag)} Club</button>`:''}<button data-tab="online" class="${users?'sel':''}">${icon(UsersRound)} Online · ${roster.length}</button></div>
    ${club?'<div id="club-panel"></div>':users?`<div class="roster">${roster.map((u,i)=>`<div><img src="${pics[u.avatar]}" alt=""><strong data-person="${i}"></strong><span>${actionName(u.game)}</span></div>`).join('')}</div><button class="solid" id="copy-bay">${icon(Copy)} Copy invite link</button>`:`
      <div class="purse">
      ${!classic?`<div><small>ZAMA CHIPS</small><strong>${icon(Coins)} ${chipText()}</strong></div>
      <div class="balance-actions"><button id="open-vault">${icon(LockKeyhole)} Open vault</button></div></div>`:`
      <div><small>PLAY CHIPS</small><strong>${icon(Coins)} ${money(who.chips)}</strong></div>
      <div class="balance-actions"><button id="history">${icon(Activity)} History</button>${who.chips<100?`<button id="refill">${icon(RefreshCw)} Refill</button>`:''}</div></div>
      <section id="receipt-list" hidden>${who.activity.length?who.activity.map(row=>`<div><span>${actionName(row.game)}</span><span>${new Date(row.at).toLocaleTimeString([],{hour:'2-digit',minute:'2-digit'})}</span><strong class="${row.amount>0?'gain':''}">${row.amount>0?'+':''}${money(row.amount)}</strong></div>`).join(''):'Play a round to see your chip history here.'}</section>`}
      <form id="editplayer"><label for="handle">Display name</label><input id="handle" type="text" maxlength="16" required autocomplete="off">
      <span>Character</span>
      <div class="looks">${pics.map((data,i)=>`<button type="button" class="${i===look?'chosen':''}" aria-label="Character ${i+1}" data-portrait="${i}"><img src="${data}" alt=""></button>`).join('')}</div>
      <button class="solid" type="submit">${icon(Check)} Save player</button></form>
      <button id="auth" class="member-btn">${who.wallet?icon(LogOut)+' Sign out · '+who.wallet.slice(0,6)+'…'+who.wallet.slice(-4):icon(Wallet)+' Sign in with Privy'}</button>
      <p class="member-note">${who.wallet?'Signed in to a wallet profile.':'Sign in by email or wallet for a separate profile.'} ${classic?'Practice chips are separate from the Zama vault.':'All seven games share one encrypted Sepolia balance. Previous practice chips stay archived.'} Chips have no cash value.</p>`}
      </section>`
    b.querySelectorAll('[data-tab]').forEach(btn=>btn.onclick=()=>profile(btn.dataset.tab))
    if(club){
       progressPanel(b.querySelector('#club-panel'),who,net,toast,id=>{close();play(id)})
       return
    }
    if(users){
       b.querySelectorAll('[data-person]').forEach((s,i)=>s.textContent=roster[i].name+(roster[i].id===who.id?' · You':''))
       bind('#copy-bay',share);return
    }
    $('#handle').value=who.name
    if(!classic)bind('#open-vault',()=>play('cup'))
    else bind('#history',()=>$('#receipt-list').hidden=!$('#receipt-list').hidden)
    if($('#refill'))bind('#refill',async()=>{if(await net.request('refill'))profile()})
    b.querySelectorAll('[data-portrait]').forEach(btn=>btn.onclick=()=>{
      $('.looks .chosen').classList.remove('chosen');btn.classList.add('chosen');look=Number(btn.dataset.portrait)
    })
    $('#editplayer').onsubmit=async e=>{
      e.preventDefault()
      const name=$('#handle').value.trim()
      if(!name){toast('Choose a display name.');return}
      if(await net.request('profile',{name,avatar:look})){close();toast('Saved as '+net.me.name)}
    }
    bind('#auth',async()=>{
       if(who.wallet){
          await signOut()
          if(panel==='profile')profile()
       }else connectProfile()
    })
 }
 bind('#profile',()=>profile())
 bind('#online',()=>profile('online'))
 const pos=new T.Vector3()
 function proximity(){
   const [x,z]=local(p.x,p.z,'casino')
   const [dx,dz]=local(p.x,p.z,'derby')
   let nearest=null,best=100
   const inHall=z<=.95&&z>=-24&&Math.abs(x)<=16
   const onTrack=dz<=6&&dz>-34&&Math.abs(dx)<19
   const labeled=[]
   for(let i=0;i<points.length;i++){
      const a=points[i],label=iconTags[i],race=a.id==='derby',slot=a.id==='slots'
      const d=p.distanceTo(a.focal)
      const enabled=(race&&onTrack)||(!race&&inHall)
      const nearSlot=slot&&Math.abs(Math.abs(x)-11.6)<1.5&&Math.abs(z-places.slots[5])<4
      if(enabled&&d<best&&(d<4.05||race||nearSlot)){
         nearest=a;best=d
      }
      let show=false
      if(!race&&inHall&&d>2.6&&d<18){
         pos.copy(a.tag).project(camera)
         const u=(pos.x+.999)*innerWidth*.5,v=(1-pos.y)*innerHeight*.5
         if(pos.z>0&&pos.z<1&&u>62&&u<innerWidth-62&&v>95&&v<innerHeight-145&&!labeled.some(([l,t])=>Math.abs(u-l)<125&&Math.abs(v-t)<34)){
           label.style.left=u+'px';label.style.top=v+'px';show=true;labeled.push([u,v])
         }
      }
      label.hidden=!show
   }
   if(near!==nearest){
     near=nearest;game.near=!!near;nearby.hidden=!near
     if(near)nearby.innerHTML=`<kbd>E</kbd>${icon(places[near.id][2])} ${near.id==='derby'?'Watch':'Play'} ${places[near.id][0]} ${icon(ChevronRight)}`
   }
 }
 return (time,dt)=>{
   if(!panel)proximity()
   if(net.online&&time-lastSend>.087){
      net.move(p,hero.root.rotation.y);lastSend=time
   }
   if(game.playing&&active!=='derby'&&focused){
      const age=(performance.now()-focusAt)*.001
      const alpha=1-Math.exp(-dt*9)
      if(age>.67||game.software){game.pauseWorld=true;camera.position.copy(focusPoint);camera.quaternion.copy(resetAngle)}
      else {camera.position.lerp(focusPoint,alpha);camera.quaternion.slerp(resetAngle,alpha)}
      camera.updateMatrixWorld()
   }
 }
}
