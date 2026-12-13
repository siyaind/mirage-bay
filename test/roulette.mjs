import assert from 'node:assert/strict'
import test from 'node:test'
import roulette, {color,wheel,spots,openMs,spinMs,roundMs} from '../engine/roulette.js'

const start=1_000_000
function table(result=0){
  const me={id:'a',chips:10_000,game:'roulette'}
  const other={id:'b',chips:10_000,game:'roulette'}
  const players=new Map([[me.id,me],[other.id,other]])
  const ctx={room:{},me,players,now:start,calls:0,
    int(n){assert.equal(n,37);this.calls++;return result},
    take(n,p=this.me){
      assert.ok(Number.isSafeInteger(n) && n>0)
      if (n>p.chips) throw Error('Insufficient funds')
      p.chips-=n
    },
    pay(n,p=this.me){
      assert.ok(Number.isSafeInteger(n)&&n>=0);p.chips+=n
    }
  }
  const view=()=>roulette.view(ctx)
  const act=(type,spot,amount=10,round=ctx.room.round)=>roulette.act(ctx,{type,spot,amount,round})
  const tick=ms=>{ctx.now=start+ms;const saved=ctx.me;ctx.me=null;roulette.tick(ctx);ctx.me=saved}
  view()
  return {ctx,me,other,view,act,tick}
}

test('roulette has a single green pocket, traditional colors and all legal wagers',()=>{
  assert.deepEqual(wheel.slice().sort((a,b)=>a-b),Array.from({length:37},(_,i)=>i))
  assert.equal(color(0),'green')
  assert.deepEqual(spots.get('red').numbers,[1,3,5,7,9,12,14,16,18,19,21,23,25,27,30,32,34,36])
  const count={}
  for (const [,bet] of spots){
    count[bet.gross]=(count[bet.gross]||0)+1
    assert.equal(new Set(bet.numbers).size*bet.gross,36)
    assert.ok(bet.numbers.every(n=>wheel.includes(n)))
  }
  assert.deepEqual(count,{2:6,3:6,6:11,9:23,12:14,18:60,36:37})
})
test('all 157 legal bets pay only their covered pockets and include returned chips',()=>{
  for(const [spot,group] of spots) for (const winning of wheel) {
    const {act,me,tick}=table(winning)
    act('bet',spot,25)
    tick(openMs+spinMs)
    assert.equal(me.chips,9975+(group.numbers.includes(winning)?25*group.gross:0),spot+' on '+winning)
  }
})
test('independent private bets share the same spin, even when leaving before settlement',()=>{
  const {ctx,me,other,view,act,tick}=table(12)
  act('bet','red',25)
  act('bet','12',10)
  act('bet','c3',100)
  assert.equal(view().seated,2)
  ctx.me=other
  assert.deepEqual(view().bets,[])
  act('bet','odd',50)
  act('bet','d1',10)
  me.game='slots'
  tick(openMs)
  assert.equal(view().phase,'spin')
  assert.equal(ctx.calls,0)
  assert.deepEqual(view().history,[])
  assert.equal(view().seated,1)
  for (const type of ['clear','undo','bet','repeat']) assert.throws(()=>act(type,'17'))
  tick(openMs+spinMs-1)
  assert.equal(ctx.calls,0)
  assert.equal(me.chips,9865)
  tick(openMs+spinMs)
  assert.equal(ctx.calls,1)
  assert.equal(view().paid,30)
  assert.deepEqual(view().history,[12])
  assert.equal(other.chips,9970)
  assert.equal(me.chips,10575)
  tick(roundMs-1)
  ctx.me=me
  assert.equal(view().paid,710)
  assert.equal(me.chips,10575)
  assert.equal(ctx.calls,1)
  tick(roundMs)
  assert.equal(view().phase,'open')
  assert.equal(view().paid,0)
  assert.deepEqual(view().bets,[])
  assert.equal(view().previous,135)
  assert.throws(()=>act('bet','red',10,start))
  act('repeat')
  assert.equal(me.chips,10440)
  assert.throws(()=>act('repeat'))
  act('undo')
  assert.equal(me.chips,10540)
  act('clear')
  assert.equal(me.chips,10575)
  act('repeat')
  assert.equal(view().bets.length,3)
  tick(10*roundMs)
  assert.equal(ctx.calls,2)
  assert.equal(me.chips,11150)
  assert.equal(view().round,start+10*roundMs)
})
test('malformed and oversize actions have no partial effects',()=>{
  const {act,me,view,ctx}=table()
  for (const a of [null,[],{},true,0,'',{'type':'bet','round':'1000000','amount':10,'spot':'0'}]) assert.throws(()=>roulette.act(ctx,a))
  for (const v of [-1,0,1,1.5,5000,NaN,Infinity,'10',null,{},[10]]) assert.throws(()=>act('bet','black',v))
  for (const v of [0,17,'37','00','2-4','__proto__','1-2-4','2-1',true,{},null,['17']]) assert.throws(()=>act('bet',v))
  for (const type of ['void','undo','clear','repeat']) assert.throws(()=>act(type))
  assert.equal(me.chips,10_000)
  assert.deepEqual(view().bets,[])
  for(let i=0;i<10;i++)act('bet','red',500)
  assert.throws(()=>act('bet','red',10))
  assert.equal(me.chips,5000)
  act('clear')
  for(let i=0;i<60;i++)act('bet','c1',10)
  assert.throws(()=>act('bet','low'))
  assert.equal(me.chips,9400)
  act('clear')
  me.chips=9
  assert.throws(()=>act('bet','red'))
  assert.equal(me.chips,9)
  assert.equal(view().bets.length,0)
})
