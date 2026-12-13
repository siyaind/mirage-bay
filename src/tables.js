import {createElement,CircleDot,Club,Dices,Diamond,LockKeyhole,Coins,RotateCw} from 'lucide'
const icon=x=>createElement(x).outerHTML
const games=[
 ['roulette','Roulette',CircleDot,'Half wheel','1 – 18','19 – 36','Pick the low or high half of a 37-pocket wheel. Green zero loses both bets.'],
 ['blackjack','Blackjack',Club,'Dealer on 16','Safe','Bust','A single draw adds 1 to 10 points, each equally likely. Will the dealer go over 21?'],
 ['craps','Craps',Dices,'Lucky seven','Under 7','Over 7','Two six-sided dice. Bet below or above seven. Exactly seven returns your stake.'],
 ['baccarat','Baccarat',Diamond,'Point duel','Player','Banker','Each side draws one value from 0 to 9. Higher wins. A tie returns your stake.']
]
function line(q) {
 if(q.game===0)return `Pocket ${q.first}`
 if(q.game===1)return `16 + ${q.first} = ${16+q.first}`
 if(q.game===2)return `${q.first} + ${q.second} = ${q.first+q.second}`
 return `Player ${q.first} · Banker ${q.second}`
}
export function renderTables(host,ctx){
 const {initial,state,plain,busy,local,stake}=ctx
 const last=state?.quick,shown=plain?.quick
 let index=Number(host.dataset.table??Math.max(0,games.findIndex(([g])=>initial===g)))
 if(last&&host.dataset.receipt!==last.stake){
    index=last.game
    host.dataset.receipt=last.stake
 }
 host.dataset.table=index
 const [,name,symbol,title,a,b,rules]=games[index]
 const reveal=shown?.game===index, sealed=last?.game===index&&!shown
 const blocked=!!busy||!state||stake>plain?.balance||sealed
 const choices=[a,b].map((label,i)=>`<button data-fn="quick${index}${i}" class="vc-btn vc-side vc-s${i}" ${blocked?'disabled':''}><b>${label}</b><small>${state?stake+' chips':'2× return'}</small></button>`)
 host.innerHTML=`<div class="vc-tables">
   <div class="vc-top"><strong>Private tables</strong><span>One draw · 2×</span></div>
   <div class="vc-variants">${games.map(([,n,g],i)=>`<button data-proof-action="table" data-vgame="${i}" aria-pressed="${index===i}" ${busy?'disabled':''}>${icon(g)}<span>${n}</span></button>`).join('')}</div>
   <div class="vc-draw vc-game${index}">
      <div class="vc-seal">${icon(sealed?LockKeyhole:symbol)}</div>
      <div><small>${name} · ${title}</small>
       <strong>${reveal?line(shown):sealed?(local?'Result ready':'Result sealed'):'Choose a side'}</strong>
       <span>${reveal?`${[a,b][shown.side]||'Invalid'} · ${shown.stake} staked · ${shown.payout} returned`:sealed?'Reveal before playing again.':'Wins pay twice your stake.'}</span>
      </div>
   </div>
   <p class="vc-hint">${rules}</p>
   <div class="vc-actions">${choices.join('')}</div>
   <div class="vc-rule">${icon(Coins)}<span>${!state?'Connect or try the local simulation to play.':sealed?'Use Reveal result to see the draw.':local?'This draw uses the same simulated chips as Midnight Derby.':'The table is public. Your side, stake, draw and credit stay encrypted.'}</span></div>
 </div>`
 host.onclick=e=>{
    const b=e.target.closest('[data-vgame]')
    if(!b||busy)return
    e.stopPropagation()
    host.dataset.table=b.dataset.vgame
    renderTables(host,ctx)
 }
}
