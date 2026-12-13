import {randomInt,randomBytes,createHash,timingSafeEqual} from 'node:crypto'
import {verifyMessage,getAddress} from 'ethers'
import {existsSync, readFileSync, writeFileSync, renameSync} from 'node:fs'
import blackjack from './blackjack.js'
import poker from './poker.js'
import slots from './slots.js'
import roulette,{openMs,spinMs} from './roulette.js'
import baccarat from './baccarat.js'
import craps from './craps.js'
import derby from './derby.js'
import {advanceCircuit,afterPlay,clubAction,clubView,tournamentTick,interval} from './progression.js'

const games={blackjack,poker,slots,roulette,baccarat,craps,derby}
const venues=new Set(['','derby','slots','roulette','craps','baccarat','poker','blackjack','cup'])
const coordinate=(v,min,max)=>Math.max(min,Math.min(max,Number.isFinite(v)?v:0))
const hash=s=>createHash('sha256').update(s).digest('hex')
const saveMaps=(k,v)=>v instanceof Map?{__pairs:[...v]}:v instanceof Set?{__set:[...v]}:v
const loadMaps=(k,v)=>v?.__pairs?new Map(v.__pairs):v?.__set?new Set(v.__set):v
const encode=state=>JSON.stringify(state,saveMaps)
const decode=data=>data?JSON.parse(data,loadMaps):{players:new Map(),rooms:Object.fromEntries(Object.keys(games).map(k=>[k,{}]))}
const challenge=origin=>'Sign in to Mirage Bay at '+origin+'\nThis connects your player profile. No transaction or token approval.\nNonce '+randomBytes(18).toString('hex')
const expired='Your wallet session expired. Please sign in again.'
const hour=3600000
const hexToken=v=>typeof v==='string'&&/^[a-f0-9]{64}$/.test(v)

function identity(s,a,now){
 let wallet=null,secret=null,resume=null
 if(a.signature){
   if(now-s.issued>24*hour||s.signed)throw Error(expired)
   wallet=verifyMessage(s.challenge,a.signature)
   if(wallet.toLowerCase()!==a.address?.toLowerCase())throw Error(expired)
   s.signed=true
   secret=randomBytes(32).toString('hex')
 }else if(a.resume){
   if(!hexToken(a.resume))throw Error(expired)
   wallet=getAddress(a.address);resume=hash(a.resume)
 }else if(!hexToken(a.token))throw Error('Create a new guest session.')
 return {id:hash(wallet?'wallet:'+wallet:'guest:'+a.token).slice(0,32),wallet,secret,resume}
}

function enter(players,s,auth,now,socialOnly){
 const {id,wallet,secret,resume}=auth
 const p=players.get(id)||{id,name:'Guest '+id.slice(0,4).toUpperCase(),wallet,avatar:0,pos:[0,0,21.5,3.14]}
 if(resume&&(!p.session||p.expires<=now||!timingSafeEqual(Buffer.from(p.session),Buffer.from(resume))))throw Error(expired)
 if(secret){
   p.session=hash(secret)
   p.expires=now+24*hour
 }
 if(!players.has(id)&&players.size>=20000)throw Error('The resort is full.')
 if(socialOnly)p.venue=''
 else {
   p.game??='';p.chips??=10000;p.activity??=[];p.tables??={}
 }
 p.sid=s.sid;p.left=0;p.seen=now
 players.set(id,p)
 return p
}

