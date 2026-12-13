import {test} from 'node:test'
import assert from 'node:assert/strict'
import game from '../engine/blackjack.js'

function setup(sequence, chips=10000, shared) {
  const me = {id:shared ? 'b' : 'a', game:'blackjack', name:'Guest', chips}
  const players = shared?.players || new Map()
  players.set(me.id,me)
  let deck = [], i = 0, seed = 1337
  const ctx = {
    me, players, self:{}, room:shared?.room || {},
    int(n) {
      if (!sequence) {
        seed = (Math.imul(seed,1664525)+1013904223) >>> 0
        return Math.floor(seed/4294967296 * n)
      }
      if (n === 52) deck = Array.from({length:n}, (_,j)=>j)
      assert.equal(n,deck.length)
      const pos = deck.indexOf(sequence[i++])
      assert(pos >= 0, 'invalid test deck')
      deck.splice(pos,1)
      return pos
    },
    take(v) {
      assert(Number.isSafeInteger(v) && v > 0)
      if (v > me.chips) throw Error('chips')
      me.chips -= v
    },
    pay(v) {
      assert(Number.isSafeInteger(v) && v > 0)
      me.chips += v
    }
  }
  return {
    ...ctx, ctx,
    view:()=>game.view(ctx),
    act(type, bet=50, rev=ctx.self.rev ?? 0) {
      game.act(ctx, {type,bet,rev})
      return game.view(ctx)
    }
  }
}

test('blackjack · initial view, invalid deals and stale requests', () => {
  const t = setup([9,5,6,7,10])
  assert.equal(t.view().phase,'ready')
  for (const bet of [null,'50',0,-10,1.5,[],{},Number.MAX_SAFE_INTEGER]) assert.throws(()=>t.act('deal',bet))
  assert.throws(()=>t.act('double'))
  assert.throws(()=>game.act(t.ctx,null))
  assert.equal(t.me.chips,10000)
  const v = t.act('deal')
  assert.deepEqual(v.dealer.cards,[5,null])
  assert.equal(v.dealer.score,6)
  assert(!('deck' in v))
  for (const type of ['deal','split','__proto__','void']) assert.throws(()=>t.act(type))
  assert.throws(()=>t.act('stand',50,0))
  assert.deepEqual(t.view(),v)
  const end = t.act('stand')
  assert.equal(end.hands[0].result,'Dealer bust')
  assert.equal(t.me.chips,10050)
  assert.throws(()=>t.act('stand'))
  assert.equal(t.me.chips,10050)
})

test('blackjack · natural pays 3:2, dealer natural, mutual natural and ordinary push', () => {
  for (const [deck,net,result] of [
    [[0,8,10,7],75,'Blackjack'],[[8,0,7,10],-50,'Dealer blackjack'],
    [[0,13,10,11],0,'Push'],[[9,12,7,20],0,'Push']]) {
    const t = setup(deck)
    let v = t.act('deal')
    if (v.phase === 'playing') v = t.act('stand')
    assert.equal(v.phase,'settled')
    assert.equal(v.net,net)
    assert.equal(v.hands[0].result,result)
    assert.equal(t.me.chips,10000+net)
  }
})

test('blackjack · aces soften, dealer stands on soft 17, hit past two cards cannot double', () => {
  const t = setup([0,13,4,5,9,1])
  let v = t.act('deal')
  assert(v.hands[0].soft)
  v = t.act('hit')
  assert.equal(v.hands[0].score,16)
  assert.equal(v.double,false)
  assert.throws(()=>t.act('double'))
  v = t.act('hit')
  assert.equal(v.hands[0].score,18)
  v = t.act('stand')
  assert.equal(v.dealer.score,17)
  assert(v.dealer.soft)
  assert.equal(v.net,50)
})

test('blackjack · double, push and bust settle once', () => {
  const t = setup([4,8,5,7,12, 10,9,6,19,21])
  t.act('deal')
  const v = t.act('double')
  assert.equal(v.hands[0].stake,100)
  assert.equal(v.hands[0].score,21)
  assert.equal(v.net,100)
  assert.equal(t.me.chips,10100)
  t.act('deal')
  const lost = t.act('hit')
  assert.equal(lost.hands[0].result,'Bust')
  assert.deepEqual(lost.history,[-50,100])
  assert.equal(t.me.chips,10050)
})

test('blackjack · split once, double after split, separate payouts', () => {
  const t = setup([7,9,20,8,2,10,12])
  t.act('deal')
  let v = t.act('split')
  assert.equal(v.active,0)
  assert.equal(v.split,false)
  assert.throws(()=>t.act('split'))
  v = t.act('double')
  assert.equal(v.active,1)
  assert.equal(v.hands[0].score,21)
  assert.equal(v.dealer.cards[1],null)
  v = t.act('stand')
  assert.deepEqual(v.hands.map(h=>h.delta),[100,-50])
  assert.equal(t.me.chips,10050)
})

test('blackjack · split aces receive one card, no natural premium', () => {
  const t = setup([0,7,13,11,12,10])
  t.act('deal')
  const v = t.act('split')
  assert.equal(v.phase,'settled')
  assert.equal(v.net,100)
  assert.equal(v.hands.length,2)
  assert.equal(t.me.chips,10100)
})

test('blackjack · insufficient funds for deal, split or double never advances the hand', () => {
  const t = setup([1,8,14,9],50)
  assert.throws(()=>t.act('deal',100))
  const v = t.act('deal')
  assert.equal(v.double,false)
  assert.equal(v.split,false)
  assert.throws(()=>t.act('split'))
  assert.throws(()=>t.act('double'))
  assert.equal(t.me.chips,0)
  assert.deepEqual(v,t.view())
})

test('blackjack · peers see activity only, exit releases seat, returning resumes the hand', () => {
  const a = setup([5,8,7,9]), b = setup([6,7,8,1],10000,a)
  const before = a.act('deal')
  assert.deepEqual(b.view().peers,[{name:'Guest',status:'Playing'}])
  b.act('deal')
  assert.equal(a.view().peers.length,1)
  game.leave(b.ctx)
  assert.deepEqual(a.view(),before)
  assert.equal(b.view().phase,'playing')
  assert.equal(b.me.chips,9950)
})

test('blackjack · many rounds maintain bankroll and unique cards', () => {
  const t = setup(null,1e6)
  let balance = t.me.chips
  for(let i=0;i<1200;i++) {
    let v = t.act('deal')
    while(v.phase === 'playing') {
      const h = v.hands[v.active]
      v = t.act(v.split?'split':v.double && h.score===11?'double':h.score<17?'hit':'stand')
    }
    assert.equal(v.phase,'settled')
    const cards = v.dealer.cards.concat(v.hands.flatMap(h=>h.cards))
    assert.equal(new Set(cards).size,cards.length)
    balance += v.hands.reduce((sum,h)=>sum+h.delta,0)
    assert.equal(t.me.chips,balance)
  }
})
