// Punto banco. Each seat deals on demand from the same eight-deck shoe.
// Nobody apart from the seat owner receives the ticket or hand breakdown.
const amounts = [10, 25, 50, 100, 250, 500]
const points = id => Math.min(id % 13 + 1, 10) % 10
const count = cards => cards.reduce((n,id) => n + points(id), 0) % 10

function takeCard(ctx) {
  const pile = ctx.room.pile
  return pile.splice(ctx.int(pile.length), 1)[0]
}

function deal(ctx) {
  const room = ctx.room
  if (!room.pile || room.pile.length < 16) {
    room.shoe = (room.shoe || 0) + 1
    room.pile = Array.from({ length:416 }, (_,i) => i % 52)
    room.history = []
  }
  const player = [takeCard(ctx)]
  const banker = [takeCard(ctx)]
  player.push(takeCard(ctx))
  banker.push(takeCard(ctx))

  const p = count(player), b = count(banker)
  const natural = p >= 8 || b >= 8
  if (!natural) {
    if (p < 6) {
      const extra = takeCard(ctx)
      player.push(extra)
      // The banker's decision depends on the value of the extra card,
      // including a zero-valued ten or picture card.
      const v = points(extra)
      if (b <= 2 || (b === 3 && v !== 8) ||
          (b === 4 && v >= 2 && v <= 7) ||
          (b === 5 && v >= 4 && v <= 7) ||
          (b === 6 && (v === 6 || v === 7))) banker.push(takeCard(ctx))
    } else if (b <= 5) banker.push(takeCard(ctx))
  }
  const left = count(player), right = count(banker)
  const winner = left > right ? 'player' : left < right ? 'banker' : 'tie'
  const serial = room.serial = (room.serial || 0) + 1
  room.history.push(winner)
  if (room.history.length > 24) room.history.shift()
  return { player, banker, left, right, natural, winner, serial, shoe:room.shoe }
}

export default {
  act(ctx, a) {
    if (a?.type !== 'deal' || a.rev !== (ctx.self.rev || 0)) throw Error('Check your last hand before dealing again.')
    const {side, stake} = a
    if (!['player','banker','tie'].includes(side) || !amounts.includes(stake)) throw Error('Choose a side and a chip.')
    if (side === 'banker' && stake % 20) throw Error('Choose 100 or 500 for a banker bet.')
    ctx.take(stake)
    const hand = deal(ctx)
    const paid = hand.winner !== side ? (hand.winner === 'tie' ? stake : 0)
      : side === 'tie' ? stake * 9 : side === 'banker' ? stake * 39 / 20 : stake * 2
    if (paid) ctx.pay(paid)
    ctx.self.last = {...hand, side, stake, paid}
    ctx.self.rev = a.rev + 1
  },
  view({room, self}) {
    return {
      rev:self.rev || 0, last:self.last || null, serial:room.serial || 0,
      shoe:room.shoe || 1, history:room.history?.slice() || []
    }
  }
}
