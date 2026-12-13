import assert from 'node:assert/strict'
import test from 'node:test'
import {resort} from '../engine/world.js'
import {person} from '../src/people.js'
import {advanceCircuit,afterPlay,clubAction,clubView,interval} from '../engine/progression.js'

function player(id){return {id,name:'Player '+id,tables:{}}}
function shot(state,p,game,profit){
  p.game=game
  p.tables[game]={last:{stake:10,payout:10+profit}}
  afterPlay(state,p,{})
  p.game=''
}
const view=(s,p)=>clubView(s,p,{})
const enroll=(s,p)=>clubAction(s,p,{kind:'tournament',round:s.circuit.id},1)

test('server limits entries, caps points by table and rotates the winner podium',()=>{
  const a=player('a'),b=player('b'),d=player('d')
  const s={rooms:{},players:new Map([a,b,d].map(p=>[p.id,p]))}
  advanceCircuit(s,1)
  assert.equal(view(s,a).level,1)
  assert.throws(()=>clubAction(s,a,{kind:'outfit',outfit:1}),/locked/)
  for(const p of s.players.values())enroll(s,p)
  assert.throws(()=>enroll(s,a),/already/)
  for(let i=0;i<20;i++)shot(s,a,'slots',10)
  assert.equal(view(s,a).xp,12+12*12)
  assert.equal(view(s,a).contest.score,40)
  assert.equal(view(s,a).contest.rank,0)
  assert.throws(()=>clubAction(s,a,{kind:'outfit',outfit:4}),/locked/)
  clubAction(s,a,{kind:'outfit',outfit:2})
  assert.equal(a.outfit,2)
  for(const p of [b,d]){
    shot(s,p,'slots',10)
    shot(s,p,'baccarat',0)
    p.game='blackjack'
    p.tables.blackjack={phase:'settled',net:-10}
    afterPlay(s,p,{type:'deal'})
    p.game=''
    assert.equal(view(s,p).contest.score,35)
    assert.equal(view(s,p).contest.rank,1)
  }
  b.left=3
  assert.deepEqual(Object.keys(view(s,a).contest.top[0]).sort(),['name','rank','score','you'])
  advanceCircuit(s,interval*3)
  assert.equal(view(s,a).contest.joined,false)
  assert.equal(view(s,a).titles,0)
  assert.equal(view(s,b).titles,1)
  assert.equal(view(s,d).titles,1)
  assert.equal(view(s,d).contest.history[0].winners.length,2)
  advanceCircuit(s,interval*4)
  assert.equal(view(s,b).titles,1)
  assert.throws(()=>clubAction(s,a,{kind:'tournament',round:0}),/new tournament/)
})

test('blackjack and craps only count completed rounds that began after entry',()=>{
  const p=player('b'),s={rooms:{},players:new Map([[p.id,p]])}
  advanceCircuit(s,1)
  p.game='blackjack'
  p.tables.blackjack={phase:'playing',net:0}
  afterPlay(s,p,{type:'deal'})
  enroll(s,p)
  p.tables.blackjack.phase='settled'
  afterPlay(s,p,{type:'stand'})
  p.game='craps'
  p.tables.craps={point:6,bet:10,last:{oldPoint:0,linePaid:0}}
  afterPlay(s,p,{type:'roll'})
  p.game=''
  assert.equal(view(s,p).played,1)
  assert.equal(view(s,p).contest.score,0)
  p.game='craps'
  p.tables.craps={point:0,bet:10,last:{oldPoint:6,linePaid:20}}
  afterPlay(s,p,{type:'roll'})
  p.game=''
  assert.equal(view(s,p).contest.score,20)
})

