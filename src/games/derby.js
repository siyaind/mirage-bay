import * as T from 'three'
import { createElement, Clapperboard, Crosshair, Eye, Orbit, Flag, Trophy, Ticket, CircleHelp, Check } from 'lucide'
import { runState } from '../derby.js'
import { sites } from '../plaza.js'

const field = [
  ['Ruby Rush',  'Quick break', '#ef3c5b', '#ffdd6f'],
  ['Blue Comet', 'Front runner', '#316cdc', '#98fffc'],
  ['Gold Dust',  'Steady pace', '#ea851f', '#fff0cb'],
  ['Jade Moon',  'Late kick', '#098579', '#fff2ad']
]
const stakeOptions = [10,25,50,100,250,500]
const cameras = [['TV',Clapperboard],['Chase',Crosshair],['Rail',Eye],['Sky',Orbit]]
const icon = glyph => createElement(glyph).outerHTML
const names = i => field[i][0]
const odds = n => (n/10).toFixed(1)+'×'
const money = n => n.toLocaleString('en-US')
const finishTime = (track,i) => (21.3-track.keys.at(-1)[i]*.01025).toFixed(2)
const number = i => `<span class="rd-number" style="--silk:${field[i][2]}">${i+1}</span>`
const time = n => String(Math.max(0,Math.ceil(n/1000))).padStart(2,'0')+'s'
function jersey(i){
  const [, , coat, trim] = field[i]
  return `<svg class="rd-jersey" viewBox="0 0 48 45" aria-hidden="true">
   <path fill="${coat}" stroke="#ffffff70" stroke-width="1.4" d="M17 4 8 8 1 25l7 3 5-9-1 22h24l-1-22 5 9 7-3L40 8 31 4Z"/>
   <path fill="${trim}" d="M17 4a7.2 7.2 0 0 0 14 0M2 22l3-7 7 3-3 7Zm44 0-3-7-7 3 3 7Z"/>
   <text x="24" y="31" font-size="19" font-family="Outfit,sans-serif" text-anchor="middle" font-weight="900" fill="white">${i+1}</text></svg>`
}

