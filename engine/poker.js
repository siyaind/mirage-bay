// Heads-up hold'em. Both seats have the same effective stack, so no side pot.
const SB = 10, BB = 20, MIN = 100, CAP = 500
const TURN = 35000, SEARCH = 90000
const streets = ['Preflop', 'Flop', 'Turn', 'River']
const labels = ['High card', 'One pair', 'Two pair', 'Three of a kind', 'Straight', 'Flush', 'Full house', 'Four of a kind', 'Straight flush']
const fullDeck = () => Array.from({length: 52}, (_, i) => i)
const rank = c => c % 13 + 2
const suit = c => Math.floor(c / 13)

function five(cards) {
  const freq = new Map()
  for (const c of cards) freq.set(rank(c), (freq.get(rank(c)) || 0) + 1)
  const r = [...freq.keys()].sort((a,b) => freq.get(b)-freq.get(a) || b-a)
  const n = freq.get(r[0]), m = freq.get(r[1])
  const flush = cards.every(c => suit(c) === suit(cards[0]))
  const straight = r.length === 5 && (r[0]-r[4] === 4 ? r[0] : r[0] === 14 && r[1] === 5 ? 5 : 0)
  const category = flush && straight ? 8 : n===4 ? 7 : n===3 && m===2 ? 6 : flush ? 5 :
    straight ? 4 : n===3 ? 3 : n===2 && m===2 ? 2 : n===2 ? 1 : 0
  const tie = straight ? [straight] : r
  let score = category
  for (let i=0;i<5;i++) score = score * 15 + (tie[i] || 0)
  return { score, cards, label: flush && straight===14 ? 'Royal flush' : labels[category] }
}

// Consider all five-card subsets, including a board that plays for both seats.
export function evaluate(cards) {
  let best
  for (let a=0;a<cards.length-4;a++)
    for (let b=a+1;b<cards.length-3;b++)
      for (let c=b+1;c<cards.length-2;c++)
        for (let d=c+1;d<cards.length-1;d++)
          for (let e=d+1;e<cards.length;e++) {
            const h = five([cards[a], cards[b], cards[c], cards[d], cards[e]])
            if (!best || h.score > best.score) best = h
          }
  return best
}

function state({room}) {
  if (!room.tables) Object.assign(room, {tables: [], queue: [], serial: 0})
  return room
}
const chair = (t,id) => t.seats.findIndex(s => s.id === id)
const table = (r,id) => r.tables.find(t => chair(t,id) !== -1)
const open = (ctx,w) => w.until > ctx.now && !ctx.players.get(w.id)?.left && ctx.players.get(w.id)?.game === 'poker' && ctx.players.get(w.id)?.chips >= MIN
const seat = p => ({id: p?.id ?? null, name: p?.name ?? 'Sol', bot: !p, paid: 0, cards: []})
const pot = t => t.seats[0].paid + t.seats[1].paid
function detach(r,id) {
  r.queue = r.queue.filter(w => w.id !== id)
  for (const t of r.tables) {
    const i = chair(t,id)
    if (i !== -1 && t.outcome) t.seats[i].id = null
  }
  r.tables = r.tables.filter(t => t.seats.some(s => s.id !== null))
}

