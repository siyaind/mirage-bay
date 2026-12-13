import {createElement,LockKeyhole,Spade,Hourglass,Eye,Users,Check,Flag} from 'lucide'
const icon=i=>createElement(i).outerHTML
const show=(action,label,disabled=false,style='')=>`<button data-fn="${action}" class="vc-btn ${style}" ${disabled?'disabled':''}>${label}</button>`
const stage=['Open table','Waiting for a player','First to act','Check to you','Facing a bet','Facing a bet','Showdown','Seat A folded','Seat B folded','Seat released']
function face(rank,seat) {
 const visible=rank!=null
 const letter='JQK'[rank]
 return `<div role="img" aria-label="${seat} · ${visible?['Jack','Queen','King'][rank]:'Face down'}" class="vc-card ${visible?'vc-face':''}">
  ${visible?`<i>${letter}</i>${icon(Spade)}<i>${letter}</i>`:icon(LockKeyhole)}
 </div>`
}
export function renderPoker(host,ctx){
 const {state:s,plain,local,busy}=ctx
 const h=s?.poker,p=h?.phase||0,seat=h?.seat||'A',opening=p===2||p===3
 const now=Math.floor(ctx.now/1000)
 const other=seat==='A'?'B':'A',active=p>=2&&p<6,over=p>=6
 const left=h?.deadline?Math.max(0,h.deadline-now):0
 const me=(p===2||p===5?'A':'B')===seat
 const hand=plain?.poker
 const rank=hand?.card,held=rank!=null
 const ready=!!s&&!busy&&ctx.canPlay!==false
 const key=[p,h?.id,s?.waiting,!!left,seat,local,busy,rank,hand?.outcome,hand?.payout,plain?.balance,ready].join('/')
 if(host.childNodes.length&&host.dataset.render===key){
    const clock=host.querySelector('[data-vtime]')
    if(clock)clock.textContent=left+'s'
    return
 }
 host.dataset.render=key
 let buttons='',status='',hint=''
 const join=show('pokerJoin',icon(Users)+(s?.waiting?'Take open seat':over?'New hand':'Find a player'),!ready||plain?.balance<100,'vc-bright')
 if(!p){
    status='Heads-up · One card each'
    hint=!s?'Start a session to play with another person.':plain?.balance<100?'You need at least 100 chips to join.':s.waiting?'A player has opened a table. Take the other seat.':'Open a table or join the next waiting player.'
    if(s)buttons=join
 }else if(p===1){
    status='Waiting for a rival'
    hint=local?'Open this game in a private browser window, start local simulation and take the other seat.':'Invite another wallet to open Cipher Poker and take the other seat.'
    buttons=show('pokerTimeout','Cancel and release',!ready)
 }else if(active){
    if(!left){
      status='Clock expired'
      hint='The player who ran out of time folds.'
      buttons=show('pokerTimeout',icon(Hourglass)+'Resolve hand',!ready,'vc-bright')
    }else{
      status=me?(p===2?'You open':stage[p]):'Opponent’s turn'
      hint=!held?'View your rank privately. Your opponent’s card stays hidden.':me?(opening?'Check to pass the action or bet 50 more.':'Call to compare cards or fold and lose the ante.'):'Your rank is visible only here. Watch the table for the next move.'
      if(!held)buttons=show('decrypt',icon(Eye)+(local?'Show my card':'Decrypt my card'),!!busy,'vc-bright')
      else if(me)buttons=opening?show('pokerMove0','Check',!ready)+show('pokerMove1','Bet 50',!ready,'vc-bright'):show('pokerMove3','Fold',!ready)+show('pokerMove2','Call 50',!ready,'vc-bright')
    }
 }else{
    status=p===9?'Seat released':stage[p]
    if(hand?.outcome!=null){
       status=hand.outcome===0?p===9?'Seat released':'Hand void':hand.outcome===2?'You won':'You lost'
       hint=hand.outcome===0?'Reserved chips returned. Both players need 100 chips to compete.':`${stage[p]} · ${hand.payout} of the 200 reserved chips returned to you.`
       buttons=join
    }else{
       hint='Reveal your private payout. Your opponent’s card stays face down.'
       buttons=show('decrypt',icon(Flag)+'Reveal receipt',!!busy,'vc-bright')
    }
 }
 host.innerHTML=`<div class="vc-cipher">
   <div class="vc-top"><strong>Cipher Poker</strong><span>${h?.id?'Hand #'+h.id:'Kuhn rules'}</span></div>
   <div class="vc-felt">
    <div>${face(rank,'Your card')}<span>You · ${seat}</span></div>
    <div class="vc-pot">${icon(Spade)}<b>${active?(p>=4?150:100):'J Q K'}</b><small>${active?'in play':'3 ranks'}</small></div>
    <div>${face(null,'Rival')}<span>Rival · ${other}</span></div>
   </div>
   <div class="vc-turn"><b>${status}</b>${left?`<span>${icon(Hourglass)} <span data-vtime>${left}s</span></span>`:''}</div>
   <p class="vc-hint">${hint}</p>
   ${buttons?`<div class="vc-actions">${buttons}</div>`:''}
   <div class="vc-rule">${icon(Check)}<span>Reserve 100 each · Ante 50 · One bet of 50. King beats Queen beats Jack. Higher card wins at showdown. A missed turn folds.</span></div>
 </div>`
}
