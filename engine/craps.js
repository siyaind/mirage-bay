// Each shooter owns a line until the point resolves. The rail shares only
// throws and public names, never balances, selected sides, or wager amounts.
const stakes = [10, 25, 50, 100, 250, 500]
const fieldWins = [2, 3, 4, 9, 10, 11, 12]

export default {
  act(ctx, action) {
    const s = ctx.self
    if (action?.type !== 'roll') throw Error('Choose Roll dice.')
    if (action.rev !== (s.rev ?? 0)) throw Error('Your roll changed. Check the table.')
    const start = !s.point
    if (!start && (action.bet !== undefined || action.line !== undefined)) {
      throw Error('Your line is locked until the point resolves.')
    }
    const line = start ? action.line : s.line
    const bet = start ? action.bet : s.bet
    const field = action.field === undefined ? 0 : action.field
    if (!['pass', 'dont'].includes(line)) throw Error('Choose a line.')
    if (!stakes.includes(bet) || (field !== 0 && !stakes.includes(field))) {
      throw Error('Pick a chip from the tray.')
    }

    // All checks precede the debit. Continuing a point needs no further stake.
    const cost = (start ? bet : 0) + field
    if (cost) ctx.take(cost)
    const dice = [1 + ctx.int(6), 1 + ctx.int(6)]
    const sum = dice[0] + dice[1]
    let outcome = 'open'
    const pass = line === 'pass'
    if (start) {
      if (sum === 7 || sum === 11) outcome = pass ? 'win' : 'lose'
      if (sum === 2 || sum === 3 || sum === 12) {
        outcome = pass ? 'lose' : (sum === 12 ? 'push' : 'win')
      }
    } else if (sum === 7 || sum === s.point) {
      outcome = (sum === s.point) === pass ? 'win' : 'lose'
    }
    const linePaid = outcome === 'win' ? 2 * bet : outcome === 'push' ? bet : 0
    const fieldPaid = !fieldWins.includes(sum) ? 0 : field * (sum === 2 ? 3 : sum === 12 ? 4 : 2)
    if (linePaid + fieldPaid) ctx.pay(linePaid + fieldPaid)
    const point = outcome === 'open' ? s.point || sum : 0
    Object.assign(s, {
      point, line, bet, rev: (s.rev ?? 0) + 1,
      last: { dice, sum, outcome, field, fieldPaid, linePaid, oldPoint: s.point || 0 }
    })
    const rail = ctx.room.rail ??= []
    rail.unshift({ id: ctx.me.id, name: ctx.me.name, sum })
    if (rail.length > 8) rail.length = 8
  },

  view({self:s, room, me, players}) {
    return {
      rev: s.rev ?? 0, line: s.line ?? 'pass', bet: s.bet ?? 50,
      point: s.point ?? 0, last: s.last ?? null,
      rail: (room.rail ?? []).map(r => ({name:r.id === me.id ? 'You' : r.name, sum:r.sum})),
      seats: [...players.values()].filter(p => p.game === 'craps').length
    }
  }
}
