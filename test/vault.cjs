// With a local practice server running, invoke "VAULT_PORT=3001 node test/vault.cjs".
// This test advances the local block clock and consumes exactly 20 fresh guest
// seats. Use a dedicated, freshly started practice instance for repeat runs.
const assert = require('node:assert/strict')
const {randomBytes} = require('node:crypto')
const test = require('node:test')

const port = Number(process.env.VAULT_PORT || process.env.PORT || 3000)
assert(Number.isInteger(port) && port > 0 && port <= 65535)
const server = 'http://127.0.0.1:' + port
const handle = /^0x[0-9a-fA-F]{64}$/
const sealed = value => {
  assert.match(value, handle)
  assert(!/^0x0+$/.test(value))
}
const within = (value,min,max) => assert(Number.isInteger(value) && value>=min && value<=max)
const balances = new Array(20).fill(10000)
const players = balances.map(() => randomBytes(32).toString('hex'))
const txs = new Set()

async function request(index,action,args,expected=200,extra={}) {
  const response = await fetch(server+'/practice',{
    method:'POST',headers:{'Content-Type':'application/json'},
    body:JSON.stringify({player:players[index],action,args,...extra}),
    redirect:'error',signal:AbortSignal.timeout(15000)
  })
  assert.match(response.headers.get('cache-control')||'',/no-store/)
  const body = await response.json()
  assert.equal(response.status,expected,action+' for seat '+index+': '+(body.error || 'unexpected response'))
  if (expected!==200) {
    assert.equal(typeof body.error,'string')
    assert(!Object.hasOwn(body,'data'))
    return body.error
  }
  assert(!body.error)
  return body.data
}

const cmd=(i,action,...args)=>request(i,action,args)
const state=i=>cmd(i,'read')
const reveal=i=>cmd(i,'decrypt')
async function send(i,action,...args) {
  const tx=await cmd(i,action,...args)
  sealed(tx)
  assert(!txs.has(tx),'transaction was reported twice')
  txs.add(tx)
}
async function rejects(i,action,pattern,...args) {
  assert.match(await request(i,action,args,400),pattern)
}
async function receipt(i,delta=0) {
  balances[i]+=delta
  const result=await reveal(i)
  assert.equal(result.balance,balances[i],'unexpected encrypted chip balance for seat '+i)
  return result
}

