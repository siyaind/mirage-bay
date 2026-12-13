import {createElement, UsersRound, Undo2, RotateCcw, Trash2, CircleHelp, ArrowLeft} from 'lucide'
import {wheel, color, chips, limit, spots, openMs, spinMs, roundMs} from '../../engine/roulette.js'

const icon = n=>createElement(n).outerHTML
const money = n=>n.toLocaleString('en-US')
const step = 360/wheel.length
const colors = {red:'#d13a54',black:'#201d30',green:'#119277'}
const list = (count,fn) => Array.from({length:count},(_,i)=>fn(i)).join('')
const outside=['low','even','red','black','odd','high']
const denoms=['#368cd7','#087d6c','#c33e56','#7251bf','#b16829','#2d354b']
const mod360=a=>(a%360+360)%360
const decel=t=>1-(1-t)**2
const pair=(name,gradient)=>`<linearGradient id="rl-${name}" x2="0.72" y2="1">${gradient.map((s,i)=>`<stop offset="${i/(gradient.length-1)}" stop-color="${s}"/>`).join('')}</linearGradient>`

// Artwork is rendered once. Only the disk and the ivory ball's orbit move.
function wheelArt(){
  const circle=(r,fill,stroke='none',sw=1)=>`<circle r="${r}" fill="${fill}" stroke="${stroke}" stroke-width="${sw}"/>`
  const spokes=(count,markup)=>list(count,i=>`<g transform="rotate(${360*i/count})">${markup}</g>`)
  const gold='url(#rl-gold)'
  const bright='url(#rl-brass)'
  const h=Math.PI/37
  const sector=(r,d)=>`M${-r*Math.sin(h)} ${-r*Math.cos(h)} A${r} ${r} 0 0 1 ${r*Math.sin(h)} ${-r*Math.cos(h)} L${d*Math.sin(h)} ${-d*Math.cos(h)} A${d} ${d} 0 0 0 ${-d*Math.sin(h)} ${-d*Math.cos(h)}Z`
  const rim=sector(167,130),well=sector(129,105)
  return `<div class="rl-wheel" aria-hidden="true">
    <svg viewBox="-202 -202 404 404">
      <defs>
        ${pair('gold',['#fff4b8','#e0a750','#7f421e','#e5b45f','#ffeac1','#985125'])}
        ${pair('brass',['#fff4bc','#d59648','#ffeeb0','#df9948'])}
        ${pair('wood',['#371724','#884132','#59252c','#371522'])}
        <radialGradient id="rl-bowl"><stop stop-color="#533347"/><stop offset=".78" stop-color="#321923"/><stop offset="1" stop-color="#784233"/></radialGradient>
        <radialGradient id="rl-knob" cx=".35" cy=".23" r=".74"><stop stop-color="#fffbd7"/><stop offset=".4" stop-color="#ffce6e"/><stop offset=".84" stop-color="#995020"/><stop offset="1" stop-color="#f8cc7f"/></radialGradient>
      </defs>
      ${circle(200,gold,'#edc791',1.4)}
      ${circle(194,'url(#rl-wood)','#472219',2)}
      ${circle(184,'#2c1922',bright,3)}
      ${circle(177,'#44222c','#bd7e45')}
      ${spokes(24,'<path d="M0-192L2.4-189 0-186 -2.4-189Z" fill="#ffda8e"/>')}
      ${spokes(8,'<path d="M0-179L4-174.5 0-171 -4-174.5Z" fill="#eaca96"/>')}
      <g class="rl-disc">
        ${circle(169,'#16131a',bright,3)}
        ${wheel.map((n,i)=>`<g transform="rotate(${i*step})">
          <path d="${rim}" fill="${colors[color(n)]}" stroke="#eba958" stroke-width=".85"/>
          <path d="${well}" fill="${colors[color(n)]}" fill-opacity=".69" stroke="#ffe7ae" stroke-width="1.9"/>
          <text x="0" y="-142" font-family="Outfit, sans-serif" font-weight="650" font-size="16.9" fill="#fffefa" text-anchor="middle">${n}</text>
        </g>`).join('')}
        ${circle(104,'url(#rl-bowl)',gold,5)}
        ${circle(95,'none','#deaa65',1.5)}
        ${spokes(24,'<path d="M0-91L5-71 0-64 -5-71Z" fill="#ebb36a" opacity=".26"/>')}
        ${circle(60,'#331d29',gold,3)}
        ${circle(52,'none','#9e6439',1.5)}
        ${spokes(4,'<g transform="rotate(45)"><path d="M-4-10L-6-52H6L4-10Z" fill="url(#rl-brass)"/><circle cy="-53" r="9.5" fill="url(#rl-knob)"/></g>')}
        ${circle(30,gold,'#271113',2)}
        ${circle(23,'url(#rl-knob)','#5c321f',1.5)}
      </g>
      <path d="M-12-201L12-201 0-174Z" fill="${bright}" stroke="#613314" stroke-width="1.75"/>
      <g class="rl-orbit"><circle cy="-117" cx="1" r="10" fill="#190c1e" opacity=".5"/>
       <circle cy="-119" r="9" fill="#fff5db" stroke="#a69987"/><circle cx="-3" cy="-122" r="4" fill="white"/></g>
    </svg>
  </div>`
}
function cell(id,caption,classes='',style=''){
  const {label,gross}=spots.get(id)
  const name = /^\d+$/.test(id)?'Number '+id:label
  return `<button class="rl-cell ${classes}" style="${style}" data-spot="${id}" title="${name} · ${gross-1} to 1" aria-label="${name}, pays ${gross-1} to 1"><span>${caption}</span><i hidden></i></button>`
}
function board(){
  return `<div class="rl-board">
    ${cell('0','0','rl-zero rl-green')}
    ${list(36,i=>{
      const row=3-i%3, col=Math.floor(i/3)
      return cell(String(i+1),i+1,'rl-number rl-'+color(i+1),
        `--desk:${row}/${col+2};--mob:${row+1+(col>=6?3:0)}/${(col%6)*2+1}/auto/span 2`)
    })}
    ${list(3,i=>cell('c'+(i+1),`Col ${i+1}`,'rl-column',`--desk:${3-i}/14;--mob:1/${4+i*3}/auto/span 3`))}
    ${list(3,i=>cell('d'+(i+1),spots.get('d'+(i+1)).label,'rl-dozen',`--desk:4/${i*4+2}/auto/span 4;--mob:8/${i*4+1}/auto/span 4`))}
    ${outside.map((id,i)=>{
        const name=spots.get(id).label
        return cell(id,name[0].toUpperCase()+name.slice(1),'rl-out rl-'+id,`--desk:5/${i*2+2}/auto/span 2;--mob:9/${i*2+1}/auto/span 2`)
      }).join('')}
  </div>`
}