// Each transaction runs in a private copy until it wins the shared revision.
// Sockets, credentials and generated bearer tokens never go into the state.
function transaction(state,peers,events,now,distributed,socialOnly){
 const {players,rooms}=state
 const ranking={}
 const assignments=new Map(), replies=[], archived=[]
 const context=(me,id=me.game)=>{
   const record=(amount,player,credit)=>{
     if(!player||!Number.isSafeInteger(amount)||amount<0||(!credit&&(!amount||player.chips<amount)))throw Error('Not enough chips for that play.')
     player.chips+=credit?amount:-amount
     player.activity.unshift({game:id,amount:credit?amount:-amount,at:now})
     player.activity.length=Math.min(15,player.activity.length)
   }
   return {players,me,self:me?(me.tables[id]??={}):null,room:rooms[id],now,int:randomInt,
     take:(n,p=me)=>record(n,p,false),pay:(n,p=me)=>record(n,p,true)}
 }
 const exit=p=>{
   if(socialOnly){p.venue='';return}
   if(p?.game){games[p.game].leave?.(context(p));p.game=''}
 }
 const drop=p=>{if(p){p.left=now;p.sid=null}}
 const snapshot=p=>{
   // Only public profile fields and the owner's verified address may leave
   // the social server, including on errors or restoration of a legacy row.
   if(socialOnly)return {me:{id:p.id,name:p.name,avatar:p.avatar,outfit:p.outfit||0,wallet:p.wallet,game:p.venue},view:null}
   const view=p.game?games[p.game].view(context(p)):null
   const me={id:p.id,name:p.name,chips:p.chips,game:p.game,avatar:p.avatar,activity:p.activity,wallet:p.wallet,
     outfit:p.outfit||0,progress:clubView(state,p,ranking)}
   return {me,view}
 }
 const lookup=s=>{
   const p=players.get(assignments.get(s)||s.id)
   if(p?.sid===s.sid)return p
 }

 for(const p of players.values()){
   if(!p.left&&now-p.seen>40000){p.left=p.seen+40000;p.sid=null}
 }
 // Ticks, views and exits can all settle pending wagers. Keep the old
 // simulator entirely dormant in the live world, even after a restart.
 if(!socialOnly){
   const deadline=state.circuit&&(state.circuit.id+1)*interval
   if(deadline&&deadline<=now){
     tournamentTick(state,()=>{
       if(rooms.roulette.round+openMs+spinMs<deadline)roulette.tick(context(null,'roulette'))
       if(rooms.derby.end<deadline)derby.tick(context(null,'derby'))
     })
   }
   advanceCircuit(state,now)
   tournamentTick(state,()=>{
     for(const [key,game] of Object.entries(games))game.tick?.(context(null,key))
   })
   for(const p of players.values())if(p.left&&p.game&&now-p.left>45000)exit(p)
 }

 for(const {s,a,auth,closed} of events){
   const seq=Number.isSafeInteger(a?.seq)?a.seq:0
   let p=lookup(s)
   if(closed){drop(p);continue}
   try{
     if(auth){
       const next=enter(players,s,auth,now,socialOnly)
       if(p&&p!==next){exit(p);drop(p);delete p.session;delete p.expires}
       p=next;assignments.set(s,p.id)
     }else if(!p)continue
     else if(a.kind==='profile'){
       if(typeof a.name==='string')p.name=a.name.normalize('NFKC').replace(/[^\p{L}\p{N} _.-]/gu,'').trim().slice(0,16)||p.name
       if(Number.isInteger(a.avatar)&&a.avatar>=0&&a.avatar<9)p.avatar=a.avatar
     }else if(a.kind==='emote'){
       if([1,2,3,4].includes(a.emote)){p.emote=a.emote;p.until=now+3200}
     }else if(socialOnly){
       if(a.kind!=='venue')throw Error('Use the encrypted vault to play. This room only shares presence.')
       if(!venues.has(a.id))throw Error('Unknown venue.')
       p.venue=a.id
     }else if(a.kind==='tournament'||a.kind==='outfit')clubAction(state,p,a,now)
     else if(a.kind==='join'){
       if(typeof a.id!=='string'||!Object.hasOwn(games,a.id))throw Error('Unknown table.')
       if(p.game!==a.id){exit(p);p.game=a.id}
     }else if(a.kind==='leave')exit(p)
     else if(a.kind==='refill'){
       if(p.chips>=100)throw Error('Free refills unlock below 100 chips.')
       context(p,'refill').pay(10000-p.chips)
     }else if(a.kind==='act'){
       if(!p.game||a.id!==p.game)throw Error('Reopen your table first.')
       games[p.game].act(context(p),a.action)
       afterPlay(state,p,a.action)
     }else continue
     ranking.entries=null
     const token=auth?.secret?{resume:auth.secret,sessionExpires:p.expires}:{}
     replies.push({s,seq,id:p.id,body:{...snapshot(p),...token}})
   }catch(e){
     const error=e instanceof TypeError||e instanceof SyntaxError?'Invalid request.':String(e.message).slice(0,108)
     replies.push({s,seq,error,id:p?.id,body:p?snapshot(p):null})
   }
 }
 for(const p of players.values()){
   if(distributed&&p.left&&now-p.left>120000&&(socialOnly||(!p.game&&!p.club?.contest))){
     archived.push('p:'+p.id,encode(p));players.delete(p.id)
   }
 }
 const local=[]
 for(const s of peers){
   const p=lookup(s)
   if(!p)continue
   if(now-p.seen>12500)p.seen=now
   if(s.pos)p.pos=s.pos
   local.push({s,p,body:snapshot(p)})
 }
 const track=socialOnly?null:derby.world(context(null,'derby'))
 return {assignments,replies,local,archived,track}
}

