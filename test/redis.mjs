// The always-on test checks auth, seat isolation, and wire behavior. To test
// two independent Vercel instances, set MIRAGE_TEST_REDIS_URL to a local Redis.
import test from 'node:test'
import assert from 'node:assert/strict'
import {Wallet} from 'ethers'
import {createServer} from 'node:http'
import {randomBytes} from 'node:crypto'
import {once} from 'node:events'
import WebSocket from 'ws'
import Redis from 'ioredis'
import {liveServer} from '../api/live.js'
import {redisStore} from '../engine/redis.js'

const delay=ms=>new Promise(resolve=>setTimeout(resolve,ms))
const token=()=>randomBytes(32).toString('hex')
let seq=0
async function listen(server){
  server.listen(0,'127.0.0.1')
  await once(server,'listening')
  return '127.0.0.1:'+server.address().port
}
async function join(t,host){
  const messages=[]
  const ws=new WebSocket('ws://'+host+'/api/live')
  ws.on('message',raw=>messages.push(JSON.parse(raw)))
  t.after(()=>ws.terminate())
  async function expect(fn,timeout=5200){
    const stop=Date.now()+timeout
    do{
      const found=messages.findLast(fn)
      if(found)return found
      await delay(10)
    }while(Date.now()<stop)
    assert.fail('Missing frame '+fn+'; received '+messages.map(x=>x.kind+':'+(x.error||x.seq||'')).join(','))
  }
  function send(kind,extra={}){
    const n=++seq
    ws.send(JSON.stringify({kind,seq:n,...extra}))
    return expect(x=>x.seq===n)
  }
  const challenge=await expect(x=>x.kind==='challenge')
  return {send,expect,challenge:challenge.challenge,messages,ws}
}
const pokerSeats=async(t,a,b)=>{
  const anna=await join(t,a),bob=await join(t,b)
  const [alice,bill]=await Promise.all([anna.send('hello',{token:token()}),bob.send('hello',{token:token()})])
  assert.equal(alice.me.chips,10000)
  assert.notEqual(alice.me.id,bill.me.id)
  await Promise.all([anna.send('join',{id:'poker'}),bob.send('join',{id:'poker'})])
  const action=(seat,type)=>seat.send('act',{id:'poker',action:{type}})
  await Promise.all([action(anna,'join'),action(bob,'join')])
  const [x,y]=await Promise.all([anna,bob].map(p=>p.expect(a=>a.view?.phase==='hand')))
  assert.equal(x.view.hand,y.view.hand)
  assert.equal(x.me.chips+y.me.chips+x.view.pot,20000)
  assert.equal(new Set([...x.view.my,...y.view.my]).size,4)
  assert.deepEqual(x.view.rival.cards,[])
  assert.deepEqual(y.view.rival.cards,[])
  assert(!Object.hasOwn(y.view,'deck'))
  const p=await anna.expect(m=>m.kind==='world'&&m.people.some(i=>i.id===bill.me.id))
  const q=await bob.expect(m=>m.kind==='world'&&m.people.some(i=>i.id===alice.me.id))
  assert.equal(p.track.race,q.track.race)
  for(const s of q.people)assert.deepEqual(Object.keys(s).sort(),['avatar','emote','game','id','name','pos'])
  anna.ws.send(JSON.stringify({kind:'pos',pos:[7,1,13,0]}))
  await bob.expect(m=>m.people?.some(i=>i.id===alice.me.id&&i.pos[0]===7))
  const [current,hand]=x.view.options?[anna,x.view]:[bob,y.view]
  const wager={id:'poker',action:{type:'fold',rev:hand.rev,hand:hand.hand}}
  const [first,stale]=await Promise.all([current.send('act',wager),current.send('act',wager)])
  assert.equal(first.view.phase,'done')
  assert(stale.error)
  const [left,right]=await Promise.all([anna,bob].map(p=>p.expect(a=>a.view?.phase==='done')))
  assert.equal(left.me.chips+right.me.chips,20000)
}
test('memory endpoint handles signed sessions, revocation, reconnects and hidden cards',async t=>{
  const server=liveServer(null)
  const host=await listen(server)
  t.after(()=>server.close())
  const health=await fetch('http://'+host+'/api/live')
  assert.equal((await health.json()).storage,'memory')
  const one=await join(t,host)
  const guest=await one.send('hello',{token:token()})
  const wallet=Wallet.createRandom()
  const signature=await wallet.signMessage(guest.challenge)
  const signed=await one.send('hello',{signature,address:wallet.address})
  assert.equal(signed.me.wallet,wallet.address)
  assert.equal(signed.resume.length,64)
  const next=await join(t,host)
  const moved=once(one.ws,'close')
  const credentials={address:wallet.address,resume:signed.resume}
  const result=await next.send('hello',credentials)
  assert.equal(result.me.id,signed.me.id)
  assert.equal((await moved)[0],4001)
  await next.send('hello',{token:token()})
  const third=await join(t,host)
  assert.match((await third.send('hello',credentials)).error,/expired/)
  await pokerSeats(t,host,host)
})