test('ticket refunds, duplicate sends and refills grant no progress. Both shared games credit only once',t=>{
  const old=Date.now
  let clock=interval*10+2500
  Date.now=()=>clock
  const engine=resort(null),messages=[]
  t.after(()=>{engine.stop();Date.now=old})
  const s=engine.connect(data=>messages.push(JSON.parse(data)),()=>{})
  let seq=0
  const send=(kind,rest={})=>{
    clock+=115
    engine.receive(s,JSON.stringify({kind,...rest,seq:++seq}))
    return messages.findLast(m=>m.seq===seq)
  }
  const join=id=>send('join',{id})
  const act=(id,action)=>send('act',{id,action})
  const hello=send('hello',{token:'f'.repeat(64)})
  const round=hello.me.progress.contest.id
  send('tournament',{round})
  const derby=join('derby')
  const ticket={type:'bet',race:derby.view.track.race,horse:1,stake:10}
  act('derby',ticket)
  act('derby',{type:'cancel',race:ticket.race})
  assert.equal(send('leave').me.progress.played,0)
  join('derby')
  act('derby',ticket)
  const wheel=join('roulette')
  const bet={type:'bet',round:wheel.view.round,spot:'red',amount:10}
  act('roulette',bet)
  act('roulette',{type:'clear',round:bet.round})
  assert.equal(act('roulette',bet).me.progress.played,0)
  clock+=26500
  assert.equal(send('leave').me.progress.played,1)
  clock+=33200
  const after=send('refill')
  assert(after.error)
  assert.equal(after.me.progress.played,2)
  assert.equal(after.me.progress.level,2)
  assert.equal(send('outfit',{outfit:1}).me.outfit,1)
  assert.equal(messages.findLast(m=>m.kind==='world').people[0].outfit,1)
  join('slots')
  const spin={type:'spin',stake:50,rev:0}
  act('slots',spin)
  assert(act('slots',spin).error)
  const end=send('leave').me.progress
  assert.equal(end.played,3)
  assert.deepEqual(end.contest.counts,{roulette:1,derby:1,slots:1})
  assert.equal(end.contest.rank,1)
})

test('outfit selection changes colors, preserves body geometry and reuses cached models',()=>{
  const get=(skin,outfit)=>person(skin,outfit).root.children[0].geometry
  const a=get(1,0),b=get(1,1)
  assert.notEqual(a,b)
  assert.equal(b,get(1,1))
  assert.deepEqual(a.attributes.position.array,b.attributes.position.array)
  assert.notDeepEqual(a.attributes.color.array,b.attributes.color.array)
  assert.equal(get(1,999),a)
})

test('an idle observer can return to a championship settled while the room was empty',t=>{
  const old=Date.now
  let clock=interval*55-30000
  Date.now=()=>clock
  const engine=resort(null),credentials={token:'a'.repeat(64)}
  t.after(()=>{engine.stop();Date.now=old})
  const visitor=()=>{
    let result,seq=0
    const socket=engine.connect(data=>{const parsed=JSON.parse(data);if(parsed.seq===seq)result=parsed},()=>{})
    const send=(kind,extra={})=>{
      engine.receive(socket,JSON.stringify({kind,...extra,seq:++seq}))
      assert(!result.error)
      return result
    }
    return {hello:send('hello',credentials),send,close:()=>engine.disconnect(socket)}
  }
  const a=visitor()
  a.send('tournament',{round:54})
  a.send('join',{id:'slots'})
  a.send('act',{id:'slots',action:{type:'spin',stake:10,rev:0}})
  a.send('join',{id:'baccarat'})
  a.send('act',{id:'baccarat',action:{type:'deal',side:'player',stake:10,rev:0}})
  const roulette=a.send('join',{id:'roulette'})
  a.send('act',{id:'roulette',action:{type:'bet',round:roulette.view.round,spot:'red',amount:10}})
  a.close()
  clock+=interval
  const b=visitor()
  assert.equal(b.hello.me.progress.titles,1)
  assert.equal(b.hello.me.progress.played,3)
  assert.equal(b.hello.me.progress.last.rank,1)
  assert.equal(b.hello.me.progress.contest.history[0].winners[0].name,a.hello.me.name)
  assert(!b.hello.me.progress.contest.joined)
})
