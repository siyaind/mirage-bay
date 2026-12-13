import assert from 'node:assert/strict'
import test from 'node:test'
import slots from '../engine/slots.js'

function machine(chips=1000) {
  return {
    me:{chips},self:{},next:[],
    int(n){assert.equal(n,6);return this.next.shift()},
    take(n){assert.ok(n<=this.me.chips&&n>0);this.me.chips-=n},
    pay(n){assert.ok(Number.isSafeInteger(n)&&n>0);this.me.chips+=n}
  }
}
test('Slots settles all 216 possible lines and advertises their gross returns',()=>{
  let sum=0
  for(let i=0;i<216;i++){
    const ctx=machine()
    const line=[i%6,Math.floor(i/6)%6,Math.floor(i/36)]
    ctx.next=line.slice()
    slots.act(ctx,{type:'spin',rev:0,stake:25})
    const n=new Set(line).size
    const multiplier=n===3?0:n===2?1:[5,8,10,12,20,60][line[0]]
    const payout=25*multiplier
    assert.deepEqual(slots.view(ctx),{rev:1,last:{symbols:line,stake:25,multiplier,payout}})
    assert.equal(ctx.me.chips,975+payout)
    sum+=multiplier
  }
  assert.equal(sum,205)
})
test('Slots rejects bad, repeated or unaffordable requests atomically and supports replay',()=>{
  const ctx=machine(50)
  assert.deepEqual(slots.view(ctx),{rev:0,last:null})
  for(const stake of [0,-10,'10','__proto__',15,NaN,500,25.5,{},null]){
    assert.throws(()=>slots.act(ctx,{type:'spin',rev:0,stake}))
    assert.equal(ctx.me.chips,50)
    assert.equal(ctx.next.length,0)
  }
  assert.throws(()=>slots.act(ctx,null))
  assert.throws(()=>slots.act(ctx,{type:'pay',stake:10,rev:0}))
  ctx.next=[1,1,1,0,1,2]
  const act={type:'spin',rev:0,stake:50}
  slots.act(ctx,act)
  assert.throws(()=>slots.act(ctx,act))
  assert.equal(ctx.me.chips,400)
  slots.act(ctx,{...act,rev:1})
  assert.equal(ctx.me.chips,350)
  assert.equal(slots.view(ctx).rev,2)
})