function next(ctx,t,i) {
  t.turn = i
  t.until = ctx.now + (t.seats[i].bot ? 700 + ctx.int(550) : TURN)
}
function contribute(ctx,s,n) {
  if (n && !s.bot) ctx.take(n,ctx.players.get(s.id))
  s.paid += n
}
function start(ctx,players,button) {
  const r = state(ctx)
  const deck = fullDeck()
  for(let i=51;i>0;i--) {
    const j = ctx.int(i+1)
    ;[deck[i],deck[j]] = [deck[j],deck[i]]
  }
  const cap = Math.min(CAP,...players.map(p => p?.chips ?? CAP))
  const t = {hand: ++r.serial, rev: 0, seats: players.map(seat), cap, button, deck,
    board: [], street: 0, steps: 0, min: BB, last: 'Blinds 10 / 20'}
  for(const s of t.seats) {
    if (!s.bot) detach(r,s.id)
    s.cards = deck.splice(0,2)
  }
  contribute(ctx,t.seats[button],SB)
  contribute(ctx,t.seats[1-button],BB)
  next(ctx,t,button)
  r.tables.push(t)
}
function finish(ctx,t,folded = -1,reason = '') {
  if (t.outcome) return
  let winner, hands
  if (folded !== -1) {
    winner = 1-folded
  } else {
    while (t.board.length<5) t.board.push(t.deck.pop())
    hands = t.seats.map(s => evaluate([...s.cards,...t.board]))
    winner = hands[0].score === hands[1].score ? -1 : hands[0].score > hands[1].score ? 0 : 1
  }
  const amount = pot(t)
  for (const [i,s] of t.seats.entries()) {
    s.won = winner === -1 ? amount/2 : winner === i ? amount : 0
    if (s.won && !s.bot) ctx.pay(s.won, ctx.players.get(s.id))
  }
  t.outcome = { winner, hands, reason }
  t.rev++
  t.until = ctx.now + 300000
  t.deck = null
}
function options(t) {
  const a = t.seats[t.turn], b = t.seats[1-t.turn]
  return { due: b.paid-a.paid, minTo: Math.min(b.paid+t.min,t.cap), maxTo: t.cap, canRaise: b.paid<t.cap }
}

function play(ctx,t,type,amount) {
  const i = t.turn, s = t.seats[i], other = t.seats[1-i]
  const o = options(t)
  if (type === 'fold') return finish(ctx,t,i,'fold')
  if (type === 'raise') {
    // "Raise to" always means total committed for the whole hand.
    if (!o.canRaise || !Number.isSafeInteger(amount) || amount<o.minTo || amount>o.maxTo)
      throw Error('Choose a valid raise.')
    contribute(ctx,s,amount-s.paid)
    t.min = amount-other.paid
    t.last = s.name + (amount === t.cap ? ' went all in' : ' raised to ' + amount)
  } else if (type === (o.due ? 'call' : 'check')) {
    contribute(ctx,s,o.due)
    t.last = s.name + (o.due ? ' called ' + o.due : ' checked')
    if (t.steps > 0) {
      if (t.street === 3 || s.paid === t.cap) return finish(ctx,t)
      t.board.push(...t.deck.splice(0,t.street === 0 ? 3 : 1))
      t.street++
      t.steps = 0
      t.rev++
      t.min = BB
      return next(ctx,t,1-t.button)
    }
  } else {
    throw Error('This action is unavailable.')
  }
  t.steps++
  t.rev++
  next(ctx,t,1-i)
}

// Sol only sees its own cards and the exposed board. Sample unseen possible
// runouts and hands instead of inspecting the opponent or the actual deck.
function decide(ctx,t) {
  const hole = t.seats[t.turn].cards
  const publicCards = [...hole,...t.board]
  const deck = fullDeck().filter(c => !publicCards.includes(c))
  let equity = 0
  const trials = 32
  for(let trial=0;trial<trials;trial++) {
    for(let i=0;i<7-t.board.length;i++) {
      const j = i + ctx.int(deck.length-i)
      ;[deck[i],deck[j]] = [deck[j],deck[i]]
    }
    const board = [...t.board,...deck.slice(2,7-t.board.length)]
    const a = evaluate([...hole,...board]).score
    const b = evaluate([...deck.slice(0,2),...board]).score
    equity += a===b ? .5 : +(a>b)
  }
  const value = equity/trials + ctx.int(15)*.01 - .07
  const o = options(t)
  if (o.canRaise && ctx.int(100) < (value>.71 ? 70 : value>.54 ? 32 : 6)) {
    const target = t.seats[1-t.turn].paid + Math.round(pot(t)*(value>.8 ? .9 : .55)/10)*10
    return play(ctx,t,'raise',Math.min(t.cap,Math.max(o.minTo,target)))
  }
  if (o.due && value<o.due/(pot(t)+o.due)+.06) return play(ctx,t,'fold')
  play(ctx,t,o.due ? 'call' : 'check')
}

