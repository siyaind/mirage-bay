// Single-deck blackjack. Independent deals let all seats play at their own pace.
const stakes = [10, 50, 100, 250, 500]
const rank = card => card % 13
function total(cards) {
  let low = 0, ace = false
  for (const card of cards) {
    const r = rank(card)
    if (r === 0) ace = true
    low += Math.min(r + 1, 10)
  }
  const soft = ace && low <= 11
  return {score:low + (soft ? 10 : 0), soft}
}
function draw(ctx) {
  const deck = ctx.self.deck
  return deck.splice(ctx.int(deck.length), 1)[0]
}
function canSplit(s) {
  const [a,b] = s.hands[0].cards
  return s.hands.length === 1 && s.hands[0].cards.length === 2 && rank(a) === rank(b)
}
function hand(cards, stake) {
  return {cards, stake, doubled:false}
}

function settle(ctx) {
  const s = ctx.self
  const natural = s.hands.length === 1 && s.hands[0].cards.length === 2 && total(s.hands[0].cards).score === 21
  if (!natural && s.hands.some(h => total(h.cards).score <= 21)) {
    while (total(s.dealer).score < 17) s.dealer.push(draw(ctx))
  }
  const bank = total(s.dealer).score
  const dealerNatural = bank === 21 && s.dealer.length === 2
  let profit = 0, gross = 0
  for (const h of s.hands) {
    const value = total(h.cards).score
    let result
    if (value > 21) result = 'Bust'
    else if (dealerNatural) result = natural ? 'Push' : 'Dealer blackjack'
    else if (natural) result = 'Blackjack'
    else if (bank > 21) result = 'Dealer bust'
    else result = value > bank ? 'Win' : value === bank ? 'Push' : 'Loss'
    h.result = result
    h.delta = h.stake * (result === 'Blackjack' ? 1.5 :
      result === 'Win' || result === 'Dealer bust' ? 1 : result === 'Push' ? 0 : -1)
    gross += h.stake + h.delta
    profit += h.delta
  }
  if (gross > 0) ctx.pay(gross)
  s.net = profit
  s.phase = 'settled'
  s.active = -1
  s.history = [profit, ...(s.history || [])].slice(0, 5)
  delete s.deck
}

function advance(ctx) {
  const s = ctx.self
  while (++s.active < s.hands.length) {
    if (total(s.hands[s.active].cards).score < 21) return
  }
  settle(ctx)
}

function deal(ctx, bet) {
  if (!stakes.includes(bet)) throw Error('Pick a chip on the table.')
  const s = ctx.self
  ctx.take(bet)
  s.deck = Array.from({length:52}, (_,i) => i)
  const a = draw(ctx), b = draw(ctx), c = draw(ctx), d = draw(ctx)
  s.hands = [hand([a,c], bet)]
  s.dealer = [b,d]
  s.phase = 'playing'
  s.active = 0
  s.net = 0
  s.bet = bet
  s.round = (s.round || 0) + 1
  if (total([a,c]).score === 21 || total(s.dealer).score === 21) settle(ctx)
}

function play(ctx, action) {
  const s = ctx.self
  const h = s.hands[s.active]
  switch (action) {
    case 'hit':
      h.cards.push(draw(ctx))
      if (total(h.cards).score >= 21) advance(ctx)
      return
    case 'stand':
      return advance(ctx)
    case 'double':
      if (h.cards.length !== 2) throw Error('Double is only available on two cards.')
      ctx.take(h.stake)
      h.stake *= 2
      h.doubled = true
      h.cards.push(draw(ctx))
      return advance(ctx)
    case 'split': {
      if (!canSplit(s)) throw Error('Split a matching pair once.')
      ctx.take(h.stake)
      const [a,b] = h.cards
      s.hands = [hand([a, draw(ctx)], h.stake), hand([b, draw(ctx)], h.stake)]
      if (rank(a) === 0) return settle(ctx)
      s.active = -1
      return advance(ctx)
    }
    default: throw Error('Finish your hand first.')
  }
}

function status(s) {
  if (s.phase === 'playing') return s.hands.length === 2 ? 'Split' : 'Playing'
  if (s.phase === 'settled') return s.net > 0 ? 'Won' : s.net === 0 ? 'Even' : 'Lost'
  return 'Seated'
}

export default {
  act(ctx, action) {
    const s = ctx.self
    if (!action || action.rev !== (s.rev || 0)) throw Error('The hand has changed. Try again.')
    if (s.phase === 'playing') play(ctx, action.type)
    else if (action.type === 'deal') deal(ctx, action.bet)
    else throw Error('Deal a hand first.')
    s.rev = (s.rev || 0) + 1
    ;(ctx.room.seats ??= new Map()).set(ctx.me.id, status(s))
  },
  view(ctx) {
    const {room, self:s, me} = ctx
    const seats = room.seats ??= new Map()
    seats.set(me.id, status(s))
    const peers = []
    for (const [id, state] of seats) {
      if (id === me.id) continue
      const p = ctx.players.get(id)
      if (p?.game === 'blackjack') peers.push({name:p.name, status:state})
      if (peers.length === 3) break
    }
    const live = s.phase === 'playing'
    const up = live ? s.dealer.slice(0,1) : s.dealer || []
    const h = live && s.hands[s.active]
    return {
      phase:s.phase || 'ready', round:s.round || 0, rev:s.rev || 0, bet:s.bet || 50, active:s.active ?? -1,
      stakes:stakes.slice(), peers, history:(s.history || []).slice(), net:s.net || 0,
      dealer:{cards:live ? [up[0], null] : up.slice(), ...total(up)},
      hands:(s.hands || []).map(h => ({...h, cards:h.cards.slice(), ...total(h.cards)})),
      double:!!h && h.cards.length === 2 && me.chips >= h.stake,
      split:!!h && canSplit(s) && me.chips >= h.stake
    }
  },
  leave(ctx) {
    ctx.room.seats?.delete(ctx.me.id)
  }
}
