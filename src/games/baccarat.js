const stakes=[10,25,50,100,250,500]
const sides={player:'Player',tie:'Tie',banker:'Banker'}
const odds={player:'1 : 1',tie:'8 : 1',banker:'0.95 : 1'}
const crown=`<svg aria-hidden="true" viewBox="0 0 80 60" fill="none" stroke="currentColor" stroke-width="2.3" stroke-linejoin="round"><path d="M10 18l14 9L40 7l16 20 14-9-9 25H19zM21 49h38M26 55h28M18 36h44M30 30l10-13 10 13M40 20v16"/><circle cx="40" cy="6" r="3" fill="currentColor"/><circle cx="9" cy="17" r="3" fill="currentColor"/><circle cx="71" cy="17" r="3" fill="currentColor"/></svg>`
function card(id){
  if (id==null) return `<div class="bac-card bac-back" aria-hidden="true"><b>${crown}</b></div>`
  const suit=Math.floor(id/13), rank=id%13
  const r=['A','2','3','4','5','6','7','8','9','10','J','Q','K'][rank], s='♠♥♦♣'[suit]
  const corner=`<span>${r}<small>${s}</small></span>`
  return `<div class="bac-card bac-face ${suit===1||suit===2?'bac-red':''}" aria-label="${r} ${s}">${corner}<b>${rank>9?crown:s}</b>${corner}</div>`
}
const hand=side=>`<div class="bac-hand bac-${side}" data-seat="${side}">
  <div class="bac-label">${sides[side]} <strong>–</strong></div>
  <div class="bac-cards">${card(null)+card(null)}</div>
</div>`
const markup=`<section class="bac-game">
  <div class="bac-felt">
    <div class="bac-top"><div class="bac-shoe"></div><div class="bac-history" aria-label="Latest table results"></div>
      <button type="button" class="bac-rules" aria-expanded="false">Rules <b>?</b></button>
    </div>
    <div class="bac-hands">
      ${hand('player')}
      <div class="bac-crest" aria-hidden="true">${crown}<span>Aurora</span><b>◆</b></div>
      ${hand('banker')}
    </div>
    <div class="bac-status" role="status" aria-live="polite"></div>
    <div class="bac-choices" role="group" aria-label="Bet on">
      ${Object.keys(sides).map(k=>`<button type="button" class="bac-${k}" data-side="${k}"><strong>${sides[k]}</strong><span>${odds[k]}</span></button>`).join('')}
    </div>
  </div>
  <div class="bac-tray">
    <div class="bac-chips" role="group" aria-label="Stake in chips">${stakes.map(n=>`<button type="button" data-stake="${n}">${n}</button>`).join('')}</div>
    <button type="button" class="bac-deal"></button>
  </div>
  <div class="bac-hint"></div>
  <div class="bac-sheet" hidden>
    <header>${crown}<strong>Punto banco</strong><button type="button" class="bac-done">Done</button></header>
    <p>Choose Player, Banker or Tie, pick a chip, then deal. The hand closest to nine wins. A tie returns Player and Banker bets.</p>
    <p><b>Counting</b> · Aces count as one. Tens and face cards count as zero. Keep only the last digit of the total. A seven plus an eight scores five.</p>
    <p><b>Drawing</b> · A first total of eight or nine ends the deal. Otherwise Player draws on zero to five. If Player stands, Banker draws on zero to five. If Player draws, Banker follows the standard third-card table.</p>
    <p><b>Profit</b> · Player pays even money and Tie pays eight times your stake. Banker pays 95 per 100 after commission. The 100 and 500 chips keep that payout exact.</p>
    <p>The dots show recent results from this shared eight-deck shoe, oldest first. Each seat deals at its own pace.</p>
  </div>
</section>`