// Project a moving shot in track coordinates. The runners and broadcast
// camera use the same server-clock motion curve, including for late joiners.
export function broadcast(api,root) {
  const {camera,ticks}=api.world
  const original=camera.clone(), oldAspect=camera.aspect
  const [cx,cz,a]=sites.derby, c=Math.cos(a),s=Math.sin(a)
  const point=(x,y,z)=>new T.Vector3(cx+x*c+z*s, y, cz-x*s+z*c)
  const marker=root.querySelector('.rd-marker')
  let width=0,height=0,layoutDirty=true,frameFov=0,current
  const observer=new ResizeObserver(()=>{layoutDirty=true})
  for(const sel of ['.rd-panel','.rd-score'])observer.observe(root.querySelector(sel))
  let lift=0,roomHeight=0,baseX=0,baseY=0,clearance=114
  function shoot() {
    if(!current)return
    const {track,mode,pick,show}=current
    const now=api.now(),sec=(now-track.start)/1000
    const states=field.map((_,i)=>runState(track,now,i))
    const focus=states[pick],avg=key=>states.reduce((v,p)=>v+p[key],0)/4
    const x=avg('x'),z=avg('z')
    const tx=avgTangent(states,'cos'),tz=avgTangent(states,'sin')
    const aspect=camera.aspect
    if(layoutDirty||innerWidth!==width||innerHeight!==height) {
      width=innerWidth;height=innerHeight;layoutDirty=false
      const rect=root.querySelector('.rd-world').getBoundingClientRect()
      baseX=rect.left;baseY=rect.top
      const top=root.querySelector('.rd-score').getBoundingClientRect().bottom
      const bottom=root.querySelector('.rd-panel').getBoundingClientRect().top
      clearance=top+35;lift=(height-(top+bottom))*.5
      roomHeight=Math.max(.12,(bottom-top)/height)
    }
    // Offset the projection so the subject stays between the glass panels.
    let pos, aim=point(x,1.18,z),fov=Math.min(97,Math.max(53,39/aspect,34/roomHeight))
    camera.up.set(0,1,0)
    if(mode===3) {
      const tall=aspect<.82
      fov=55
      const half=Math.max((tall?15:26)/aspect,(tall?26:15)/roomHeight)
      const altitude=half/Math.tan(fov*Math.PI/360)
      aim=point(0,0,-21)
      pos=point(0,altitude,-21)
      camera.up.set(tall?c:-s,0,tall?-s:-c)
    } else if(mode===2) {
      pos=point(0,3.33,-6.47)
      fov=Math.max(48,Math.min(fov,60+20/aspect))
    } else if(mode===1) {
      const vx=Math.cos(focus.angle),vz=Math.sin(focus.angle)
      pos=point(focus.x-4.76*vx,sec>-.6&&sec<1.6 ? 2.5 : 3.38,Math.min(-8.58,focus.z-4.76*vz))
      aim=point(focus.x+.63*vx,1.33,focus.z+.63*vz)
      fov=Math.max(58,fov)
    } else if(sec>=-4.5&&sec<.42) {
      pos=point(9.94,3.83,-8.33)
      aim=point(4.86,1.63,-12.06)
    } else if(sec>=20.4&&sec<21.98) {
      // Track the pack through the photo finish from the spectator rail.
      pos=point(x-.82,3.52,-6.73)
      aim=point(x+.33,1.18,z)
      fov=Math.max(64,fov)
    } else if((sec>4.1&&sec<8.4)||(sec>12.3&&sec<16.75)) {
      pos=point(x-5*tx+tz*2.2,9.15,z-5*tz-tx*2.2)
      aim=point(x+.65*tx,.85,z+.65*tz)
      fov=Math.max(57,fov)
    } else {
      const push=.98*Math.sin(sec*.32)+.44
      pos=point(x+tz*6.26+tx*push,3.78+.88*Math.cos(sec*.27),z-tx*6.26+tz*push)
      if(sec>0&&sec<22){
        const spread=Math.max(...states.map(st=>Math.hypot(st.x-x,st.z-z)))
        fov=Math.max(fov,Math.min(99,Math.max(1,1/aspect)*(41+spread*6)))
        if(aspect<.9)aim.lerp(point(focus.x,1.18,focus.z),.7)
      }
    }
    camera.position.copy(pos)
    camera.lookAt(aim)
    if(frameFov!==fov || camera.view?.offsetY!==lift || camera.view?.width!==width || camera.view?.height!==height || camera.fov!==fov){
      camera.fov=frameFov=fov
      camera.setViewOffset(width,height,0,lift,width,height)
    }
    camera.updateMatrixWorld()
    // A single locator in the selected silk color identifies your runner
    // even on the back straight without obscuring other horses.
    const proj=point(focus.x,2.68,focus.z).project(camera)
    const mx=(proj.x+1)*width/2, my=(1-proj.y)*height/2
    marker.hidden=!show||proj.z>1||Math.abs(proj.x)>.96||my<clearance||my>height
    if(!marker.hidden)marker.style.transform=`translate3d(${Math.round(mx-baseX)}px,${Math.round(my-baseY)}px,0) translate(-50%,-100%)`
  }
  ticks.push(shoot)
  return {
    frame(track,mode,pick,show){current={track,mode,pick,show}},
    dirty(){layoutDirty=true},
    destroy(){
      observer.disconnect()
      const idx=ticks.indexOf(shoot)
      if(idx!==-1)ticks.splice(idx,1)
      camera.position.copy(original.position);camera.quaternion.copy(original.quaternion);camera.up.copy(original.up)
      camera.view=original.view
      camera.fov=oldAspect===camera.aspect ? original.fov : T.MathUtils.clamp(89-17*camera.aspect,56,82)
      camera.updateProjectionMatrix();camera.updateMatrixWorld()
    }
  }
}
function avgTangent(states,fn) { return states.reduce((v,p)=>v+Math[fn](p.angle),0)/4 }

