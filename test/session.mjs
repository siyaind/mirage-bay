import test from 'node:test'
import assert from 'node:assert/strict'
import {setImmediate as flush} from 'node:timers/promises'
import {session} from '../src/session.js'

const address='0x'+'b'.repeat(40)
const resumeKey='mirage:resume'

// A fake wallet and transport exercise the actual browser session without
// prompts, network traffic, wallet keys or real signatures.
function setup(t){
  t.mock.timers.enable({apis:['Date','setTimeout','setInterval'],now:500})
  const sockets=[],storage=new Map(),window=new EventTarget()
  class Socket{
    readyState=1
    sent=[]
    constructor(){sockets.push(this)}
    send(text){this.sent.push(JSON.parse(text))}
    emit(data){this.onmessage({data:JSON.stringify(data)})}
    close(){this.readyState=3;this.onclose({code:1006})}
    last(){return this.sent.findLast(m=>m.kind==='hello')}
    reply(wallet=null,extra={}){this.emit({kind:'state',seq:this.last().seq,me:{wallet},...extra})}
    get signed(){return this.sent.filter(m=>m.signature)}
  }
  const store={getItem:k=>storage.get(k),setItem:(k,v)=>storage.set(k,v),removeItem:k=>storage.delete(k)}
  for(const [key,value] of Object.entries({WebSocket:Socket,window,location:new URL('https://game.test/'),
      sessionStorage:store,localStorage:store})){
    const before=Object.getOwnPropertyDescriptor(globalThis,key)
    Object.defineProperty(globalThis,key,{value,configurable:true})
    t.after(()=>{if(before)Object.defineProperty(globalThis,key,before);else delete globalThis[key]})
  }
  const net=session({online(){},state(){},warn(){}})
  const first=sockets[0]
  first.emit({kind:'challenge',challenge:'first'})
  first.reply()
  function reconnect(){
    sockets.at(-1).close()
    t.mock.timers.tick(750)
    const socket=sockets.at(-1)
    socket.emit({kind:'challenge',challenge:'next'})
    return socket
  }
  function wallet(){
    const calls=[]
    let accept
    const promise=new Promise(resolve=>{accept=resolve})
    const pair={address,provider:{request(data){calls.push(data);return promise}}}
    return {pair,accept,calls}
  }
  async function sign(socket=first,ttl=60000){
    const w=wallet(),pending=net.login(w.pair)
    w.accept('signed')
    await flush()
    assert.equal(socket.signed.length,1)
    socket.reply(address,{challenge:'rotated',resume:'ticket',sessionExpires:Date.now()+ttl})
    assert.equal(await pending,w.pair)
    return w.pair
  }
  return {net,sockets,first,reconnect,storage,wallet,sign,window}
}

test('a signature cannot follow the player onto a reconnected socket',async t=>{
  const {net,first,reconnect,wallet,sign}=setup(t)
  const w=wallet()
  const failed=assert.rejects(net.login(w.pair),/connection changed/)
  assert.deepEqual(w.calls,[{method:'personal_sign',params:['0x'+Buffer.from('first').toString('hex'),address]}])
  const next=reconnect()
  next.reply()
  await failed
  const pair=await sign(next)
  w.accept('late')
  await flush()
  assert.equal(net.wallet,pair)
  assert.equal(first.signed.length,0)
  assert.deepEqual(next.signed.map(m=>m.signature),['signed'])
})

test('a rotated challenge invalidates an unanswered signature on the same socket',async t=>{
  const {net,first,wallet}=setup(t)
  const w=wallet()
  const failed=assert.rejects(net.login(w.pair),/connection changed/)
  first.reply(null,{challenge:'replaced'})
  w.accept('stale')
  await failed
  assert.equal(first.signed.length,0)
})

test('a hung prompt times out once and late acceptance cannot replace a fresh session',async t=>{
  const {net,first,wallet,sign}=setup(t)
  const w=wallet()
  const failed=assert.rejects(net.login(w.pair),/signature timed out/)
  t.mock.timers.tick(89999)
  await assert.rejects(net.login(w.pair),/open wallet request/)
  t.mock.timers.tick(1)
  await failed
  const pair=await sign()
  w.accept('late')
  await flush()
  assert.equal(net.wallet,pair)
  assert.equal(w.calls.length,1)
  assert.deepEqual(first.signed.map(m=>m.signature),['signed'])
})

test('an interrupted resume can reconnect but an explicitly rejected resume returns to guest',async t=>{
  const {net,sign,reconnect,storage,sockets}=setup(t)
  const pair=await sign()
  const retry=reconnect()
  assert.equal(retry.last().resume,'ticket')
  assert.equal(net.wallet,null)
  retry.close()
  await flush()
  assert(storage.has(resumeKey))
  t.mock.timers.tick(1200)
  const restored=sockets.at(-1)
  restored.emit({kind:'challenge',challenge:'resume'})
  assert.equal(restored.last().resume,'ticket')
  restored.reply(address)
  assert.equal(net.wallet,pair)
  const refused=reconnect()
  refused.emit({kind:'error',seq:refused.last().seq,error:'Expired'})
  await flush()
  assert(refused.last().token)
  refused.reply()
  assert.equal(net.wallet,null)
  assert(!storage.has(resumeKey))
})

test('an expired session clears the old wallet before joining as guest',async t=>{
  const {net,first,reconnect,sign,storage}=setup(t)
  await sign(first,100)
  const socket=reconnect()
  assert(socket.last().token)
  socket.reply()
  assert(!storage.has(resumeKey))
  assert.equal(net.wallet,null)
})
