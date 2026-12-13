// Run with node --test test/live.mjs. Set LIVE_URL=https://... to smoke test
// an existing preview with two disposable guest sessions, never user wallets.
import assert from 'node:assert/strict'
import test from 'node:test'
import { randomBytes } from 'node:crypto'
import { once } from 'node:events'
import { setTimeout as sleep } from 'node:timers/promises'
import WebSocket from 'ws'

function visitor(url, token = randomBytes(32).toString('hex')) {
  const socket = new WebSocket(url, {origin:url.origin.replace(/^ws/, 'http')})
  const messages = []
  const answers = new Map()
  let seq = 0, failure, state, world
  socket.on('message', bytes => {
    const msg = JSON.parse(bytes)
    messages.push(msg)
    if (msg.kind === 'state') state = msg
    if (msg.kind === 'world') world = msg
    if (msg.seq) answers.set(msg.seq, msg)
    if (msg.error) failure = Error(msg.error)
  })
  socket.on('error', e => {failure = e})
  socket.on('close', code => {failure ??= Error('WebSocket closed ' + code)})
  const wait = async (check, description) => {
    const end = Date.now() + 12000
    while (Date.now() < end) {
      if (failure) throw failure
      if (check()) return
      await sleep(30)
    }
    throw Error('Timed out waiting for ' + description)
  }
  const request = async (kind, fields = {}) => {
    const n = ++seq
    socket.send(JSON.stringify({kind, seq:n, ...fields}))
    await wait(() => answers.has(n), kind + ' ' + (fields.id || ''))
    return answers.get(n)
  }
  return {
    token, messages, wait, request,
    async login() {
      await wait(() => messages.some(m => m.kind === 'challenge'), 'server challenge')
      return request('hello', {token})
    },
    join: id => request('join', {id}),
    action: action => request('act', {id:state.me.game, action}),
    move: pos => socket.send(JSON.stringify({kind:'pos', pos})),
    get me(){return state?.me}, get table(){return state?.view}, get world(){return world},
    async close(){
      if (socket.readyState === WebSocket.CLOSED) return
      const complete = once(socket, 'close').catch(() => {})
      socket.close()
      await complete
    }
  }
}

async function poker(a,b) {
  const pair = [a,b]
  await Promise.all(pair.map(p => p.join('poker')))
  assert.equal(a.table.phase, 'lobby')
  assert.equal(b.table.phase, 'lobby')
  assert.equal(a.table.invite, null)
  await a.action({type:'join'})
  assert.equal(a.table.phase, 'waiting')
  await b.wait(() => b.table.invite?.name === a.me.name, 'invitation for the first player')
  await b.action({type:'join', ticket:b.table.invite.ticket})
  await a.wait(() => a.table.phase === 'hand', 'preflop deal')

  // Run all four streets. Only a player with current options can act.
  const cards = pair.map(p => p.table.my)
  assert.equal(new Set(cards.flat()).size, 4)
  const hand = a.table.hand
  for (let turn=0; turn<8; turn++) {
    await Promise.all(pair.map(p => p.wait(() => p.table.rev === turn, 'poker turn ' + turn)))
    assert.deepEqual(a.table.board, b.table.board)
    assert.equal(a.table.board.length, [0,0,3,3,4,4,5,5][turn])
    for (const [i,p] of pair.entries()) {
      assert.equal(p.table.hand, hand)
      assert.equal(p.table.phase, 'hand')
      assert.equal(p.table.rival.name, pair[1-i].me.name)
      assert.deepEqual(p.table.my, cards[i])
      assert.deepEqual(p.table.rival.cards, [])
      assert(!('deck' in p.table))
      assert(!('seats' in p.table))
      assert(p.table.best.every(c => [...cards[i], ...p.table.board].includes(c)))
    }
    const allowed = pair.filter(p => p.table.options)
    assert.equal(allowed.length, 1)
    const p = allowed[0]
    await p.action({type: p.table.options.due ? 'call' : 'check', hand, rev:turn})
  }
  for (const [i,p] of pair.entries()) {
    await p.wait(() => p.table.phase === 'done', 'poker showdown')
    assert.deepEqual(p.table.rival.cards, cards[1-i])
    assert.equal(p.me.chips, 10000+p.table.outcome.net)
    assert.equal(p.table.pot,40)
  }
  assert.equal(a.me.chips+b.me.chips,20000)
  assert.equal(new Set([...a.table.board,...cards.flat()]).size,9)
}

