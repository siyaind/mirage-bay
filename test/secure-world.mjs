// Run against the production handler locally, or set SECURE_LIVE_URL for a
// guest-only smoke test of a deployed site. No transaction or wallet funding.
import assert from 'node:assert/strict'
import test from 'node:test'
import {randomBytes,createHash} from 'node:crypto'
import {once} from 'node:events'
import {setTimeout as delay} from 'node:timers/promises'
import {Wallet} from 'ethers'
import WebSocket from 'ws'

// Never connect the production handler to a developer's configured database.
async function localApi(){
  const env=process.env
  try{
    process.env={}
    return await import('../api/live.js')
  }finally{process.env=env}
}
const {default:production,liveServer}=await localApi()
const token=()=>randomBytes(32).toString('hex')

async function host(t,server){
  server.listen(0,'127.0.0.1')
  await once(server,'listening')
  t.after(()=>server.close())
  return 'http://127.0.0.1:'+server.address().port
}
async function visitor(t,url){
  const ws=new WebSocket(new URL('/api/live',url.replace(/^http/,'ws')),{origin:new URL(url).origin})
  const frames=[]
  let seq=0,problem
  ws.on('message',bytes=>frames.push(JSON.parse(bytes)))
  ws.on('error',err=>{problem=err})
  t.after(()=>ws.terminate())
  async function wait(check){
    const end=Date.now()+8000
    while(Date.now()<end){
      if(problem)throw problem
      const frame=frames.findLast(check)
      if(frame)return frame
      await delay(10)
    }
    assert.fail('No matching socket frame for '+check)
  }
  const challenge=(await wait(m=>m.kind==='challenge')).challenge
  async function send(kind,extra={}){
    const n=++seq
    ws.send(JSON.stringify({kind,seq:n,...extra}))
    const result=await wait(m=>m.seq===n)
    if(result.me)assertProfile(result)
    return result
  }
  return {send,wait,ws,frames,challenge}
}

function assertProfile(frame){
  assert.equal(frame.kind,'state')
  assert.deepEqual(Object.keys(frame.me).sort(),['avatar','game','id','name','outfit','wallet'])
  assert.equal(frame.view,null)
  for(const key of ['chips','balance','activity','progress','tables'])assert(!(key in frame))
}

test('live entry point shares only movement, profiles, emotes and venue occupancy',async t=>{
  const url=process.env.SECURE_LIVE_URL||await host(t,production)
  const a=await visitor(t,url),b=await visitor(t,url)
  const first=await a.send('hello',{token:token()})
  const other=await b.send('hello',{token:token()})
  assert.equal(first.me.game,'')
  assert.notEqual(first.me.id,other.me.id)
  assert.equal(first.me.wallet,null)
  const pos=[6,1,20,2]
  await a.send('profile',{name:'Mira',avatar:5,chips:99,progress:{level:20}})
  a.ws.send(JSON.stringify({kind:'pos',pos}))
  await a.send('emote',{emote:3})
  for(const id of ['cup','derby','slots','roulette','craps','baccarat','poker','blackjack','']){
    const frame=await a.send('venue',{id})
    assert.equal(frame.error,'')
    assert.equal(frame.me.game,id)
    if(id==='cup'){
      const world=await b.wait(m=>m.people?.some(p=>p.id===first.me.id&&p.game===id&&p.emote===3))
      assert.equal(world.track,null)
      assert.deepEqual(world.people.find(p=>p.id===first.me.id),
        {id:first.me.id,avatar:5,name:'Mira',pos,emote:3,game:id})
    }
  }
  for(const id of ['__proto__','other',null,{},['slots']]){
    const bad=await b.send('venue',{id})
    assert.match(bad.error,/Unknown venue/)
    assert.equal(bad.me.game,'')
  }
  for(const kind of ['join','act','refill','tournament','outfit']){
    const denied=await b.send(kind,{id:'slots'})
    assert.match(denied.error,/encrypted vault/)
    assert.equal(denied.me.game,'')
  }
  for(const frame of [...a.frames,...b.frames])if(frame.kind==='state')assertProfile(frame)
})

test('verified wallet sessions resume with no legacy table and revoke on logout',async t=>{
  const url=await host(t,liveServer(null,{socialOnly:true}))
  const a=await visitor(t,url),wallet=Wallet.createRandom(),address=wallet.address
  const signature=await wallet.signMessage(a.challenge)
  const signed=await a.send('hello',{address,signature})
  assert.equal(signed.me.wallet,address)
  const credentials={address,resume:signed.resume}
  assert.equal(credentials.resume.length,64)
  await a.send('venue',{id:'blackjack'})
  const b=await visitor(t,url)
  const closed=once(a.ws,'close')
  const resumed=await b.send('hello',credentials)
  assert.equal((await closed)[0],4001)
  assert.deepEqual(resumed.me,signed.me)
  await b.send('hello',{token:token()})
  const revoked=await b.send('hello',credentials)
  assert.match(revoked.error,/expired/)
  assert.equal(revoked.me.wallet,null)
})

test('Redis revision retries, restored accounts and old pending rounds never expose or settle play chips',async t=>{
  const guest=token(),id=createHash('sha256').update('guest:'+guest).digest('hex').slice(0,32)
  const legacy={game:'derby',chips:11500,activity:[{game:'slots',amount:1500}],tables:{derby:{pending:true}},club:{contest:6}}
  const profile={id,name:'Ada',avatar:2,outfit:1,wallet:null,pos:[0,0,22,0],left:Date.now()-180000,...legacy}
  const rooms={derby:{race:3,end:1,paid:false,bets:{__pairs:[[id,{stake:500}]]}}}
  const circuit={id:1}
  const cold=new Map([['p:'+id,JSON.stringify(profile)]])
  let data=JSON.stringify({players:{__pairs:[]},rooms,circuit}),revision=1
  const store={
    restore:key=>cold.get('p:'+key),
    publish(expected,next,archived){
      if(expected!==revision)return {ok:false,revision,data}
      if(next){
        data=next
        for(let i=0;i<archived.length;i+=2)cold.set(archived[i],archived[i+1])
        revision++
      }
      return {ok:true,revision}
    },
    close(){}
  }
  const url=await host(t,liveServer(store,{socialOnly:true}))
  const socket=await visitor(t,url)
  const login=await socket.send('hello',{token:guest})
  assert.deepEqual(login.me,{id,name:'Ada',avatar:2,outfit:1,wallet:null,game:''})
  await socket.send('venue',{id:'slots'})
  for(const kind of ['join','act','leave','refill','tournament','outfit','club']){
    const blocked=await socket.send(kind,{id:'slots',outfit:2,action:{type:'spin',stake:100,rev:0}})
    assert.match(blocked.error,/encrypted vault/)
    assert.equal(blocked.me.game,'slots')
  }
  const fresh=await socket.send('hello',{token:token()})
  const saved=JSON.parse(data),accounts=new Map(saved.players.__pairs)
  assert.deepEqual(saved.rooms,rooms)
  assert.deepEqual(saved.circuit,circuit)
  for(const [key,value] of Object.entries(legacy)){
    assert.deepEqual(accounts.get(id)[key],value)
    assert(!(key in accounts.get(fresh.me.id)))
  }
  const restored=await socket.send('hello',{token:guest})
  assert.deepEqual(restored.me,login.me)
  for(const frame of socket.frames)if(frame.kind==='state')assertProfile(frame)
})
