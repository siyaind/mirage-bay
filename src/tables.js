import {createElement,CircleDot,Club,Dices,Diamond,LockKeyhole,Coins,Sun} from 'lucide'
const icon=x=>createElement(x).outerHTML
const games=[
 ['roulette','Roulette',CircleDot,'Half wheel','1 – 18','19 – 36','Pick the low or high half of the wheel. Green zero loses both bets.'],
 ['blackjack','Blackjack',Club,'Dealer on 16','Safe','Bust','The dealer draws 1 to 10 points, each equally likely. Over 21 is a bust.'],
 ['craps','Craps',Dices,'Lucky seven','Under 7','Over 7','Two six-sided dice. Bet below or above seven. Exactly seven returns your stake.'],
 ['baccarat','Baccarat',Diamond,'Point duel','Player','Banker','Each side draws one value from 0 to 9. Higher wins. A tie returns your stake.']
]
function line(q) {
 if(q.game===0)return `Pocket ${q.first}`
 if(q.game===1)return `16 + ${q.first} = ${16+q.first}`
 if(q.game===2)return `${q.first} + ${q.second} = ${q.first+q.second}`
 return `Player ${q.first} · Banker ${q.second}`
}

// Printed European layout. Only a revealed receipt positions the wheel under the ball.
const wheel=[0,32,15,19,4,21,2,25,17,34,6,27,13,36,11,30,8,23,10,5,24,16,33,1,20,14,31,9,22,18,29,7,28,12,35,3,26]
const pockets=wheel.map((n,i)=>`<g transform="rotate(${i*360/wheel.length})">
 <path d="M-7.06 -83L7.06 -83 4.84 -57 -4.84 -57Z" fill="${!n?'#119267':i%2?'#de334b':'#211833'}" stroke="#ffd18c" stroke-width=".6"/>
 <text y="-69" text-anchor="middle" font-weight="720" font-size="8.3" fill="#fff7df">${n}</text>
</g>`).join('')
function roulette(q){
 const turn=q?-wheel.indexOf(q.first)*360/wheel.length:0
 return `<svg class="vt-wheel" viewBox="-100 -100 200 200" style="--turn:${turn}deg">
 <defs>
  <linearGradient id="vt-gold" x2=".4" y2="1"><stop stop-color="#ffde93"/><stop offset=".32" stop-color="#a84821"/><stop offset=".51" stop-color="#ffdc85"/><stop offset=".77" stop-color="#fff4bf"/><stop offset="1" stop-color="#cb8143"/></linearGradient>
  <radialGradient id="vt-wood"><stop stop-color="#ffe17d"/><stop offset=".5" stop-color="#b74427"/><stop offset=".83" stop-color="#5d1622"/><stop offset="1" stop-color="#260c24"/></radialGradient>
 </defs>
 <circle r="96" cy="2" fill="#581829"/>
 <circle r="93" fill="url(#vt-wood)" stroke="url(#vt-gold)" stroke-width="6"/>
 <circle r="87" fill="none" stroke="#f69c5f" stroke-dasharray="2 6"/>
 <g class="vt-rotor">${pockets}</g>
 <circle r="56" fill="url(#vt-wood)" stroke="url(#vt-gold)" stroke-width="3.5"/>
 <circle r="49" fill="none" stroke="#ffda935c" stroke-width="1"/>
 <circle r="37" fill="none" stroke="#ffda935c" stroke-width="14" stroke-dasharray="1 4.8"/>
 <path d="M-23 -23L23 23M23 -23L-23 23" stroke="url(#vt-gold)" stroke-linecap="round" stroke-width="7"/>
 <circle r="17" fill="#802b27" stroke="url(#vt-gold)" stroke-width="4"/>
 <circle r="12" fill="url(#vt-gold)"/><circle r="4" cx="2" cy="-6" fill="#fff9d6"/>
 ${q?'<path d="M-7 -98H7L0 -85Z" fill="#ffeaa6"/><circle class="vt-ball" cy="-63" r="5" fill="#fffdf4" stroke="#936639" stroke-width="1"/>':''}
 </svg>`
}

const pips=[[],[4],[0,8],[0,4,8],[0,2,6,8],[0,2,4,6,8],[0,2,3,5,6,8]]
function die(value){
 return `<div class="vt-die">${value==null?icon(Sun):pips[value].map(i=>`<i style="grid-area:${1+Math.floor(i/3)}/${1+i%3}"></i>`).join('')}</div>`
}
function card(label,value){
 return `<div class="vt-card${value==null?' vt-back':''}">
   <b>${label}</b>${value==null?icon(Sun):`<em>${value}</em>`}<i>◆</i>
 </div>`
}
function art(index,q){
 if(index===0)return roulette(q)
 if(index===1)return card('Dealer',16)+card('Draw',q?.first)
 if(index===2)return die(q?.first)+die(q?.second)
 return card('Player',q?.first)+card('Banker',q?.second)
}