export default function mount(root,api) {
  root.innerHTML=`<div class="rd-world">
    <div class="rd-score rd-glass">
      <div class="rd-cup">${icon(Flag)}<span></span></div>
      <div class="rd-watch"><strong></strong><span></span></div>
      <div class="rd-fill"><span></span></div>
    </div>
    <div class="rd-cameras rd-glass">
      ${cameras.map(([name,symbol],i)=>`<button data-camera="${i}" aria-label="${name} camera" title="${name} camera">${icon(symbol)}<span>${name}</span></button>`).join('')}
    </div>
    <div class="rd-marker" hidden></div>
    <div class="rd-count" hidden></div>
    <div class="rd-panel rd-glass"></div>
  </div>`
  const $=sel=>root.querySelector(sel)
  const panel=$('.rd-panel'),count=$('.rd-count'),marker=$('.rd-marker')
  const cam=broadcast(api,root)
  let view,chosen=0,stake=50,mode=0,busy=false,folded=false,guide=false
  let priorPhase='',priorKey='',priorClock='',lastDigits='',lastPlace='',lastBeat=-1,destroyed=false
  function pick() { return view?.ticket?.horse??chosen }
  function setCamera(k) {
    mode=k
    root.querySelectorAll('[data-camera]').forEach(b=>b.setAttribute('aria-pressed',String(Number(b.dataset.camera)===k)))
    if(view)paint()
  }
  function form(i){
    const places=view.form[i]
    return places.length ? 'Form '+places.join(' · ') : 'Season debut'
  }
  function slips(){
    const ticket=view.ticket
    if(ticket)return `<div class="rd-ticket">${icon(Check)}<div><strong>${names(ticket.horse)} · ${ticket.stake} chips</strong><span>Ticket confirmed · Returns ${money(Math.floor(ticket.stake*ticket.odds/10))} if first</span></div>
      <button class="rd-flat" data-action="cancel" ${busy?'disabled':''}>${busy?'Canceling…':'Cancel ticket'}</button></div>`
    if(folded)return `<button class="rd-reveal" data-action="expand">${icon(Ticket)} Pick a winner</button>`
    const gross=money(Math.floor(stake*view.odds[chosen]/10))
    const balance=api.me().chips, short=stake>balance
    return `<div class="rd-sheet">
      <div class="rd-heading"><strong>Pick a winner</strong>
      <button class="rd-guide" data-action="guide" aria-label="How to play" aria-expanded="${guide}">${icon(CircleHelp)}</button>
      <button class="rd-flat" data-action="watch">${icon(Eye)} Just watch</button></div>
      ${guide?`<div class="rd-instructions">Pick one horse to finish first over two laps. Form lists recent finishing positions, newest on the right. Multipliers include your stake. A ticket stays active if you leave. You can cancel before the gates close.</div>`:''}
      <div class="rd-list">
      ${field.map(([name,skill],i)=>`<button class="rd-choice" data-horse="${i}" aria-pressed="${i===chosen}">
        ${jersey(i)}<span class="rd-horse"><strong>${name}</strong><small>${skill}</small><small>${form(i)}</small></span>
        <span class="rd-odds">${odds(view.odds[i])}</span></button>`).join('')}
      </div>
      <div class="rd-slip"><div class="rd-chips">
        ${stakeOptions.map(n=>`<button data-stake="${n}" aria-pressed="${stake===n}" ${n>balance?'disabled':''}>${n}</button>`).join('')}</div>
        <div class="rd-gross"><span>Win return</span><strong>${gross} chips</strong></div>
        <button class="rd-bet" data-action="bet" ${busy||short?'disabled':''}>${icon(Ticket)} ${busy?'Printing…':short?'Low balance':'Bet '+stake}</button>
      </div>
      ${view.receipt?`<div class="rd-last">Last race · ${names(view.receipt.winner)} won · ${view.receipt.paid?'Your payout '+money(view.receipt.paid)+' chips':'Your pick was '+names(view.receipt.horse)}</div>`:''}
    </div>`
  }
  function live(phase,order){
    const t=view.ticket
    const paid=phase==='result'&&view.result
    const info = paid ? t ? (t.paid>0 ? `Paid ${money(t.paid)} · +${money(t.paid-t.stake)} net` : `${names(t.horse)} · −${t.stake} chips`) : 'Spectator'
      : t ? `${names(t.horse)} · ${money(t.stake)} chips` : 'Spectator'
    const title=paid?`${icon(Trophy)} ${names(view.result[0])} wins`:phase==='gates'?'At the gate':phase==='result'?'Photo finish':'Running order'
    return `<div class="rd-ranking">
      <div class="rd-heading"><strong>${title}</strong><span class="rd-info">${info}</span></div>
      <div class="rd-lineup">${order.map((i,rank)=>`<button class="rd-place" data-follow="${i}" aria-pressed="${mode===1&&chosen===i}" title="Follow ${names(i)}">
        <span class="rd-rank">${phase==='gates'?'':rank+1}</span>${number(i)}<span>${names(i)}</span>
        ${paid ? `<small>${finishTime(view.track,i)} s</small>` : t?.horse===i?`<small>Yours</small>`:''}</button>`).join('')}</div>
    </div>`
  }
  function paint(){
    if(destroyed||!view)return
    const now=api.now(), track=view.track
    const phase=now<track.close?'open':now<track.start?'gates':now<track.end?'race':'result'
    const leadState=phase==='race'?field.map((_,i)=>runState(track,now,i).fraction):[0,0,0,0]
    const order=view.result || [0,1,2,3].sort((a,b)=>leadState[b]-leadState[a])
    const raceTime=Math.max(0,(now-track.start)/1000)
    const lap=leadState[order[0]]<1?'Lap 1 of 2':leadState[order[0]]<1.81?'Lap 2 of 2':'Home straight'
    const label=phase==='open'?'Bets close':phase==='gates'?'Gates open':phase==='race'?lap:'Next race'
    const digits=phase==='race'?raceTime.toFixed(1)+'s':time((phase==='open'?track.close:phase==='gates'?track.start:track.next)-now)
    if(priorClock!==label+digits+track.race) {
      priorClock=label+digits+track.race
      $('.rd-cup span').textContent='Mirage Cup  '+String(track.race).padStart(2,'0')
      $('.rd-watch strong').textContent=label
      $('.rd-watch span').textContent=digits
      $('.rd-score').classList.toggle('rd-warning',phase==='open'&&track.close-now<6000)
    }
    const fill=phase==='open'?(track.close-now)/32000:phase==='gates'?(track.start-now)/3000:phase==='race'?leadState[order[0]]/2:(track.next-now)/8000
    $('.rd-fill span').style.transform=`scaleX(${Math.max(0,Math.min(1,fill))})`
    let num=phase==='gates'?Math.ceil((track.start-now)/1000):phase==='race'&&raceTime<.8?'GO':''
    if(lastDigits!==num){
      lastDigits=num;count.hidden=!num
      if(num) {count.innerHTML=`<span>${num}</span>`;api.sound(num==='GO'?'bell':'jump')}
    }
    if(phase==='race'){
      const beat=Math.floor(raceTime*7)
      if(beat!==lastBeat&&beat%3!==2&&raceTime>.5)api.sound('step')
      lastBeat=beat
    }
    if(phase!==priorPhase) {
      if(phase==='result'&&view.ticket?.paid)api.sound('bell')
      priorPhase=phase
    }
    const focus=mode===1?chosen:phase==='result'&&view.result?view.result[0]:pick()
    const selected=phase!=='result'&&(mode===1||!!view.ticket)
    if(lastPlace!==focus){
      marker.innerHTML=`<span class="rd-horse-label" style="--silk:${field[focus][2]}">#${focus+1} ${names(focus)}</span>`
      lastPlace=focus
    }
    cam.frame(track,mode,focus,selected)
    const key=[phase,track.race,order.join(),chosen,stake,busy,folded,guide,view.ticket?.stake,view.ticket?.horse,view.ticket?.paid,view.result?.[0],api.me().chips,mode].join('|')
    if(key!==priorKey){
      priorKey=key
      panel.classList.toggle('rd-compact',phase==='open'&&(folded||!!view.ticket))
      panel.innerHTML=phase==='open'?slips():live(phase,order)
      cam.dirty()
    }
  }
  async function clicked(e){
    if(!view)return
    const b=e.target.closest('button')
    if(!b||b.disabled)return
    const {action,horse,camera,stake:amount,follow}=b.dataset
    if(camera!==undefined){setCamera(+camera);return}
    if(follow!==undefined){chosen=+follow;setCamera(1);return}
    if(busy)return
    if(horse!==undefined)chosen=+horse
    if(amount!==undefined)stake=+amount
    if(action==='guide')guide=!guide
    if(action==='watch')folded=true
    if(action==='expand')folded=false
    if(action==='bet'||action==='cancel'){
      const race=view.track.race
      busy=true;paint()
      try{
        const success=await api.send(action==='bet'?{type:'bet',race,horse:chosen,stake}:{type:'cancel',race})
        if(success&&!destroyed){folded=false;guide=false;api.sound(action==='bet'?'bell':'step')}
      }finally{busy=false}
    }else api.sound('step')
    paint()
  }
  root.addEventListener('click',clicked)
  setCamera(0)
  const timer=setInterval(paint,75)
  return {
    update(next){
      if(destroyed||!next?.track)return
      if(view?.track.race!==next.track.race) {
        chosen=next.ticket?.horse??chosen
        if(api.me().chips<stake)stake=stakeOptions.filter(n=>n<=api.me().chips).at(-1)??10
      }
      if(next.result&&next.ticket?.paid&&!view?.result&&priorPhase==='result')api.sound('bell')
      view=next
      paint()
    },
    destroy(){destroyed=true;clearInterval(timer);root.removeEventListener('click',clicked);cam.destroy()}
  }
}