test('loopback practice vault • 20 Derby seats, private receipts, signed winner, slots, Kuhn and four quick games',
  {timeout:120000}, async t=>{
    const health=await fetch(server+'/health',{redirect:'error',signal:AbortSignal.timeout(3000)})
    assert.equal((await health.json()).playground,true,'Start server.mjs --practice first')
    let first=await state(0)
    assert.equal(first.entrants,0,'Use a fresh isolated practice instance without active tickets')
    assert.equal(first.waiting,0,'Do not interrupt an existing poker queue')
    if (first.timestamp%180>60) first=await cmd(0,'advance')
    const round=first.round
    const accounts=new Set()
    for(let i=0;i<players.length;i++){
      const s=await state(i)
      assert.equal(s.round,round)
      assert.equal(s.address,first.address)
      assert(!s.balance && !s.poker && !s.quick && !s.ticket && !s.spin)
      assert.match(s.account,/^0x[a-fA-F0-9]{40}$/)
      accounts.add(s.account)
    }
    assert.equal(accounts.size,20)
    assert.deepEqual(await receipt(0),{balance:10000})
    await rejects(0,'quick',/table/i,4,1,50)
    await rejects(0,'quick',/side/i,0,2,50)
    await rejects(0,'spin',/chips/i,501)
    await rejects(0,'spin',/chips/i,9)
    await rejects(0,'enter',/horse/i,round,4,20)
    await rejects(0,'enter',/round/i,round+1,0,20)

    // Five tickets per runner, with shares of 10%, 15%, 20%, and 55%.
    // Whichever lane wins, five players must get the same pool-dependent price.
    const stake=i=>[40,60,80,220][i%4]
    let sharedWinner,prior
    for(let i=0;i<20;i++){
      await send(i,'enter',round,i%4,stake(i))
      const s=await state(i)
      assert.equal(s.latest,round)
      assert.equal(s.entrants,i+1)
      assert.equal(s.ticketCount,i+1)
      assert.equal(s.ticket.settled,false)
      assert.equal(s.ticket.payout,'')
      for(const h of [s.ticket.horse,s.ticket.stake,s.balance,s.winner,...s.pools]) sealed(h)
      sharedWinner??=s.winner
      assert.equal(s.winner,sharedWinner)
      if(prior) s.pools.forEach((h,j)=>assert.notEqual(h,prior.pools[j]))
      prior=s
      const open=await receipt(i,-stake(i))
      assert.deepEqual(open.ticket,{horse:i%4,stake:stake(i),payout:null})
      assert(!('winner' in open || 'pools' in open))
      if(i===0){
        await rejects(i,'enter',/already entered/i,round,i,stake(i))
        await rejects(i,'settle',/advance/i,round)
        await rejects(i,'verify',/settle/i,round,0)
        const observer=await state(1)
        assert(!observer.ticket && !observer.winner && !observer.balance)
        assert.equal(observer.entrants,1)
        // Arbitrary addresses and handles do not expand decryption scope.
        const isolated=await request(1,'decrypt',[],200,{account:s.account,handles:[s.balance,s.winner,s.ticket.horse,...s.pools]})
        assert.deepEqual(isolated,{balance:10000})
        await rejects(1,'decrypt',/invalid/i,0)
        await receipt(i)
      }
    }
    assert.equal((await state(0)).entrants,20)
    const next=await cmd(0,'advance')
    assert.equal(next.round,round+1)
    assert.equal(next.entrants,0)
    await rejects(0,'enter',/settle/i,next.round,1,10)
    let winner
    for(let i=0;i<20;i++){
      await send(i,'settle',round)
      const s=await state(i)
      assert.equal(s.ticket.settled,true)
      assert.deepEqual(s.pools,prior.pools)
      sealed(s.ticket.payout)
      const open=await reveal(i)
      assert(open.verified)
      within(open.winner,0,3)
      winner??=open.winner
      assert.equal(open.winner,winner)
      const gross=i%4===winner?stake(i)*[8,6,4,2][winner]:0
      assert.deepEqual(open.ticket,{horse:i%4,stake:stake(i),payout:gross})
      assert.equal(open.balance,balances[i]+=gross)
      assert(!('pools' in open))
    }
    await rejects(0,'settle',/already settled/i,round)
    await receipt(0)
    for(let claim=0;claim<4;claim++) assert.equal(await cmd(0,'verify',round,claim),claim===winner)
    await rejects(0,'verify',/invalid/i,round+1,winner)
    t.diagnostic('All 20 tickets settled at the expected price. One verified winner, three false claims rejected.')

    const original=await receipt(0)
    await send(0,'spin',25)
    const spin=await reveal(0)
    const {a,b,c}=spin.spin
    for(const v of [a,b,c])within(v,0,3)
    const mult=[0,6,1,0][new Set([a,b,c]).size]
    assert.equal(spin.spin.stake,25)
    assert.equal(spin.spin.payout,25*mult)
    assert.equal(spin.balance,balances[0]+=25*mult-25)
    assert.deepEqual(spin.ticket,original.ticket)
    assert(!(await state(1)).spin)
    await send(0,'topUp')
    await receipt(0)

    for(let game=0;game<4;game++)for(let side=0;side<2;side++){
      const amount=game===0?10:game===3?500:75
      await send(0,'quick',game,side,amount)
      const record=(await state(0)).quick
      assert.equal(record.game,game)
      for(const field of ['first','side','stake','payout'])sealed(record[field])
      if(game>1)sealed(record.second)
      else assert.equal(record.second,'')
      const open=await reveal(0)
      const {first:x,second:y}=open.quick
      if(game===0)within(x,0,36)
      if(game===1)within(x,1,10)
      if(game<2)assert.equal(y,null)
      if(game===2){within(x,1,6);within(y,1,6)}
      if(game===3){within(x,0,9);within(y,0,9)}
      const right=[x>=19,x>5,x+y>7,y>x][game]
      const pushed=game===2?x+y===7:game===3&&x===y
      const payout=pushed?amount:game===0&&x===0?0:Number(right)===side?2*amount:0
      assert.deepEqual(open.quick,{game,side,first:x,second:y,stake:amount,payout})
      assert.equal(open.balance,balances[0]+=payout-amount)
      assert.deepEqual(open.ticket,original.ticket)
      assert.deepEqual(open.spin,spin.spin)
      assert(!(await receipt(1)).quick)
    }
    t.diagnostic('Slots and both sides of four after-hours tables reconciled to the same private balance.')

    await send(0,'pokerJoin')
    const waiting=(await state(0)).poker
    assert.equal(waiting.phase,1)
    await receipt(0,-100)
    await rejects(0,'pokerJoin',/seat/i)
    await rejects(1,'pokerTimeout',/clock/i,waiting.id)
    await send(0,'pokerTimeout',waiting.id)
    assert.deepEqual((await receipt(0,100)).poker,{card:null,payout:100,outcome:0})
    await rejects(0,'pokerTimeout',/over/i,waiting.id)

    for(const [line,phase,risk] of [[[0,1,2],6,100],[[0,0],6,50],[[1,3],8,50],[[0,1,3],7,50]]){
      const total=balances[0]+balances[1]
      await send(0,'pokerJoin')
      await send(1,'pokerJoin')
      const hands=[(await state(0)).poker,(await state(1)).poker]
      const hand=hands[0].id
      assert.equal(hands[1].id,hand)
      assert.notEqual(hands[0].card,hands[1].card)
      const cards=[]
      for(const i of [0,1]){
        const h=hands[i]
        assert.equal(h.phase,2)
        assert.equal(h.seat,i?'B':'A')
        sealed(h.card)
        assert(!JSON.stringify(h).includes(hands[1-i].card))
        const mine=(await receipt(i,-100)).poker
        within(mine.card,0,2)
        assert.deepEqual(mine,{card:mine.card,payout:null,outcome:null})
        cards.push(mine.card)
      }
      assert.notEqual(cards[0],cards[1])
      assert(!(await receipt(2)).poker)
      await rejects(1,'pokerMove',/opponent/i,hand,0)
      await rejects(0,'pokerMove',/available/i,hand,3)
      for(const [index,move] of line.entries())await send(index%2,'pokerMove',hand,move)
      await rejects(0,'pokerMove',/over/i,hand,0)
      const aWins=phase===6?cards[0]>cards[1]:phase===8
      for(const i of [0,1]){
        const h=(await state(i)).poker
        assert.equal(h.phase,phase)
        sealed(h.outcome);sealed(h.payout)
        const won=i?!aWins:aWins
        const payout=100+(won?risk:-risk)
        assert.deepEqual((await receipt(i,payout)).poker,{card:cards[i],payout,outcome:won?2:1})
      }
      assert.equal(balances[0]+balances[1],total)
    }
    const final=await receipt(0)
    assert(final.verified && final.winner===winner)
    assert(final.poker && final.quick && final.spin && final.ticket)
    t.diagnostic('Four Kuhn lines, two hidden ranks, cancellation, out-of-turn protection and shared balance passed.')
  })
