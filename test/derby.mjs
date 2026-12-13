import { test } from 'node:test'
import assert from 'node:assert/strict'
import derby from '../engine/derby.js'
import {runState} from '../src/derby.js'

function setup(random = () => 0) {
  const players=new Map(['a','b','c','d','s'].map(id=>[id,{id,game:'derby',chips:10000}]))
  const ctx={now:0,int:random,me:players.get('a'),room:{},players,
    take(n,p=this.me) {assert.ok(Number.isSafeInteger(n)&&n>0);if(n>p.chips)throw Error('Balance');p.chips-=n},
    pay(n,p=this.me) {assert.ok(Number.isSafeInteger(n)&&n>=0);p.chips+=n}}
  derby.tick(ctx)
  return ctx
}
const bet=(horse=0,stake=50,race=1)=>({type:'bet',horse,stake,race})
const cancel={type:'cancel',race:1}

test('derby validates ticket type, account, horse, stake and race before debiting',()=>{
  const ctx=setup()
  for(const bad of [undefined,{},null,cancel,{...bet(),type:'fake'},bet('0'),bet(.5),bet(-1),bet(4),bet(2,0),bet(0,0.01),bet(1,'50'),bet(1,10000),bet(1,100,2)]) {
    assert.throws(()=>derby.act(ctx,bad))
  }
  assert.equal(ctx.me.chips,10000)
  assert.equal(derby.view(ctx).ticket,null)
  ctx.me.chips=9
  assert.throws(()=>derby.act(ctx,bet(3,10)),/Balance/)
  assert.equal(derby.view(ctx).ticket,null)
  assert.equal(ctx.me.chips,9)
})

test('derby keeps tickets private and shares only the track with other players',()=>{
  const ctx=setup()
  const publicBefore=derby.world(ctx)
  derby.act(ctx,bet(2,100))
  assert.equal(derby.view(ctx).ticket.stake,100)
  assert.equal(ctx.me.chips,9900)
  assert.deepEqual(derby.world({...ctx,me:null}),publicBefore)
  assert.throws(()=>derby.act(ctx,bet(0,500)))
  ctx.me=ctx.players.get('b')
  const peer=derby.view(ctx)
  assert.deepEqual(peer.track,publicBefore)
  assert.equal(peer.ticket,null)
  assert.equal(peer.result,null)
  assert.equal(peer.receipt,null)
  assert.equal(ctx.room.result,null)
  assert.throws(()=>derby.act(ctx,cancel))
  ctx.me=ctx.players.get('a')
  derby.act(ctx,cancel)
  assert.throws(()=>derby.act(ctx,cancel))
  assert.equal(ctx.me.chips,10000)
})

test('derby locks and pays exactly once, including after leaving the table',()=>{
  const ctx=setup()
  const {track}=derby.view(ctx)
  ctx.now=track.close-1
  derby.act(ctx,bet())
  ctx.me=ctx.players.get('b')
  derby.act(ctx,bet(3,25))
  ctx.now=track.close
  assert.throws(()=>derby.act(ctx,cancel))
  assert.throws(()=>derby.act({...ctx,me:ctx.players.get('s')},bet()))
  ctx.players.get('a').game=''
  ctx.now=track.end-1
  assert.equal(derby.view(ctx).result,null)
  assert.equal(ctx.players.get('a').chips,9950)
  ctx.now=track.end
  for(let i=0;i<25;i++)derby.tick({...ctx,me:null})
  assert.equal(ctx.players.get('a').chips,9950+160)
  assert.equal(ctx.players.get('b').chips,9975)
  assert.deepEqual(derby.view(ctx).result,[0,1,2,3])
  assert.equal(derby.view(ctx).receipt.paid,0)
  ctx.me=ctx.players.get('a')
  assert.equal(derby.view(ctx).ticket.paid,160)
  ctx.now=track.next
  const next=derby.view(ctx)
  assert.equal(next.ticket,null)
  assert.equal(next.track.race,2)
  assert.deepEqual(next.form,[[1],[2],[3],[4]])
  assert.equal(next.receipt.paid,160)
  assert.throws(()=>derby.act(ctx,bet()))
  derby.act(ctx,bet(3,10,2))
  assert.equal(ctx.me.chips,10100)
})

test('derby settles an expired race after a long server pause and starts a fresh round',()=>{
  const ctx=setup()
  derby.act(ctx,bet(0,10))
  ctx.now=24*3600*1000
  derby.tick({...ctx,me:null})
  const {track,receipt}=derby.view(ctx)
  assert.equal(receipt.paid,32)
  assert.equal(ctx.me.chips,10022)
  assert.equal(track.close,ctx.now+32000)
  assert.equal(track.race,2)
})

test('derby client curve and server agree on every finish across all lanes',()=>{
  let seed=587
  const draw=n=>Math.floor((seed=seed*16807%2147483647)/2147483647*n)
  const ctx=setup(draw)
  const wins=[0,0,0,0]
  for(let lap=0;lap<64;lap++){
    const track=derby.world(ctx)
    const bettors=['a','b','c','d'].map(id=>ctx.players.get(id))
    const prior=bettors.map(p=>p.chips)
    const odds=derby.view(ctx).odds
    bettors.forEach((p,i)=>derby.act({...ctx,me:p},bet(i,25,track.race)))
    ctx.now=track.end
    const view=derby.view(ctx), winner=view.result[0]
    wins[winner]++
    const order=bettors.map((p,i)=>{
      const trajectory=runState(view.track,track.start+21300,i)
      const goal=track.start+21300-10.25*view.track.keys.at(-1)[i]
      const end=runState(view.track,goal,i)
      assert.ok(Math.abs(end.x-4.43)<.005)
      assert.ok(Math.abs(end.z-(-13.74+1.12*i))<.01)
      assert.equal(p.chips,prior[i]-25+(i===winner?Math.floor(25*odds[i]/10):0))
      return {lane:i,distance:trajectory.fraction}
    })
    assert.deepEqual(order.sort((a,b)=>b.distance-a.distance).map(o=>o.lane),view.result)
    ctx.now=track.next
    const next=derby.world(ctx)
    for(let i=0;i<4;i++){
      const a=runState(view.track,ctx.now-1,i),b=runState(next,ctx.now,i)
      assert.ok(Math.hypot(b.x-a.x,b.z-a.z)<.01,'smooth transition to the next round')
    }
  }
  assert.ok(wins.every(n=>n>0))
})

test('derby sends no final margins or result before the line, even to bettors',()=>{
  const ctx=setup()
  derby.act(ctx,bet())
  const {track}=derby.view(ctx)
  for(let i=0;i<21300;i+=100) {
    ctx.now=track.start+i
    const view=derby.view(ctx)
    assert.ok(view.track.keys.length<=8)
    assert.equal(view.result,null)
    assert.equal(view.ticket.paid,undefined)
    assert.ok(!('goal' in view.track))
    if(i<19500)assert.equal(ctx.room.result,null)
  }
})