export default {
  act(ctx,a) {
    if (!a || typeof a !== 'object' || Array.isArray(a)) throw Error('Invalid poker action.')
    const r = state(ctx), id = ctx.me.id, t = table(r,id)
    if (t && !t.outcome) {
      if (a.hand !== t.hand || a.rev !== t.rev) throw Error('The hand has changed.')
      if (t.seats[t.turn].id !== id || ctx.now >= t.until) throw Error('Wait for your turn.')
      return play(ctx,t,a.type,a.amount)
    }
    if (a.type === 'cancel') {
      if (!r.queue.some(w => w.id === id)) throw Error('No search in progress.')
      return detach(r,id)
    }
    if (a.type !== 'bot' && a.type !== 'join') throw Error('Start a new hand.')
    if (ctx.me.chips < MIN) throw Error('You need at least 100 chips.')
    if (r.queue.some(w => w.id === id && open(ctx,w))) throw Error('Already searching.')
    if (a.type === 'bot') {
      const button = t?.seats[1]?.bot ? 1-t.button : ctx.int(2)
      return start(ctx,[ctx.me,null],button)
    }
    const w = r.queue.find(x => x.id !== id && open(ctx,x) && (a.ticket === undefined || x.ticket === a.ticket))
    if (w) return start(ctx,[ctx.players.get(w.id),ctx.me],ctx.int(2))
    if (a.ticket !== undefined) throw Error('That seat is no longer open.')
    detach(r,id)
    r.queue.push({id,ticket:++r.serial,until:ctx.now+SEARCH})
  },
  tick(ctx) {
    const r = state(ctx)
    r.queue = r.queue.filter(w => open(ctx,w))
    for (const t of r.tables) {
      if (t.outcome || ctx.now<t.until) continue
      if (t.seats[t.turn].bot) decide(ctx,t)
      else finish(ctx,t,t.turn,'timeout')
    }
    r.tables = r.tables.filter(t => !t.outcome || ctx.now<t.until)
  },
  leave(ctx) {
    const r = state(ctx), t = table(r,ctx.me.id)
    if (t && !t.outcome) finish(ctx,t,chair(t,ctx.me.id),'left')
    detach(r,ctx.me.id)
  },
  view(ctx) {
    const r = state(ctx), t = table(r,ctx.me.id)
    const w = r.queue.find(q => open(ctx,q))
    const invite = w && w.id !== ctx.me.id ? {name:ctx.players.get(w.id).name,ticket:w.ticket} : null
    if (!t) {
      if (w?.id === ctx.me.id) return {phase:'waiting',until:w.until}
      return {phase:'lobby',invite}
    }
    const i = chair(t,ctx.me.id), a=t.seats[i], b=t.seats[1-i], result=t.outcome
    const mine = result?.hands?.[i] || evaluate([...a.cards,...t.board])
    const view = {
      phase:result?'done':'hand', hand:t.hand,rev:t.rev,street:streets[t.street],
      button:t.button===i, board:[...t.board], pot:pot(t), cap:t.cap, last:t.last,
      my:[...a.cards], paid:a.paid, category:mine?.label || '', best:mine?.cards || [],
      rival:{ name:b.name, bot:b.bot, paid:b.paid, cards:result?.hands ? [...b.cards] : [] }
    }
    if (result) {
      const win = result.winner
      view.outcome = {
        winner: win===-1 ? 'split' : win===i ? 'you' : 'rival',
        net:a.won-a.paid, reason:result.reason,
        best:result.hands?.[win===-1 ? i : win]?.label || ''
      }
      view.invite = invite
    } else {
      view.until = t.until
      view.options = t.turn === i ? options(t) : null
    }
    return view
  }
}

