const escapeText = s => String(s).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]))
const fmt = n => n.toLocaleString('en-US')
const suits = ['♣','♦','♥','♠']
const ranks = '23456789TJQKA'

function card(id, extra='', idx=0) {
  if (id === null) return '<span class="pk-card pk-back" aria-label="Face down"><span>♠</span></span>'
  if (id === undefined) return '<span class="pk-card pk-empty"></span>'
  const suit = Math.floor(id/13)
  const value = id%13 === 8 ? '10' : ranks[id%13]
  const s = suits[suit]
  const corner = `<span>${value}<small>${s}</small></span>`
  return `<span class="pk-card ${suit===1||suit===2 ? 'pk-red' : ''} ${extra}" style="--pk-i:${idx}" aria-label="${value} of ${['clubs','diamonds','hearts','spades'][suit]}">
    ${corner}<i>${s}</i>${corner}
  </span>`
}
function stack(height=4,tone='teal') {
  return `<span aria-hidden="true" class="pk-stack pk-${tone}">${Array.from({length:height},(_,i)=>`<i style="--pk-level:${i}"></i>`).join('')}</span>`
}
const chips = `<span class="pk-pile">${stack(5,'rose')}${stack(8)}${stack(3,'amber')}</span>`
const btn = (name,label,cls='',disabled=false) =>
  `<button type="button" data-pk="${name}" class="pk-btn ${cls}" ${disabled?'disabled':''}>${label}</button>`
const badge = '<span class="pk-button" title="Dealer button">D</span>'
function choices(v,balance) {
  const low = balance < 100
  const label = v.invite ? 'Join '+escapeText(v.invite.name) : 'Find a player'
  return `<div class="pk-actions">
    ${btn('bot',v.rival?.bot?'Play Sol again':'Play Sol · Bot','pk-quiet',low)}
    ${btn('join',`<span class="pk-dot"></span>${label}`,'pk-main',low)}
  </div><div class="pk-note">${low?'At least 100 chips required.':v.invite?'A live player has an open seat.': 'Play one hand at a time with a live player or Sol, the house bot.'}</div>`
}
function rules() {
  return `<div class="pk-guide" hidden>
    <strong>How to play</strong>
    <div>Make your best five-card hand using your two private cards and the five shared cards. A hand can also be won by making your opponent fold.</div>
    <div>The dealer posts 10 and acts first before the flop. The other seat posts 20 and opens each later round. Check to pass, call to match, or raise to a new total for the hand.</div>
    <div>Each player can commit up to 500 chips or the smaller starting balance. Matched all-ins reveal the remaining cards. Ties split the pot evenly.</div>
    <div>Leaving a live hand or missing your 35-second turn folds your cards. A search expires after 90 seconds and costs nothing.</div>
    <strong>Strongest to weakest</strong>
    <div>Straight flush · Four of a kind · Full house · Flush · Straight · Three of a kind · Two pair · One pair · High card</div>
    ${btn('rules','Back to table','pk-main')}
  </div>`
}
function lobby(v) {
  const waiting = v.phase === 'waiting'
  return `<div class="pk-table pk-lobby">
    <div class="pk-arc"></div>
    <div class="pk-title"><span>◆</span> HEADS UP <span>◆</span></div>
    <div class="pk-fan">${[47,48,49,50,51].map((c,i)=>card(c,'',i)).join('')}</div>
    <div class="pk-ornament pk-left">${chips}</div><div class="pk-ornament pk-right">${chips}</div>
    <div class="pk-logo">${waiting?'Seat open':'Texas Hold’em'}</div>
    <div class="pk-sublabel">${waiting?'Looking for a player…':'10 / 20 blinds&ensp; · &ensp;500 chip cap'}</div>
  </div>`
}

function table(v,prev) {
  const done = v.phase === 'done', fresh = v.hand !== prev?.hand
  const before = fresh ? 0 : prev.board.length
  const seats = (mine) => {
    const cards = mine ? v.my : v.rival.cards.length ? v.rival.cards : [null,null]
    const focus = !done && mine === Boolean(v.options)
    const who = mine ? 'You' : escapeText(v.rival.name)+(v.rival.bot?' · Bot':'')
    const label = mine ? v.category || 'Hole cards' : v.rival.cards.length ? 'Showdown' : v.outcome ? 'Hidden' : 'Private'
    const amount = mine ? v.paid : v.rival.paid
    const hot = focus?' pk-focus':''
    return `<div class="pk-seat ${mine?'pk-mine':'pk-rival'}${hot}">
      <div class="pk-seatlabel"><div class="pk-who">${mine===v.button?badge:''}<span>${who}</span></div>
        <div class="pk-handrank">${label}</div>
      </div>
      <div class="pk-pair">${cards.map((c,i)=>card(c, (fresh || (!mine && done))?'pk-reveal':'',i)).join('')}</div>
      <div class="pk-committed">${stack(Math.min(7,Math.ceil(amount/30)),mine?'teal':'rose')}<div><div>${fmt(amount)}</div><small>${amount===v.cap?'All in':'In pot'}</small></div></div>
    </div>`
  }
  const board = Array.from({length:5},(_,i)=>{
    const c = v.board[i]
    return card(c,i>=before?'pk-reveal':'',i-before)
  }).join('')
  return `<div class="pk-table pk-active">
    <div class="pk-arc"></div>
    ${seats(false)}
    <div class="pk-pot"><span>POT</span> ${fmt(v.pot)}</div>
    <div class="pk-board">${board}</div>
    <div class="pk-street">${done?(v.outcome.best?'Showdown':'Hand over'):v.street}</div>
    ${seats(true)}
  </div>`
}