const url=process.env.MIRAGE_TEST_REDIS_URL
test('two live servers share Redis through TCP and REST, and settle simultaneous poker actions once',{skip:!url},async t=>{
  assert(['127.0.0.1','localhost','[::1]'].includes(new URL(url).hostname))
  const key='mirage:test:'+token()
  const db=new Redis(url)
  const api=createServer(async(req,res)=>{
    let body=''
    for await(const data of req)body+=data
    assert.equal(req.headers.authorization,'Bearer local-test')
    const args=JSON.parse(body)
    assert(['HGET','EVAL','PING'].includes(args[0]))
    const result=await db.call(...args)
    await delay(16)
    res.end(JSON.stringify({result}))
  })
  const rest=await listen(api)
  const backend=[{REDIS_URL:url},{KV_REST_API_URL:'http://'+rest,KV_REST_API_TOKEN:'local-test'}]
  const servers=backend.map(env=>liveServer(redisStore(env,key)))
  const [a,b]=await Promise.all(servers.map(listen))
  t.after(async()=>{
    for(const server of servers)server.close()
    await delay(150)
    api.close();await db.del(key);db.disconnect()
  })
  for(const host of [a,b]){
    const health=await fetch('http://'+host+'/api/live')
    assert.equal((await health.json()).storage,'redis')
  }
  await pokerSeats(t,a,b)
  const seat=await join(t,b)
  const credentials={token:token()}
  const guest=await seat.send('hello',credentials)
  await seat.send('join',{id:'slots'})
  const spin=await seat.send('act',{id:'slots',action:{type:'spin',stake:100,rev:0}})
  const evicted=once(seat.ws,'close')
  const newSeat=await join(t,a)
  const player=await newSeat.send('hello',credentials)
  assert.equal(player.me.id,guest.me.id)
  assert.equal(player.me.chips,spin.me.chips)
  assert.equal(player.view.rev,1)
  assert.equal((await evicted)[0],4001)
  const duplicate=await newSeat.send('act',{id:'slots',action:{type:'spin',stake:100,rev:0}})
  assert(duplicate.error)
  assert.equal(duplicate.me.chips,spin.me.chips)
  assert.equal(duplicate.me.progress.played,1)
  assert.match((await newSeat.send('outfit',{outfit:1})).error,/locked/)
  await newSeat.send('join',{id:'baccarat'})
  const dealt=await newSeat.send('act',{id:'baccarat',action:{type:'deal',side:'player',stake:10,rev:0}})
  assert.equal(dealt.me.progress.level,2)
  const changed=await newSeat.send('outfit',{outfit:1})
  assert.equal(changed.me.outfit,1)
  const observer=await join(t,b)
  await observer.send('hello',{token:token()})
  const remote=await observer.expect(m=>m.people?.some(p=>p.id===guest.me.id&&p.outfit===1))
  const visible=remote.people.find(p=>p.id===guest.me.id)
  assert.deepEqual(Object.keys(visible).sort(),['avatar','emote','game','id','name','outfit','pos'])
  const returning=await join(t,b)
  const restored=await returning.send('hello',credentials)
  assert.equal(restored.me.outfit,1)
  assert.equal(restored.me.progress.xp,dealt.me.progress.xp)
})