export function resort(file,store=null,{socialOnly=false}={}){
 let world=decode(file&&existsSync(file)?readFileSync(file,'utf8'):null)
 const peers=new Set(),pending=[]
 let lastSave=0,version='-',data='',timer=null,busy=false,stopped=false
 let lastPeople='',lastUpdate=0,lastGame=0,track=null,lastLive=0
 if(!store)for(const p of world.players.values()){p.left=Date.now();p.sid=null}
 const save=()=>{
   if(file){
     lastSave=Date.now()
     const next=encode(world)
     if(next===data)return
     writeFileSync(file+'.tmp',next,{mode:0o600})
     renameSync(file+'.tmp',file);data=next
   }
 }
 const live=()=>[...world.players.values()].filter(p=>!p.left)
 function transmit(s,msg){
   if(!peers.has(s))return
   try{s.send(typeof msg==='string'?msg:JSON.stringify(msg))}
   catch{disconnect(s)}
 }
 function inform(s,body,seq=0,error=''){
   if(!body)return transmit(s,{kind:'error',seq,error})
   const key=JSON.stringify([body.me,body.view])
   if(seq||error||s.last!==key||body.resume){
     s.last=key
     transmit(s,{kind:'state',seq,...body,error,now:Date.now()})
   }
 }
 function roster(force=false){
   if(!socialOnly&&!track)return
   const now=Date.now()
   const positions=new Map([...peers].filter(s=>s.id&&s.pos).map(s=>[s.sid,s.pos]))
   const people=live().map(p=>({id:p.id,name:p.name,avatar:p.avatar,...(p.outfit?{outfit:p.outfit}:{}),game:socialOnly?p.venue||'':p.game,pos:positions.get(p.sid)||p.pos,emote:p.until>now?p.emote:0}))
   const key=JSON.stringify([people,track])
   if(force||key!==lastPeople||now-lastUpdate>=1000){
     const msg=JSON.stringify({kind:'world',now,people,track})
     for(const s of peers)if(s.id)transmit(s,msg)
     lastPeople=key;lastUpdate=now
   }
 }
 function commit(next,result){
   world=next;track=result.track
   for(const [s,id] of result.assignments){
     s.id=id;s.last=''
     if(s.signed){s.signed=false;s.issued=Date.now();s.challenge=challenge(s.origin)}
   }
   for(const s of peers)if(s.id&&world.players.get(s.id)?.sid!==s.sid){
     peers.delete(s);s.close(4001,'Connected elsewhere')
   }
   for(const {s,id,body,seq,error} of result.replies){
     if(body&&result.assignments.has(s))body.challenge=s.challenge
     if(!id||id===s.id)inform(s,body,seq,error)
   }
   for(const {s,body} of result.local)inform(s,body)
   roster(result.assignments.size>0)
 }
 function runLocal(){
   const events=pending.splice(0)
   const result=transaction(world,peers,events,Date.now(),false,socialOnly)
   if(events.length||Date.now()-lastSave>1800)save()
   commit(world,result)
 }
 async function runShared(){
   if(busy||stopped)return
   busy=true
   const events=pending.splice(0)
   const connected=[...peers]
   try{
     for(let i=0;i<24;i++){
       if(stopped)return
       const next=decode(data)
       for(const {auth} of events){
         if(auth&&!next.players.has(auth.id)){
           const cold=await store.restore(auth.id)
           if(stopped)return
           if(cold)next.players.set(auth.id,JSON.parse(cold,loadMaps))
         }
       }
       const result=transaction(next,connected,events,Date.now(),true,socialOnly)
       const candidate=encode(next)
       // No write for a read-only tick. Polling just the revision avoids
       // re-downloading hidden decks on every movement frame.
       const response=await store.publish(version,candidate===data?'':candidate,result.archived)
       if(stopped)return
       version=response.revision
       if(response.ok){
         data=candidate
         commit(next,result)
         return
       }
       data=response.data
       if(i>1)await new Promise(resolve=>setTimeout(resolve,randomInt(20,60)))
     }
     throw Error('Room is busy.')
   }catch{
     if(stopped)return
     // A lost Redis reply might hide a successful commit. Reconnect to read
     // it back instead of replaying a wager or silently starting a local room.
     version='!';data='';pending.length=0
     for(const s of peers){
       transmit(s,{kind:'error',error:'Room connection interrupted. Reconnecting…'})
       s.close(1013,'Room temporarily unavailable')
     }
     peers.clear()
   }finally{
     busy=false
     if(pending.length&&!stopped)queueMicrotask(runShared)
   }
 }
 function queue(event){
   pending.push(event)
   if(store)void runShared()
   else runLocal()
 }
 function pulse(){
   timer=null
   const now=Date.now()
   for(const s of peers)if(now-s.time>(s.id?65000:22000)){
     disconnect(s);s.close(4000,'Idle')
   }
   const remote=live().length>peers.size
   const race=track&&now>=track.end-3000&&now<track.end+600
   const active=!socialOnly&&[...peers].some(s=>world.players.get(s.id)?.game)
   const period=race?100:!store?212:remote?265:active?380:1100
   if(!busy&&now-lastGame>=period&&(peers.size||!store)){
     if(store)void runShared()
     else runLocal()
     lastGame=now
   }
   roster()
   if(peers.size||(!store&&now-lastLive<90000))schedule()
   else save()
 }
 function schedule(){
   if(!timer&&!stopped)timer=setTimeout(()=>{try{pulse()}catch(err){console.error('World tick',err.message);schedule()}},83)
 }
 function connect(send,close,origin=''){
   if(peers.size>=160){close(4010,'Full');return}
   const issued=Date.now()
   const s={send,close,sid:randomBytes(16).toString('hex'),id:null,time:issued,issued,count:0,actions:0,reset:0,origin,challenge:challenge(origin)}
   peers.add(s);schedule()
   transmit(s,{kind:'challenge',challenge:s.challenge})
   return s
 }
 function receive(s,raw){
   if(!s||!peers.has(s))return
   let seq=0
   try{
     const now=Date.now()
     if(now-s.reset>1000){s.reset=now;s.count=0;s.actions=0}
     if(++s.count>60||raw.length>4096){disconnect(s);s.close(4008,'Slow down');return}
     const a=JSON.parse(raw)
     if(!a||typeof a!=='object')return
     seq=Number.isSafeInteger(a.seq)?a.seq:0
     s.time=now
     if(a.kind==='ping'){transmit(s,{kind:'pong',now,sent:a.sent});return}
     if(a.kind==='pos'){
       if(Array.isArray(a.pos)&&a.pos.length===4){
         s.pos=a.pos.map((v,i)=>coordinate(v,[-52,0,-51,-7][i],[52,1.4,39,7][i]))
       }
       return
     }
     if(++s.actions>15){disconnect(s);s.close(4008,'Slow down');return}
     if(a.kind==='hello'){
       const auth=identity(s,a,now)
       queue({s,a,auth});return
     }
     queue({s,a})
   }catch(e){
     transmit(s,{kind:'error',seq,error:e.message===expired?expired:'Could not verify your player session.'})
   }
 }
 function disconnect(s){
   if(!s||!peers.delete(s))return
   lastLive=Date.now()
   queue({s,closed:true})
 }
 return {receive,connect,disconnect,save,count:()=>live().length,stop(){stopped=true;clearTimeout(timer);save();store?.close()}}
}