function footer(v,balance) {
  if (v.phase === 'lobby') return choices(v,balance)
  if (v.phase === 'waiting') {
    return `<div class="pk-actions">${btn('cancel','Cancel search','pk-quiet')}</div>
      <div class="pk-note">Matching automatically · No chips used until you’re paired</div>`
  }
  if (v.phase === 'done') {
    const r=v.outcome
    const status = r.winner === 'split' ? 'Split pot' : r.winner === 'you' ? 'You win' : 'Hand lost'
    const player=r.winner==='you'?'Opponent':'You'
    const result = r.best || (r.reason==='timeout'?player+' timed out':r.reason==='left'?'Opponent left':player+' folded')
    return `<div class="pk-result pk-${r.winner}"><strong>${status} ${r.net ? (r.net>0?'+':'−')+fmt(Math.abs(r.net)):''}</strong><span>${result}</span></div>
      ${choices(v,balance)}`
  }
  const o = v.options
  const status = o?'Your turn':v.rival.bot?'Sol is thinking…':'Waiting for '+escapeText(v.rival.name)
  let actions = ''
  if (o) {
    const call = o.due ? btn('call','Call '+o.due,'pk-main') : btn('check','Check','pk-main')
    actions = `<div class="pk-actions pk-decide">${btn('fold','Fold','pk-danger')}${call}${btn('size','Raise','pk-quiet',!o.canRaise)}</div>
      <div class="pk-sizing" hidden>
        ${btn('back','Back','pk-quiet')}
        <input type="range" aria-label="Total committed after raise" min="${o.minTo}" max="${o.maxTo}" step="1" value="${o.minTo}">
        ${btn('raise','Raise to '+o.minTo,'pk-main')}
      </div>`
  } else actions = `<div class="pk-rest"><span></span><span></span><span></span></div>`
  return `<div class="pk-turn"><strong>${status}</strong><span>${escapeText(v.last)}</span></div>
    ${actions}<div class="pk-note">Hand cap ${v.cap} each · Leaving or timing out folds your hand</div>`
}

export default function mount(root,api) {
  let current, lastChips=-1, busy=false, closed=false, tab
  root.innerHTML = `<div class="pk-game">
    <div class="pk-top"><div><span class="pk-suit">♠</span> <span class="pk-series"></span></div>
      <span class="pk-time"></span>
      <button type="button" data-pk="rules" class="pk-help">Rules</button>
    </div><div class="pk-stage"></div>
    <div class="pk-foot" aria-live="polite"></div>
    ${rules()}
  </div>`
  const q = s => root.querySelector(s)
  const clock = () => {
    if (!current || closed) return
    const v=current, el=q('.pk-time')
    if (!v.until || v.rival?.bot && !v.options) {
      if (el.textContent) el.textContent=''
      return
    }
    const seconds=Math.max(0,Math.ceil((v.until-api.now())/1000))
    const text=seconds+'s'
    if (el.textContent!==text) {
      el.textContent=text
      el.classList.toggle('pk-hurry',seconds<=8)
    }
  }
  const timer = setInterval(clock,250)
  function size() {
    const input=q('.pk-sizing input')
    const to=Number(input.value)
    q('[data-pk="raise"]').textContent=(to===current.options.maxTo?'All in ':'Raise to ')+to
  }
  async function click(e) {
    const button=e.target.closest('[data-pk]')
    if (!button || button.disabled || !current || closed) return
    const type=button.dataset.pk
    if (type==='rules') {
      const guide=q('.pk-guide')
      guide.hidden=!guide.hidden
      root.scrollTop=0
      if(!guide.hidden) guide.scrollTop=0
      return
    }
    if (busy) return
    if (type==='size'||type==='back') {
      q('.pk-sizing').hidden=type==='back'
      q('.pk-decide').hidden=type==='size'
      size()
      return
    }
    const action={type}
    if (type==='join' && current.invite) action.ticket=current.invite.ticket
    if (current.phase==='hand') Object.assign(action,{hand:current.hand,rev:current.rev})
    if (type==='raise') action.amount=Number(q('.pk-sizing input').value)
    busy=true
    try {
      await api.send(action)
    } finally {busy=false}
  }
  root.addEventListener('click',click)
  root.addEventListener('input',size)
  return {
    update(v) {
      if(closed||!v) return
      const balance=api.me().chips
      const nextTab=JSON.stringify(v)
      if(tab===nextTab&&lastChips===balance)return
      tab=nextTab
      lastChips=balance
      const prev=current
      current=v
      const playing=v.phase==='hand'||v.phase==='done'
      q('.pk-series').textContent=playing?'Hold’em · '+(v.rival.bot?'Bot':'Live'):'Aurora Poker'
      if(!prev || prev.phase!==v.phase || prev.hand!==v.hand || prev.rev!==v.rev) {
        q('.pk-stage').innerHTML=playing ? table(v,prev) : lobby(v)
        if (prev && v.phase==='done') api.sound(v.outcome.net>0?'bell':'step')
        else if (v.phase==='hand') api.sound('step')
        if (v.phase==='hand'&&prev?.phase!=='hand') q('.pk-guide').hidden=true
      }
      q('.pk-foot').innerHTML=footer(v,balance)
      clock()
    },
    destroy() {
      closed=true
      clearInterval(timer)
      root.removeEventListener('click',click)
      root.removeEventListener('input',size)
    }
  }
}