function layout(){
  return `<div class="rl">
    <div class="rl-scene">
      <div class="rl-wheel-side">
        ${wheelArt()}
        <div class="rl-info">
          <div class="rl-status" aria-live="polite"></div>
          <div class="rl-hint"></div>
          <div class="rl-timer"><div></div></div>
          <div class="rl-history" aria-label="Latest winning numbers"></div>
        </div>
      </div>
      <div class="rl-right">
        <div class="rl-rail">
          <span class="rl-people">${icon(UsersRound)} <span></span></span>
          <div class="rl-mode">
            <button data-mode="direct" aria-pressed="true">Classic</button>
            <button data-mode="groups" aria-pressed="false">Groups</button>
          </div>
          <button class="rl-help" data-mode="rules" aria-label="How to play roulette" aria-expanded="false">${icon(CircleHelp)}</button>
        </div>
        <div class="rl-felt">
          ${board()}
          <div class="rl-group" hidden></div>
          <div class="rl-rules" hidden>
            <button data-mode="direct">${icon(ArrowLeft)} Back to table</button>
            <strong>European roulette</strong>
            <p>Select a chip, then tap the layout to stake it. Tap again to add another chip. Bets lock automatically when the timer runs out, even if you leave.</p>
            <p>A single number pays 35 to 1. Columns and dozens pay 2 to 1. Colors, even or odd and high or low pay 1 to 1. Green zero loses on all outside bets.</p>
            <p>For a split, street, corner or six line, select Groups and tap one of its numbers. Each combination lists its full return including your stake.</p>
            <small>Up to 60 bets and 5,000 chips per spin.</small>
          </div>
        </div>
        <div class="rl-ticket">
          <div>On table <strong>0</strong></div>
          <button data-act="undo">${icon(Undo2)} Undo</button>
          <button data-act="clear">${icon(Trash2)} Clear</button>
          <button data-act="repeat">${icon(RotateCcw)} Repeat</button>
        </div>
        <div class="rl-chips" aria-label="Choose chip value">
          ${chips.map((n,i)=>`<button style="--denom:${denoms[i]}" data-chip="${n}" aria-label="${n} chips" aria-pressed="false"><span>${n}</span></button>`).join('')}
        </div>
        <div class="rl-combos" hidden></div>
      </div>
    </div>
  </div>`
}

