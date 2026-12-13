// Mirage Cup. A single server clock runs all lanes, including when nobody
// has the venue open. Stakes are reserved when a ticket is printed.
const lanes = [0, 1, 2, 3]
const opening = 32000, gate = 3000, running = 22000, round = opening + gate + running + 8000
const stakes = [10, 25, 50, 100, 250, 500]
const levels = [30, 26, 24, 20]
const odds10 = [32, 37, 40, 48] // 3.2x, 3.7x, 4.0x and 4.8x including stake.
const score = ticket => Math.floor(ticket.stake * ticket.odds / 10)

function begin(ctx, when) {
  const r = ctx.room
  const form = r.history ?? lanes.map(() => [])
  // Short recent form and fresh track conditions set the morning line.
  const merit = lanes.map(i => ctx.int(12) + form[i].reduce((s, place) => s + 3 - place, 0))
  const seeding = [...lanes].sort((a, b) => merit[b] - merit[a])
  const strength = lanes.map(i => seeding.indexOf(i))
  Object.assign(r, {
    race: (r.race ?? 0) + 1, close: when + opening, start: when + opening + gate,
    end: when + opening + gate + running, next: when + round, history: form,
    carry: r.keys?.at(-1)?.slice() ?? [0, 0, 0, 0],
    keys: [[0, 0, 0, 0]], strength, bets: new Map(), result: null, goal: null, paid: false
  })
}

function draw(ctx) {
  // Weighted sampling without replacement. No runner is chosen while tickets
  // are open. The winner is only drawn on the final stretch.
  const order = [], pool = [...lanes], weight = i => levels[ctx.room.strength[i]]
  while (pool.length > 1) {
    let n = ctx.int(pool.reduce((sum, i) => sum + weight(i), 0))
    const j = pool.findIndex(i => (n -= weight(i)) < 0)
    order.push(pool.splice(j, 1)[0])
  }
  return order.concat(pool)
}

function settle(ctx) {
  const r = ctx.room
  // Include all holders, not just people watching the race. Each ticket has
  // its own receipt, so re-entrant updates cannot pay a winner twice.
  for (const [id, ticket] of r.bets) {
    if (ticket.paid != null) continue
    const paid = ticket.horse === r.result[0] ? score(ticket) : 0
    ctx.pay(paid, ctx.players.get(id))
    ticket.paid = paid
  }
  r.last = { race: r.race, bets: r.bets, winner: r.result[0] }
  for (const i of lanes) r.history[i] = [...r.history[i], r.result.indexOf(i) + 1].slice(-4)
  r.paid = true
}

function tick(ctx) {
  const r = ctx.room
  if (!r.race) begin(ctx, ctx.now)
  const elapsed = ctx.now - r.start
  // Only publish the current leg of the pace chart. Different running styles
  // take turns pressing the pace. Units are thousandths of one lap.
  while (r.keys.length <= 6 && elapsed >= (r.keys.length - 1) * 3000 - 1000) {
    const leg = r.keys.length
    r.keys.push(lanes.map(i => ctx.int(39) - 19 + (leg === 1 && i === 0 || leg === 3 && i === 1 ||
      leg === 4 && i === 2 || leg === 5 && i === 3 ? 13 : 0)))
  }
  if (r.keys.length === 7 && elapsed >= 17000) {
    r.keys.push(lanes.map(() => ctx.int(17) - 8))
  }
  if (!r.result && elapsed >= 19500) {
    r.result = draw(ctx)
    // Vary finish margins by 0.08–0.14 s. The official result is sent
    // separately once the entire field has crossed the line.
    const gap = [0]
    for (let i = 1; i < 4; i++) gap.push(gap[i - 1] - (8 + ctx.int(7)))
    r.goal = lanes.map(i => gap[r.result.indexOf(i)])
  }
  if (r.goal && r.keys.length === 8 && elapsed >= 21300) r.keys.push(r.goal)
  if (ctx.now >= r.end && !r.paid) settle(ctx)
  if (ctx.now >= r.next) {
    // Long idle periods settle exactly one real race, with no synthetic
    // backfill. Give the first returning visitor a full betting window.
    begin(ctx, ctx.now - r.next >= opening ? ctx.now : r.next)
  }
}

// Public, small synchronization payload. No ticket or account data.
function world(ctx) {
  tick(ctx)
  const { race, close, start, end, next, carry, keys } = ctx.room
  const track = { race, close, start, end, next, carry, keys: keys.map(row => row.slice()) }
  // In the sprint publish only *observed* margins, never future finish times.
  // Four tenths of playback buffering keeps all spectators interpolating the
  // same positions while accounting for network jitter.
  if (ctx.room.goal && keys.length === 8) {
    const count = Math.min(12, Math.floor((ctx.now - start - 19600) / 100))
    track.sprint = [keys[7].slice()]
    for (let j=1; j<=count; j++) {
      const t = j / 13
      track.sprint.push(keys[7].map((n, i) => Math.round(n + (ctx.room.goal[i] - n) * t*t*(3-2*t))))
    }
  }
  return track
}

function view(ctx) {
  const track = world(ctx), r = ctx.room
  const id = ctx.me.id, last = r.last?.bets.get(id)
  return {
    track, odds: r.strength.map(s => odds10[s]), form: r.history.map(row => row.slice()),
    ticket: r.bets.has(id) ? { ...r.bets.get(id) } : null,
    result: r.paid ? [...r.result] : null,
    receipt: last ? { ...last, race: r.last.race, winner: r.last.winner } : null
  }
}

function act(ctx, action) {
  tick(ctx)
  const r = ctx.room, id = ctx.me.id
  if (action?.race !== r.race) throw Error('That race has ended.')
  if (ctx.now >= r.close) throw Error('Tickets have closed for this race.')
  if (action.type === 'cancel') {
    const ticket = r.bets.get(id)
    if (!ticket) throw Error('No ticket to cancel.')
    ctx.pay(ticket.stake)
    r.bets.delete(id)
    return
  }
  if (action.type !== 'bet' || !lanes.includes(action.horse) || !stakes.includes(action.stake)) {
    throw Error('Choose a horse and a valid stake.')
  }
  if (r.bets.has(id)) throw Error('You have a ticket. Cancel it to switch horses.')
  const { horse, stake } = action
  ctx.take(stake)
  r.bets.set(id, { horse, stake, odds: odds10[r.strength[horse]] })
}

export default { act, view, tick, world }