export default function mount(root,api){
  root.innerHTML=markup
  const $=s=>root.querySelector(s)
  const $$=s=>[...root.querySelectorAll(s)]
  const deal=$('.bac-deal'),status=$('.bac-status'),rules=$('.bac-rules'),sheet=$('.bac-sheet')
  const choices=$$('[data-side]'),chips=$$('[data-stake]')
  const seats={player:$('[data-seat="player"]'),banker:$('[data-seat="banker"]')}
  const fmt=n=>n.toLocaleString('en-US')
  const quick=matchMedia('(prefers-reduced-motion: reduce)').matches
  let view,side='player',stake=100,pending=false,animated=false,alive=true,timers=[]
  function controls(){
    const available=api.me().chips
    const locked=pending||animated
    for(const b of choices){
      b.setAttribute('aria-pressed',String(b.dataset.side===side))
      b.disabled=locked
    }
    for(const b of chips){
      const n=Number(b.dataset.stake)
      b.disabled=locked||n>available||(side==='banker'&&n%20!==0)
      b.setAttribute('aria-pressed',String(n===stake))
    }
    deal.disabled=locked||stake>available||!view
    deal.textContent=locked?'Dealing…':stake>available?'Low chips':'Deal · '+fmt(stake)
    $('.bac-hint').textContent=side==='banker'?'Banker pays 95 per 100 after commission. Choose 100 or 500.':
      side==='tie'?'Matching totals pay eight times your stake in profit.':'Nearest to nine wins. A tie returns your Player bet.'
  }
  function history(){
    $('.bac-shoe').textContent='Shoe '+view.shoe
    const results=view.history.slice(-12)
    $('.bac-history').innerHTML=Array.from({length:12},(_,i)=>{
      const k=results[i]
      return k?`<span class="bac-${k}" title="${sides[k]}">${sides[k][0]}</span>`:'<i></i>'
    }).join('')
  }
  function showSheet(open){
    sheet.hidden=!open
    rules.setAttribute('aria-expanded',String(open))
    if(open){sheet.scrollTop=0;$('.bac-done').focus({preventScroll:true})}
    else rules.focus({preventScroll:true})
  }
  rules.onclick=()=>showSheet(true)
  $('.bac-done').onclick=()=>showSheet(false)
  function change(){
    api.sound('step')
    if(view?.last)status.textContent=sides[side]+' · '+fmt(stake)+' chips'
    status.classList.remove('bac-won')
    controls()
  }
  for(const b of choices)b.onclick=()=>{
    side=b.dataset.side
    if(side==='banker'&&stake%20)stake=100
    else if(side!=='banker'&&stake>api.me().chips)stake=10
    change()
  }
  for(const b of chips)b.onclick=()=>{stake=Number(b.dataset.stake);change()}
  deal.onclick=async()=>{
    if(!view||pending||animated||!alive)return
    pending=true;controls()
    try{await api.send({type:'deal',side,stake,rev:view.rev})}
    finally{pending=false;if(alive)controls()}
  }
  function display(last,animate){
    const {player,banker,natural,paid,winner}=last
    const net=paid-last.stake
    status.classList.remove('bac-won')
    status.textContent='Dealing to Player and Banker…'
    const order=[['player',player[0]],['banker',banker[0]],['player',player[1]],['banker',banker[1]]]
    if(player.length===3)order.push(['player',player[2]])
    if(banker.length===3)order.push(['banker',banker[2]])
    const scores={player:0,banker:0}
    for(const seat of Object.values(seats)){
      seat.classList.remove('bac-lead')
      seat.querySelector('strong').textContent='–'
      seat.querySelector('.bac-cards').replaceChildren()
    }
    const after=(callback,ms)=>animate?timers.push(setTimeout(callback,ms)):callback()
    order.forEach(([seat,id],i)=>after(()=>{
      const tray=seats[seat].querySelector('.bac-cards')
      tray.insertAdjacentHTML('beforeend',card(id))
      if(animate){tray.lastElementChild.classList.add('bac-enter');api.sound('step')}
      scores[seat]=(scores[seat]+Math.min(10,id%13+1))%10
      seats[seat].querySelector('strong').textContent=scores[seat]
    },i*176))
    after(()=>{
      const result=winner==='tie'?'Tie':sides[winner]+' wins'
      const profit=net===0?'Stake returned':(net>0?'+':'−')+fmt(Math.abs(net))+' chips'
      status.textContent=(natural?'Natural · ':'')+result+' · '+profit
      status.classList.toggle('bac-won',net>0)
      for(const [k,seat] of Object.entries(seats))seat.classList.toggle('bac-lead',winner==='tie'||winner===k)
      if(net>0&&animated)api.sound('bell')
      animated=false
      timers=[]
      controls();history()
    },order.length*176+158)
  }
  function update(next){
    if(!alive)return
    const previous=view
    view=next
    if(!previous||view.rev!==previous.rev){
      timers.forEach(clearTimeout);timers=[]
      if(view.last){
        side=view.last.side;stake=view.last.stake
        animated=!!previous
        display(view.last,animated&&!quick)
      }else{
        if(stake>api.me().chips)stake=10
        status.textContent='Choose a side and deal'
      }
    }
    if(!animated)history()
    controls()
  }
  return {update,destroy(){alive=false;timers.forEach(clearTimeout);root.replaceChildren()}}
}
