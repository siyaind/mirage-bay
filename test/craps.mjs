import test from 'node:test'
import assert from 'node:assert/strict'
import game from '../engine/craps.js'

function table(chips = 1000) {
  const me = {id:'a', name:'Player', chips, game:'craps'}
  const throws = []
  const ctx = {
    me, room:{}, self:{}, players:new Map([[me.id,me]]),
    int(n) {
      assert.equal(n,6)
      assert.ok(throws.length, 'unexpected random draw')
      return throws.shift()-1
    },
    take(n) {
      assert.ok(Number.isSafeInteger(n) && n > 0)
      if (n > me.chips) throw Error('No chips')
      me.chips -= n
    },
    pay(n) {
      assert.ok(Number.isSafeInteger(n) && n > 0)
      me.chips += n
    }
  }
  const view = () => game.view(ctx)
  const act = action => game.act(ctx, action)
  const roll = (total, line = 'pass', field = 0) => {
    const first = Math.min(6, total - 1)
    throws.push(first,total-first)
    const a = {type:'roll',rev:view().rev,field}
    if (!view().point) Object.assign(a,{line,bet:50})
    act(a)
    assert.equal(throws.length,0)
    return view()
  }
  return {ctx, view, roll, act}
}

test('Craps pays each of the 11 possible come-out totals for both lines', () => {
  for(const line of ['pass','dont']) for(let sum=2;sum<=12;sum++) {
    const {ctx,roll} = table()
    const s = roll(sum,line)
    const win = line==='pass' ? [7,11] : [2,3]
    const point = [4,5,6,8,9,10].includes(sum)
    const push = line==='dont' && sum===12
    assert.equal(s.rev,1)
    assert.equal(s.point,point ? sum : 0)
    assert.equal(s.last.sum,sum)
    assert.equal(s.last.outcome,point ? 'open' : push ? 'push' : win.includes(sum) ? 'win' : 'lose')
    assert.equal(ctx.me.chips,950 + (push ? 50 : win.includes(sum) ? 100 : 0))
  }
})

test('Every point is locked until it repeats or a seven appears, even at zero chips', () => {
  for (const line of ['pass','dont']) for (const point of [4,5,6,8,9,10]) for (const hit of [point,7]) {
    const {ctx,roll} = table(50)
    roll(point,line)
    for (let i=2;i<=12;i++) if (i !== point && i !== 7) {
      const v = roll(i)
      assert.equal(ctx.me.chips,0)
      assert.equal(v.last.outcome,'open')
      assert.equal(v.point,point)
      assert.equal(v.line,line)
    }
    const s = roll(hit)
    const win = line==='pass' ? hit === point : hit === 7
    assert.equal(ctx.me.chips,win ? 100 : 0)
    assert.equal(s.point,0)
    assert.equal(s.last.outcome,win ? 'win' : 'lose')
    assert.equal(s.rail.length,8)
    assert.equal(s.rail[0].sum,hit)
  }
})

test('Field bonus settles immediately on every total and does not carry over', () => {
  for (let i=2;i<=12;i++) {
    const {ctx,roll} = table()
    const payout = [0,0,30,20,20,0,0,0,0,20,20,20,40][i]
    const s = roll(i,'pass',10)
    assert.equal(s.last.fieldPaid,payout)
    assert.equal(ctx.me.chips,940 + payout + s.last.linePaid)
    const after = roll(7)
    assert.equal(after.last.field,0)
    assert.equal(after.last.fieldPaid,0)
  }
  const {ctx,roll} = table()
  roll(4)
  roll(2,'pass',25)
  roll(4,'pass',50)
  assert.equal(ctx.me.chips,1150)
})

test('Invalid, unaffordable and replayed bets never mutate balances or consume dice', () => {
  const {act,roll,ctx,view} = table(50)
  const valid = {type:'roll',rev:0,line:'pass',bet:50}
  function reject(a) {
    const before = structuredClone(view()), chips = ctx.me.chips
    assert.throws(()=>act(a),e=> !(e instanceof assert.AssertionError))
    assert.equal(ctx.me.chips,chips)
    assert.deepEqual(view(),before)
  }
  for (const a of [null, false, {type:'x'}, {...valid,line:'yes'}, {...valid,rev:'0'}, {...valid,field:10}]) reject(a)
  for(const wrong of [-1,0.2,'10',true,Infinity,null,{},NaN,501,1000,10n]) {
    reject({...valid,bet:wrong})
    reject({...valid,field:wrong})
  }
  roll(8)
  reject(valid)
  reject({...valid,rev:1})
  reject({type:'roll',rev:1,field:10})
  roll(8)
  reject({type:'roll',rev:2})
})

test('Recent rolls are shared while bets and balances remain private', () => {
  const a=table(), b=table()
  b.ctx.room = a.ctx.room
  b.ctx.me.id = 'b'
  a.ctx.players.set('b',b.ctx.me)
  b.ctx.players = a.ctx.players
  a.roll(6,'pass',25)
  b.roll(9,'dont')
  assert.equal(a.view().point,6)
  assert.equal(a.view().seats,2)
  assert.equal(b.view().point,9)
  assert.deepEqual(b.view().rail,[{name:'You',sum:9},{name:'Player',sum:6}])
  assert.deepEqual(a.view().rail,[{name:'Player',sum:9},{name:'You',sum:6}])
})