async function casino(a,b) {
  await Promise.all([a.join('blackjack'), b.join('blackjack')])
  const starting = a.me.chips
  await a.action({type:'deal',bet:50,rev:0})
  if (a.table.phase === 'playing') {
    assert.equal(a.table.dealer.cards[1],null)
    await a.action({type:'stand',rev:a.table.rev})
  }
  assert.equal(a.table.phase,'settled')
  assert.equal(a.me.chips,starting+a.table.net)
  await b.wait(() => b.table.peers.some(p => p.name===a.me.name), 'blackjack partner presence')
  assert.deepEqual(b.table.hands,[])
  for (const peer of b.table.peers) assert.deepEqual(Object.keys(peer).sort(),['name','status'])
  await a.join('slots')
  const before = a.me.chips
  await a.action({type:'spin',stake:50,rev:0})
  assert.equal(a.table.last.symbols.length,3)
  assert.equal(a.me.chips,before-50+a.table.last.payout)
  await a.join('baccarat')
  const sum = a.me.chips
  await a.action({type:'deal',side:'player',stake:100,rev:0})
  assert.equal(a.me.chips,sum-100+a.table.last.paid)
  await a.join('craps')
  await a.action({type:'roll',line:'pass',bet:10,rev:0})
  assert(a.table.last.sum>=2 && a.table.last.sum<=12)

  // Stay well below the same per-guest request limits used by browsers.
  await sleep(1050)
  await Promise.all([a.join('roulette'),b.join('roulette')])
  await b.wait(() => b.table.round === a.table.round, 'shared roulette clock')
  if (a.table.phase==='open' && a.table.round + 11000 > Date.now()) {
    const round = a.table.round
    const initial = a.me.chips
    await a.action({type:'bet',spot:'red',amount:10,round})
    assert.equal(a.me.chips,initial-10)
    assert.equal(b.table.bets.length,0)
    await a.action({type:'clear',round})
    assert.equal(a.me.chips,initial)
  }
  await Promise.all([a.join('derby'),b.join('derby')])
  await a.wait(() => a.table.track.race === b.table.track.race, 'shared race')
  assert.deepEqual(a.table.odds,b.table.odds)
  if (a.table.track.close > Date.now()+5000) {
    const race = a.table.track.race
    const initial = a.me.chips
    await a.action({type:'bet',race,horse:2,stake:10})
    assert.equal(a.table.ticket.horse,2)
    assert.equal(a.me.chips,initial-10)
    assert.equal(b.table.ticket,null)
    await a.action({type:'cancel',race})
    assert.equal(a.me.chips,initial)
  }
  await Promise.all([a.request('leave'),b.request('leave')])
}

test('two WebSocket guests share a resort, only reveal at showdown, play seven games and reconnect', {timeout:90000}, async t => {
  let url
  if (process.env.LIVE_URL) {
    url=new URL('/api/live',process.env.LIVE_URL)
    url.protocol=url.protocol.replace(/^http/,'ws')
  } else {
    const {liveServer}=await import('../api/live.js')
    const server=liveServer(null)
    server.listen(0,'127.0.0.1')
    await once(server,'listening')
    t.after(()=>server.close())
    url=new URL('ws://127.0.0.1:'+server.address().port+'/api/live')
  }
  const a=visitor(url),b=visitor(url)
  const users=[a,b]
  try {
    await Promise.all(users.map(p => p.login()))
    assert.notEqual(a.me.id,b.me.id)
    assert.equal(a.me.chips,10000)
    assert.equal(b.me.chips,10000)
    const pos = [2,0,18,1.5]
    a.move(pos)
    await b.wait(()=>b.world?.people.some(x=>x.id===a.me.id && x.pos[2]===pos[2]),'other player movement')
    assert.deepEqual(b.world.people.find(x=>x.id===a.me.id).pos,pos)
    if (process.env.LIVE_URL && b.world.people.some(x=>x.id!==a.me.id && x.id!==b.me.id && x.game==='poker')) {
      t.skip('Existing players at the public poker table. Do not interrupt their queue.')
      return
    }
    await poker(a,b)
    await sleep(1050)
    await casino(a,b)
    const chips = a.me.chips
    await a.close()
    const again=visitor(url,a.token)
    users.push(again)
    await again.login()
    assert.equal(again.me.id,a.me.id)
    assert.equal(again.me.chips,chips)
    assert.deepEqual(again.me.activity,a.me.activity)
    assert(again.me.activity.length>0)
    for (const player of users) {
      for (const packet of player.messages) {
        if (packet.kind==='state') assert.equal(packet.me.id,player.me.id)
        if (packet.kind!=='world') continue
        assert(!('view' in packet || 'me' in packet || 'bets' in packet.track))
        for (const p of packet.people) {
          assert.deepEqual(Object.keys(p).sort(),['avatar','emote','game','id','name','pos'])
        }
      }
    }
  } finally {await Promise.all(users.map(p=>p.close()))}
})
