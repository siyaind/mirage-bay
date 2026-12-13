const ranks = ['A','2','3','4','5','6','7','8','9','10','J','Q','K']
const suits = ['♠','♥','♣','♦']
const suitNames = ['spades','hearts','clubs','diamonds']
const tone = n => n > 0 ? 'bj-plus' : n < 0 ? 'bj-minus' : ''
const signed = n => n > 0 ? '+' + n : n < 0 ? '−' + Math.abs(n) : '±0'
const rays = Array.from({length:11}, (_,i) => `<path transform="rotate(${(i-5)*15} 32 29)" d="M32 4v7"/>`).join('')
const sun = `<svg class="bj-sun" aria-hidden="true" viewBox="0 0 64 37" fill="none" stroke="currentColor" stroke-width="1.8">
  ${rays}<path d="M15 28a17 17 0 0 1 34 0Z" fill="currentColor"/>
  <path d="M3 28h58M10 32h44M22 36h20"/></svg>`
const fan = `<svg class="bj-fan" viewBox="0 0 155 300" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.25">
  ${Array.from({length:14},(_,i)=>`<path d="M0 ${6+i*4}L${(14-i)*10} 150L0 ${294-i*4}"/>`).join('')}
  <path d="M0 35L67 150L0 265 M0 60L35 150L0 240 M69 150L80 136L91 150L80 164Z" fill="currentColor"/>
</svg>`
const back = `<div class="bj-back">${sun}<span>♠</span><i></i></div>`
const chip = (value,index) => `<button type="button" class="bj-chip bj-c${index}" data-value="${value}" aria-pressed="false" aria-label="Bet ${value} chips"><span>${value}</span></button>`
const crown = `<svg class="bj-crown" viewBox="0 0 28 20" fill="currentColor" aria-hidden="true"><path d="M1 2L9 8L14 0L19 8L27 2L23 15H5ZM5 17H23V20H5Z"/></svg>`
function face(n) {
  if (n == null) return back
  const suit = Math.floor(n / 13), r = n % 13, glyph = suits[suit]
  const corner = `<span class="bj-corner">${ranks[r]}<i>${glyph}</i></span>`
  const royal = r >= 10
  let center
  if (royal) center = `<div class="bj-royal">${crown}${glyph}${crown}</div>`
  else if (!r) center = `<div class="bj-ace">${glyph}</div>`
  else {
    const row = `<span>${glyph}</span>`
    const count = r + 1
    const side = count < 4 ? 0 : count <= 5 ? 2 : count <= 8 ? 3 : 4
    const middle = count - side*2
    center = `<div class="bj-pips">${side ? `<div>${row.repeat(side)}</div>` : ''}<div class="${side?'bj-middle':''}">${row.repeat(middle)}</div>${side ? `<div>${row.repeat(side)}</div>` : ''}</div>`
  }
  return `<div class="bj-front ${suit%2 ? 'bj-red' : ''}">${corner}${center}${corner}</div>`
}
function card(n,delay) {
  const label = n == null ? 'Face-down card' : ranks[n%13] + ' of ' + suitNames[Math.floor(n/13)]
  return `<div role="img" aria-label="${label}" class="bj-card${delay >= 0?' bj-in':''}" style="--wait:${delay}ms">${face(n)}</div>`
}
function rack(cards,previous,delay) {
  const many = Math.max(0,cards.length-2)
  const overlap = many ? Math.min(.73,.02+many*.14) : -.07
  const count = cards.length
  return `<div class="bj-rack" style="--overlap:${overlap};--count:${count}">${cards.map((n,i)=>{
    const wait = !previous ? delay+i*110 : previous[i]===n ? -1 : delay+(i-Math.max(previous.length-1,0))*165
    return card(n,wait)
  }).join('')}</div>`
}
function total(h,liveDealer=false) {
  if (!h) return ''
  if (h.score > 21) return `<span class="bj-total bj-bust">${h.score}</span>`
  const value = h.soft && h.score!==21 && !liveDealer ? (h.score-10)+' / '+h.score : h.score
  return `<span class="bj-total ${h.score===21?'bj-21':''}">${value}</span>`
}