export default function mount(root,api){
  root.innerHTML=layout()
  const $=s=>root.querySelector('.rl'+s)
  const all=s=>[...root.querySelectorAll('.rl '+s)]
  const disc=$('-disc'), orbit=$('-orbit'), timer=$('-timer div')
  const status=$('-status'), hint=$('-hint'), history=$('-history')
  const rules=$('-rules'), group=$('-group'), boardNode=$('-board')
  const actions=all('[data-act]'), cells=all('.rl-board [data-spot]'), chipsUI=all('[data-chip]')
  let state,stake=0,chip=25,mode='direct',waiting=false,live=true
  let locked=true,shown=null,frame=0,lastT=0,ringKey='',lastSound='',statusKey='',lastTick='',moving=false
  const elapsed=()=>Math.max(0,api.now()-state.round)
  const betting=()=>state?.phase==='open' && elapsed()<openMs

  function setMode(next) {
    mode=next
    rules.hidden=mode!=='rules'
    group.hidden=true
    boardNode.hidden=!rules.hidden
    $('-help').setAttribute('aria-expanded',String(!rules.hidden))
    root.querySelectorAll('.rl-mode button').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.mode===mode)))
    controls()
  }
  function combinations(n){
    const bets=[...spots].filter(([key,b])=>key.includes('-')&&b.numbers.includes(n))
    group.innerHTML=`<button data-mode="groups">${icon(ArrowLeft)} Choose another number</button>
      <strong>Groups with ${n}</strong>
      <div>${bets.map(([key,b])=>`<button data-spot="${key}"><span>${b.label}<small>${b.numbers.join(' · ')}</small></span><em>${b.gross}×</em></button>`).join('')}</div>`
    boardNode.hidden=true
    group.hidden=false
  }
  function controls(){
    if(!state)return
    const wallet=api.me().chips
    const off=waiting||locked
    for(const b of actions){
      const repeat=b.dataset.act==='repeat'
      b.disabled=off||(repeat?!!stake||!state.previous||wallet<state.previous:!stake)
      if(repeat)b.title=state.previous?'Repeat '+money(state.previous)+' chips':'Repeat last round'
    }
    for(const b of chipsUI){
      b.setAttribute('aria-pressed',String(Number(b.dataset.chip)===chip))
      b.disabled=Number(b.dataset.chip)>wallet
    }
    for(const b of cells){
      const outside=mode==='groups'&&!/^\d+$/.test(b.dataset.spot)
      b.disabled=off||outside||chip>wallet||stake+chip>limit
      b.classList.toggle('rl-muted',outside)
    }
    for(const b of group.querySelectorAll('[data-spot]')) b.disabled=off||chip>wallet||stake+chip>limit
    $('-board').classList.toggle('rl-locked',locked)
  }

  async function click(e) {
    const b=e.target.closest('button')
    if(!b||b.disabled||!state||!live)return
    const {mode:m,chip:c,spot,act}=b.dataset
    if(m){setMode(m==='rules'&&mode==='rules'?'direct':m);return}
    if(c){
      chip=Number(c);api.sound('step');controls();return
    }
    if(waiting||!betting()||(!act&&!spot))return
    if(spot&&mode==='groups'&&!spot.includes('-')){
      if(/^\d+$/.test(spot))combinations(Number(spot))
      return
    }
    const round=state.round
    const action=spot?{type:'bet',spot,amount:chip,round}:{type:act,round}
    waiting=true
    controls()
    try{
      const sent=await api.send(action)
      if(sent&&live){
        api.sound('step')
        if(spot?.includes('-'))setMode('direct')
      }
    }finally{ waiting=false;if(live)controls() }
  }
  root.addEventListener('click',click)

  function renderTicket(){
    const totals=new Map(),groups=new Map()
    stake=0
    for(const {spot,amount} of state.bets){
      stake+=amount
      const target=spot.includes('-')?groups:totals
      target.set(spot,(target.get(spot)||0)+amount)
    }
    const groupNums=new Set()
    for(const key of groups.keys())for(const n of spots.get(key).numbers)groupNums.add(String(n))
    for(const b of cells){
      const key=b.dataset.spot,value=totals.get(key)||0
      const badge=b.lastElementChild
      if(value && badge.textContent!==String(value)) {
        badge.textContent=String(value)
        badge.animate?.([{transform:'translateY(-8px) scale(1.4)'},{transform:'none'}],{duration:210})
      }
      badge.hidden=!value
      b.classList.toggle('rl-bet',!!value)
      b.classList.toggle('rl-together',groupNums.has(key))
    }
    $('-ticket strong').textContent=money(stake)
    const combo=$('-combos')
    combo.hidden=!groups.size
    combo.innerHTML=[...groups].map(([key,n])=>`<span>${spots.get(key).label} ${key} · <strong>${money(n)}</strong></span>`).join('')
  }

  function results(landed){
    const outcome=landed?state.history[0]:null
    const recent=state.phase==='result'&&!landed?state.history.slice(1):state.history
    const id=outcome+'|'+recent.join(',')
    if(id===ringKey)return
    ringKey=id
    shown=outcome
    history.innerHTML=recent.length?
      recent.slice(0,7).map(n=>`<span class="rl-${color(n)}">${n}</span>`).join(''):
      '<small>European · Single zero</small>'
    for(const b of cells){
      b.classList.toggle('rl-hit',String(outcome)===b.dataset.spot)
      b.classList.toggle('rl-won',landed&&b.classList.contains('rl-bet')&&spots.get(b.dataset.spot).numbers.includes(outcome))
    }
    if(landed&&lastSound!==state.round){
      lastSound=state.round
      api.sound(state.paid?'bell':'step')
    }
  }

  // Keep the animation on the server timeline, including joining mid-spin.
  // No pocket is known until betting and the initial spin have both ended.
  function animateWheel(age,landed) {
    const start=state.history[state.phase==='result'?1:0]
    const from=start==null?0:-wheel.indexOf(start)*step
    let angle=from,ball=0,r=119
    if(state.phase==='result'){
      const target=-wheel.indexOf(state.history[0])*step
      if(landed)angle=target
      else{
        const f=decel(Math.min(1,Math.max(0,(age-openMs-spinMs)/1120)))
        const end=from+100
        angle=end+(mod360(target-end-50)+50)*f
        ball=-180*(1+f)
        r=169-50*f+Math.abs(Math.sin(f*14))*(1-f)*13
      }
    }else if(age>=openMs){
      const f=Math.min(1,(age-openMs)/spinMs)
      const turn=f<.13?f*f/.13/2:f-.065
      angle+=((360*3+100)/.935)*turn
      ball=-2340*(1-(1-f)**1.35)
      r=119+57*Math.min(1,f*8)-7*f
      const k=Math.floor(f*17)
      if(k!==lastTick){lastTick=k;api.sound('step')}
    }
    const spin=`rotate(${angle})`, position=`rotate(${ball}) translate(0 ${119-r})`
    if(disc.getAttribute('transform')!==spin)disc.setAttribute('transform',spin)
    if(orbit.getAttribute('transform')!==position)orbit.setAttribute('transform',position)
  }

  function refresh(){
    const age=elapsed()
    const ended=state.phase==='result'
    const landed=ended&&age>=openMs+spinMs+1120
    const closed=!betting()
    if(closed!==locked){
      locked=closed
      if(locked&&mode==='groups')setMode('direct')
      controls()
    }
    const left=Math.max(0,(!closed?openMs:roundMs)-age)
    const sec=Math.ceil(left/1000)
    const t=closed?left/(roundMs-openMs):left/openMs
    timer.style.transform=`scaleX(${Math.min(1,t)})`
    timer.parentElement.classList.toggle('rl-late',!closed&&sec<5)
    results(landed)
    moving=closed&&!landed
    animateWheel(age,landed)
    let title,sub,win=false
    if(!closed){
      title='Place bets · '+sec+'s'
      sub=api.me().chips<10?'Not enough chips to add a bet.':
        stake+chip>limit?'Table limit is 5,000 chips.':
        mode==='groups'?(group.hidden?'Pick a number for group bets.':'Choose a group to place a bet.'):
        stake?'Bets lock when time runs out.':'Choose a chip. Tap the table.'
    }else if(!landed){
      title='No more bets'
      sub='Wheel spinning…'
    }else{
      const c=color(shown), net=state.paid-stake
      title=shown+' · '+c[0].toUpperCase()+c.slice(1)
      win=net>0
      sub=!stake?'Next spin in '+sec+'s':
          net===0?'Broke even':(net>0?'Net win ':'Lost ')+money(Math.abs(net))+' chips'
    }
    const key=title+'|'+sub
    if(statusKey!==key){
      statusKey=key
      status.textContent=title
      hint.textContent=sub
      hint.classList.toggle('rl-win',win)
      status.classList.toggle('rl-landed',landed)
    }
  }
  function tick(now){
    if(!live)return
    if(state&&(now-lastT>90||moving)){
      lastT=now;refresh()
    }
    frame=requestAnimationFrame(tick)
  }
  frame=requestAnimationFrame(tick)
  return {
    update(view){
      if(!live||!view)return
      state=view
      if(api.me().chips<chip)chip=10
      $('-people span').textContent=view.seated+' at table'
      renderTicket()
      refresh()
      controls()
    },
    destroy(){
      live=false
      cancelAnimationFrame(frame)
      root.removeEventListener('click',click)
    }
  }
}