export function renderTables(host,ctx){
 const {initial,state,plain,busy,local,stake}=ctx
 const last=state?.quick,shown=plain?.quick
 // An explicit route or the player's selection always takes priority over a past receipt.
 const route=games.findIndex(([id])=>initial===id)
 const index=Number(host.dataset.table??(route>=0?route:last?.game??0))
 host.dataset.table=index
 const [id,name,,title,a,b,rules]=games[index]
 ctx.onTable?.(id)
 const draw=last?.game===index&&shown?.game===index?shown:null
 const pending=!!last&&!shown
 const blocked=!!busy||!state||ctx.canPlay===false||stake>plain?.balance||pending
 const playing=!!busy&&String(busy).startsWith('quick'+index)
 const heading=playing?'Drawing…':draw?line(draw):pending?(local?'Result ready':'Result sealed'):'Choose a side'
 const outcome=draw&&(!draw.stake?'No bet':draw.payout===draw.stake?'Push':draw.payout>draw.stake?'Win':'Loss')
 const caption=playing?'Waiting for the draw':draw?
    `${[a,b][draw.side]||'Invalid'} · ${draw.stake} staked<br>${draw.payout} returned`:
    pending?`Reveal your ${games[last.game][1]} draw.`:'Wins pay twice your stake.'
 const hint=!state?'Connect your wallet to play.':pending?`Reveal your ${games[last.game][1]} result before placing another bet.`:
    local?'Local play uses the same simulated chips as Midnight Derby.':'Zama keeps your side, stake, draw and payout private. Your table is public.'

 if(!host.firstElementChild){
    host.innerHTML=`<div class="vc-tables">
      <div class="vc-top"><strong>Private tables</strong><span>One draw · 2×</span></div>
      <div class="vc-variants" role="group" aria-label="Choose a table">${games.map(([,n,g],i)=>`<button type="button" data-proof-action="table" data-vgame="${i}">${icon(g)}<span>${n}</span></button>`).join('')}</div>
      <div class="vc-draw">
        <div class="vt-art" aria-hidden="true"></div>
        <div class="vt-status" role="status" aria-atomic="true"></div>
      </div>
      <p class="vc-hint"></p>
      <div class="vc-actions" role="group" aria-label="Choose a side">
         <button type="button" class="vc-btn vc-side vc-s0"></button>
         <button type="button" class="vc-btn vc-side vc-s1"></button>
      </div>
      <div class="vc-rule"></div>
    </div>`
 }
 const find=selector=>host.querySelector(selector)
 host.querySelectorAll('[data-vgame]').forEach((button,i)=>{
   button.setAttribute('aria-pressed',String(index===i))
   button.disabled=!!busy
 })
 const panel=find('.vc-draw')
 // Keep the animation in progress when the vault refreshes or a stake changes.
 const key=[index,playing?'play':draw?'open':pending?'sealed':'idle',last?.game,last?.stake,!!local].join('-')
 if(panel.dataset.render!==key){
    panel.dataset.render=key
    panel.className=`vc-draw vc-game${index}${draw&&!playing?' vt-reveal':''}${playing?' vt-wait':''}`
    find('.vt-art').innerHTML=art(index,playing?null:draw)
    find('.vt-status').innerHTML=`<small>${name} · ${title}</small>
      <strong>${heading}</strong><span>${caption}</span>
      ${draw&&!playing?`<b class="vt-outcome vt-${outcome==='Win'?'won':outcome==='Loss'?'lost':'even'}">${outcome}</b>`:''}`
    find('.vc-hint').textContent=rules
 }
 host.querySelectorAll('.vc-side').forEach((button,i)=>{
    button.dataset.fn='quick'+index+i
    button.disabled=blocked
    button.innerHTML=`<b>${[a,b][i]}</b><small>${state?stake+' chips':'2× return'}</small>`
 })
 const rule=find('.vc-rule')
 if(rule.textContent!==hint)rule.innerHTML=icon(local?Coins:LockKeyhole)+'<span>'+hint+'</span>'
 host.onclick=e=>{
    const button=e.target.closest('[data-vgame]')
    if(!button||busy)return
    e.stopPropagation()
    host.dataset.table=button.dataset.vgame
    renderTables(host,ctx)
 }
}