export default function mount(root, api) {
  let v, wager = 50, lock = false, dealing = false, closed = false, timer
  root.innerHTML = `<div class="bj-game">
   <div class="bj-felt">
     <div class="bj-arc"></div><div class="bj-arc bj-lower"></div>
     ${fan}${fan.replace('bj-fan','bj-fan bj-east')}
     <div class="bj-shoe" aria-hidden="true">${back}</div>
     <div class="bj-topline">
       <div class="bj-label"><span class="bj-pin"></span>Aurora</div>
       <button type="button" class="bj-help" aria-expanded="false">Rules <span>?</span></button>
     </div>
     <div class="bj-dealer"></div>
     <div class="bj-brand" aria-live="polite"></div>
     <div class="bj-hands"></div>
     <div class="bj-stacks" aria-hidden="true">${[0,1,2].map((c)=>`<i class="bj-c${c}"></i>`).join('')}</div>
   </div>
   <div class="bj-rules" hidden>
       <div>
        ${sun}<h3>How to play</h3>
        <p>Choose a chip and deal. Beat the dealer without going over 21. Aces count as 1 or 11. Face cards count as 10.</p>
        <p><strong>Hit</strong> draws another card. <strong>Stand</strong> keeps your total. <strong>Double</strong> matches your bet for one final card on a two-card hand.</p>
        <p><strong>Split</strong> equal ranks once for a second bet. Each split ace gets one card. Split hands pay even money.</p>
        <p>Blackjack pays 3 to 2. Other wins pay 1 to 1. A tie returns your bet. One fresh deck per hand. The dealer stands on all 17s.</p>
        <button class="bj-primary bj-back-btn" type="button">Back to table</button>
       </div>
   </div>
   <div class="bj-controls">
     <div class="bj-select"><div class="bj-chipline"></div><button type="button" class="bj-primary" data-act="deal"></button></div>
     <div class="bj-actions" hidden>
       <div class="bj-amount"></div>
       <div class="bj-decide">
         <button type="button" data-act="hit" class="bj-primary">Hit</button>
         <button type="button" data-act="stand">Stand</button>
         <button type="button" data-act="double">Double</button>
         <button type="button" data-act="split">Split</button>
       </div>
     </div>
     <div class="bj-info"><div class="bj-history"></div><div class="bj-peers"></div></div>
   </div>
  </div>`
  const q = s => root.querySelector('.bj-'+s)
  const help = q('help'), rules = q('rules')
  const buttons = Object.fromEntries([...root.querySelectorAll('[data-act]')].map(b=>[b.dataset.act,b]))
  function guide(show) {
    rules.hidden = !show
    help.setAttribute('aria-expanded',String(show))
    q('felt').inert = q('controls').inert = show
    if(show) {
      rules.scrollTop = 0
      q('back-btn').focus({preventScroll:true})
    } else help.focus({preventScroll:true})
  }
  help.onclick = ()=>guide(true)
  q('back-btn').onclick = ()=>guide(false)
  rules.onclick = e=>{ if(e.target===rules) guide(false) }
  function controls() {
    const live = v.phase === 'playing'
    const locked = dealing || lock
    const chips = api.me().chips
    q('select').hidden = live
    q('actions').hidden = !live
    if (live) {
      const h = v.hands[v.active]
      q('amount').innerHTML = `<span>${v.hands.length===2?'Hand '+(v.active+1):'In play'}</span><strong>◈ ${h.stake}</strong>`
      for (const a of ['hit','stand','double','split']) {
        buttons[a].disabled = locked || (a === 'double' || a === 'split') && !v[a]
      }
      buttons.split.hidden = !v.split
    } else {
      if (!q('chipline').childElementCount) {
        q('chipline').innerHTML = v.stakes.map(chip).join('')
        for (const btn of q('chipline').children) btn.onclick = ()=>{
          if (lock || dealing) return
          wager = Number(btn.dataset.value)
          api.sound('step')
          controls()
        }
      }
      if (wager > chips) wager = v.stakes.filter(x=>x<=chips).at(-1) || v.stakes[0]
      for (const btn of q('chipline').children) {
        const n = Number(btn.dataset.value)
        btn.disabled = n > chips || locked
        btn.setAttribute('aria-pressed',String(n === wager))
      }
      buttons.deal.disabled = wager > chips || locked
      buttons.deal.textContent = wager > chips ? 'Need 10 chips' : `${v.phase === 'settled' ? 'Deal again' : 'Deal'}  ·  ${wager}`
    }
  }
  for (const [type,btn] of Object.entries(buttons)) {
    btn.onclick = async ()=>{
      if (!v || lock || dealing) return
      lock = true
      controls()
      api.sound('step')
      try {
        await api.send(type==='deal'?{type,rev:v.rev,bet:wager}:{type,rev:v.rev})
      } finally {
        lock = false
        if (!closed) controls()
      }
    }
  }
  function peerList() {
    const box = q('peers')
    box.replaceChildren()
    if (!v.peers.length) {
      box.textContent = 'Dealer stands on all 17s'
      return
    }
    for (const peer of v.peers) {
      const tag=document.createElement('div'),name=document.createElement('span')
      name.textContent=peer.name
      tag.append(name,' · '+peer.status)
      box.append(tag)
    }
  }
  function paint(before) {
    const ready = v.phase === 'ready', live = v.phase === 'playing'
    const same = before && before.round===v.round
    const prev = same ? before : null
    q('dealer').innerHTML = `<div class="bj-seat">Dealer ${ready?'':total(v.dealer,live)}</div>${rack(ready?[null,null]:v.dealer.cards,prev?.dealer.cards,same?160:60)}`
    let brand
    if (ready) brand = `${sun}<strong>Blackjack</strong><span>Pays 3 to 2</span>`
    else if (live) brand = `<strong>Your turn</strong><span>${v.hands.length===2?'Hand '+(v.active+1)+' of 2':v.split?'Pair · split available':'Blackjack pays 3 to 2'}</span>`
    else {
      const reason = v.hands.length===2 ? 'Split hands' : v.hands[0].result
      const msg = reason==='Win' ? 'You win' : reason==='Loss' ? 'Dealer wins' : reason
      brand = `<strong class="${tone(v.net)}">${msg}</strong><span>${v.net===0?'Even round':signed(v.net)+' chips'}</span>`
    }
    q('brand').classList.toggle('bj-start',ready)
    q('brand').innerHTML=brand
    const hands = q('hands')
    hands.classList.toggle('bj-split', v.hands.length===2)
    hands.innerHTML = ready ? `<div class="bj-hand"><div class="bj-empty"><i>♠</i><i>♠</i></div><div class="bj-seat">Choose your bet</div></div>` :
      v.hands.map((h,i)=>{
        const last = prev && prev.hands.length===v.hands.length ? prev.hands[i]?.cards : null
        const own = v.hands.length === 2 ? `Hand ${i+1}` : h.doubled?'Double':'You'
        const result = !live && v.hands.length===2 ? ` <span class="${tone(h.delta)}">${signed(h.delta)}</span>` : ''
        return `<div class="bj-hand ${live && v.active===i?'bj-current':''}">${rack(h.cards,last,0)}<div class="bj-seat">${own} ${total(h)}${result}</div></div>`
      }).join('')
    q('history').innerHTML = v.history.length ? '<span>Recent</span>' + v.history.map(n=>`<i class="${tone(n)}">${signed(n)}</i>`).join('') : '<span>Blackjack pays 3 to 2</span>'
    if (!before || ready) return
    clearTimeout(timer)
    const ms = live ? (same ? 275 : 495) : 480 + (v.dealer.cards.length-2)*165
    dealing = true
    if(!live) {
      q('brand').firstElementChild.style.animation = `bj-show .28s ${ms-195}ms backwards`
      q('brand').lastElementChild.style.animation = `bj-show .28s ${ms-120}ms backwards`
    }
    timer = setTimeout(()=>{
      if (closed) return
      dealing = false
      controls()
      if (!live && v.net > 0) api.sound('bell')
      else api.sound('step')
    },ms)
  }
  return {
    update(next) {
      if (closed) return
      const before = v
      v = next
      if (!before) wager = v.bet
      if (before?.rev !== v.rev) paint(before)
      if (JSON.stringify(before?.peers) !== JSON.stringify(v.peers)) peerList()
      controls()
    },
    destroy() {
      closed = true
      clearTimeout(timer)
    }
  }
}
