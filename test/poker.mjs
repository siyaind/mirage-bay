import test from 'node:test'
import assert from 'node:assert/strict'
import game, { evaluate } from '../engine/poker.js'

function setup() {
  let seed = 141
  const int = n => ((seed = Math.imul(1664525,seed)+1013904223 >>>0)%n)
  const room={}, players=new Map()
  let now=10000
  for (const id of ['A','B','C','D']) players.set(id,{id,name:'Player '+id,game:'poker',chips:10000})
  function ctx(id) {
    const me=players.get(id)||null
    return {room,players,now,int,me,
      take(n,p=me) {assert.ok(p && Number.isInteger(n) && n>0 && p.chips>=n);p.chips-=n},
      pay(n,p=me) {assert.ok(p && Number.isInteger(n) && n>=0);p.chips+=n}
    }
  }
  const view=id=>game.view(ctx(id))
  const act=(id,a)=>game.act(ctx(id),a)
  const join=(id)=>act(id,{type:'join'})
  const who=()=>view('A').options?'A':'B'
  const move=(type,amount,id=who())=>{
    const {hand,rev}=view(id)
    act(id,{hand,rev,type,amount})
  }
  const tick=(ms=1400)=>{now+=ms;game.tick(ctx())}
  return {players,room,view,act,join,move,tick,who,leave:id=>game.leave(ctx(id))}
}

const cards = text=>text.split(' ').map(([v,s])=>'23456789TJQKA'.indexOf(v)+13*'cdhs'.indexOf(s))
test('all hold’em ranks, kickers and wheel',()=>{
  const ranked=['Ac Qs 9d 8d 2d','Ad Ac Qs 8d 2d','Ad Ac Qs Qd 2d','Ad Ac As Qd 2d','Ad 2c 3s 4d 5d','2c 3c 4c Ac Jc','Ac Ad As 4c 4s','Ac Ad As Ah 3d','2s 3s 4s 5s 6s','Tc Jc Qc Kc Ac']
  let low=0
  for (const hand of ranked) {
    const v=evaluate(cards(hand))
    assert.ok(v.score>low);low=v.score
  }
  const best=text=>evaluate(cards(text))
  assert.equal(best('Ac Ad As 5s 5d 5c Jd').label,'Full house')
  assert.equal(best('Ac Ad As 5s 5d 5c Jd').score,best('Ac Ad As 5s 5d').score)
  assert.ok(best('2c 3h 4c 5d 6s').score>best('Ad 2c 3s 4d 5d').score)
  assert.ok(best('2c 2s 4c 4d As').score>best('2c 2s 4c 4d Ks').score)
})

test('live heads up: private cards, betting order, showdown, no duplicate settlement',()=>{
  const {players,view,act,move,join,who,tick,leave}=setup()
  join('A')
  assert.equal(view('A').phase,'waiting')
  assert.equal(view('B').invite.name,'Player A')
  act('B',{type:'join',ticket:view('B').invite.ticket})
  assert.equal(view('A').pot,30)
  assert.deepEqual(view('A').rival.cards,[])
  assert.deepEqual(view('B').rival.cards,[])
  assert.equal(view('C').phase,'lobby')
  assert.equal('deck' in view('A'),false)
  const first=who(),other=first==='A'?'B':'A'
  assert.equal(view(first).button,true)
  assert.throws(()=>move('check'))
  assert.throws(()=>move('raise',39))
  assert.throws(()=>move('raise',501))
  assert.throws(()=>move('raise',400,other))
  const before=view(first)
  move('call')
  assert.equal(who(),other)
  assert.equal(view(other).options.due,0)
  assert.throws(()=>act(other,{type:'check',hand:before.hand,rev:before.rev}))
  move('check')
  assert.equal(view(other).street,'Flop')
  assert.equal(who(),other)
  move('raise',75)
  assert.equal(view(first).options.minTo,130)
  move('call')
  assert.equal(view(first).board.length,4)
  move('check'); move('check')
  assert.equal(view(first).board.length,5)
  assert.deepEqual(view('A').rival.cards,[])
  move('check'); move('check')
  assert.equal(view('A').phase,'done')
  assert.deepEqual(view('A').rival.cards,view('B').my)
  assert.equal(view('A').outcome.net,-view('B').outcome.net)
  assert.equal(new Set([...view('A').my,...view('B').my,...view('A').board]).size,9)
  assert.throws(()=>move('call'))
  tick();leave('A');leave('B');tick()
  assert.equal(players.get('A').chips+players.get('B').chips,20000)
})

test('equal effective stacks, all-in runout and split pot',()=>{
  const {view,players,room,join,move}=setup()
  players.get('B').chips=101
  join('A');join('B')
  assert.equal(view('A').cap,101)
  const t=room.tables[0]
  t.deck=cards('Tc Jc Qc Kc Ac')
  t.seats[0].cards=cards('2s 2d')
  t.seats[1].cards=cards('3s 3d')
  move('raise',90);move('raise',101)
  assert.throws(()=>move('raise',102))
  move('call')
  assert.equal(view('A').outcome.winner,'split')
  assert.equal(view('B').outcome.best,'Royal flush')
  assert.equal(players.get('B').chips,101)
  assert.equal(players.get('A').chips,10000)
})

test('queue cancellation, expiry, fold, timeout and clean disconnect',()=>{
  const {players,view,act,move,join,who,tick,leave}=setup()
  join('A')
  act('A',{type:'cancel'})
  assert.equal(view('B').invite,null)
  join('A');tick(90000)
  assert.equal(view('A').phase,'lobby')
  join('A');join('B');move('fold')
  assert.deepEqual(view('B').rival.cards,[])
  assert.equal(view('B').outcome.reason,'fold')
  join('A');join('B');move('raise',100)
  const timed=who();tick(36000)
  assert.equal(view(timed).outcome.reason,'timeout')
  assert.equal(view(timed).outcome.winner,'rival')
  join('A');join('B');join('C');join('D')
  assert.equal(view('D').rival.name,'Player C')
  leave('B')
  assert.equal(view('A').outcome.reason,'left')
  assert.equal(view('A').outcome.winner,'you')
  assert.equal(view('B').phase,'lobby')
  assert.equal(view('D').phase,'hand')
  leave('A');leave('C');leave('D')
  assert.equal([...players.values()].reduce((sum,p)=>sum+p.chips,0),40000)
})

test('bot can play successive hands on server ticks',()=>{
  const {view,act,move,tick,players}=setup()
  for(let i=0;i<4;i++){
    const initial=players.get('A').chips
    act('A',{type:'bot'})
    let n=0
    while(view('A').phase==='hand'){
      assert.ok(n++<40)
      const v=view('A')
      assert.equal(v.rival.bot,true)
      if(!v.options) tick()
      else move(v.options.due?'call':'check')
    }
    const v=view('A')
    assert.equal(players.get('A').chips, initial+v.outcome.net)
  }
})

