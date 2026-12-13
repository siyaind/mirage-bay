import {test} from 'node:test'
import assert from 'node:assert/strict'
import game from '../engine/baccarat.js'

const card=v=>v===0?9:v-1
function session(cards=[],chips=10000,room=null){
  const me={chips}
  return {
    self:{},me,
    room:room||{pile:[...cards,...Array(16).fill(1)],shoe:1,history:[]},int:()=>0,
    take(n){assert.ok(Number.isSafeInteger(n)&&n>0);if(n>me.chips)throw Error('Not enough chips');me.chips-=n},
    pay(n){assert.ok(Number.isSafeInteger(n)&&n>0);me.chips+=n}
  }
}
function play(ctx,side='player',stake=100){
  game.act(ctx,{type:'deal',rev:game.view(ctx).rev,side,stake})
  return game.view(ctx).last
}

test('Baccarat tableau for every initial player, banker and extra-card total',()=>{
  // Banker totals 0 to 7, indexed by the value of Player's third card.
  const draw=['0123456789','0123456789','0123456789','012345679','234567','4567','67','']
  for(let p=0;p<=9;p++)for(let b=0;b<=9;b++)for(let extra=0;extra<=9;extra++){
    const ctx=session([card(p),card(b),10,12,card(extra),0])
    const hand=play(ctx)
    const natural=p>=8||b>=8
    const playerDraw=!natural&&p<=5
    const bankerDraw=!natural&&(playerDraw?draw[b].includes(String(extra)):b<=5)
    const left=(p+(playerDraw?extra:0))%10
    const right=(b+(bankerDraw?(playerDraw?1:extra):0))%10
    assert.equal(hand.natural,natural)
    assert.equal(hand.player.length,playerDraw?3:2)
    assert.equal(hand.banker.length,bankerDraw?3:2)
    assert.equal(hand.left,left)
    assert.equal(hand.right,right)
    assert.equal(hand.winner,left===right?'tie':left>right?'player':'banker')
  }
})

test('Baccarat player, banker and tie settle with exact commission and both push rules',()=>{
  for(const [p,b,side,stake,paid] of [
    [9,8,'player',25,50],[8,9,'banker',100,195],[0,9,'banker',500,975],
    [8,8,'tie',500,4500],[8,8,'banker',500,500],[8,8,'player',50,50],
    [8,9,'player',250,0],[9,8,'tie',10,0],[9,8,'banker',100,0]
  ]){
    const ctx=session([card(p),card(b),11,12])
    const hand=play(ctx,side,stake)
    assert.equal(hand.paid,paid)
    assert.equal(ctx.me.chips,10000+paid-stake)
  }
})

test('Baccarat rejects malformed, duplicate, underfunded and fractional wagers before dealing',()=>{
  const ctx=session([],50)
  const a={type:'deal',rev:0,side:'player',stake:25}
  for(const bad of [null,{}, {...a,rev:'0'},{...a,stake:'25'}, {...a,stake:100}, {...a,stake:-1},
    {...a,side:'toString'}, {...a,type:'play'}, {...a,side:'banker'}, {...a,stake:10.1}]){
    const before=JSON.stringify(ctx)
    assert.throws(()=>game.act(ctx,bad))
    assert.equal(JSON.stringify(ctx),before)
  }
  game.act(ctx,a)
  const before=JSON.stringify(ctx)
  assert.throws(()=>game.act(ctx,a))
  assert.equal(JSON.stringify(ctx),before)
})

test('Baccarat offers shared shoe outcomes and private player receipts',()=>{
  const ctx=session([7,5,12,11])
  const peer=session([],10000,ctx.room)
  const last=play(ctx)
  const shared=game.view(peer)
  assert.deepEqual(shared,{rev:0,last:null,serial:1,shoe:1,history:['player']})
  assert.equal(ctx.room.pile.length,16)
  play(peer)
  assert.deepEqual(game.view(ctx).last,last)
  play(ctx)
  assert.equal(game.view(peer).shoe,2)
  assert.equal(game.view(peer).history.length,1)
  const drawn=game.view(ctx).last
  assert.equal(ctx.room.pile.length,416-drawn.player.length-drawn.banker.length)
  assert.ok(!('pile' in game.view(peer)))
})
