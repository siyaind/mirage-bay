// Public definitions are also used to draw the wheel and label the felt.
export const wheel = [0,32,15,19,4,21,2,25,17,34,6,27,13,36,11,30,8,23,10,5,24,16,33,1,20,14,31,9,22,18,29,7,28,12,35,3,26]
export const color = n => n === 0 ? 'green' : wheel.indexOf(n) % 2 ? 'red' : 'black'
export const chips = [10,25,50,100,250,500]
export const limit = 5000
export const openMs = 16000, spinMs = 4000, roundMs = openMs + spinMs + 4000

// Every legal inside combination has one canonical name. Never accept a
// multiplier, coverage list, result or calculated stake from a client.
export const spots = new Map()
const all = Array.from({length:36}, (_,i) => i+1)
function add(id, numbers, label) {
  spots.set(id, {numbers, label, gross:36/numbers.length})
}
for (const n of wheel) add(String(n), [n], 'Straight')
for (const name of ['red','black']) add(name, all.filter(n=>color(n)===name), name)
for (const key of ['odd','even']) add(key, all.filter(n=>n%2===(key==='odd'?1:0)), key)
add('low', all.slice(0,18), '1–18')
add('high', all.slice(18), '19–36')
for (let i=1;i<=3;i++) {
  add('c'+i, all.filter(n=>(n-i)%3===0), 'Column '+i)
  add('d'+i, all.slice(i*12-12,i*12), ['1–12','13–24','25–36'][i-1])
}
function group(label, ...numbers){add(numbers.join('-'), numbers, label)}
for (const n of [1,2,3]) group('Split',0,n)
group('Trio',0,1,2)
group('Trio',0,2,3)
group('First four',0,1,2,3)
for (const n of all) {
  if (n%3!==0) group('Split',n,n+1)
  if (n<=33) group('Split',n,n+3)
  if (n%3!==0 && n<=33) group('Corner',n,n+1,n+3,n+4)
  if (n%3===1) {
    group('Street',n,n+1,n+2)
    if (n<=31) group('Six line',n,n+1,n+2,n+3,n+4,n+5)
  }
}

const sum = bets => bets.reduce((v,b)=>v+b.amount,0)
const requireBet = () => { throw new Error('Place a chip first.') }

function advance(ctx) {
  const {room, now} = ctx
  if (room.round == null) return
  const age=now-room.round
  if (age>=openMs+spinMs && !room.settled) {
    const result=ctx.int(wheel.length)
    room.history=[result,...room.history.slice(0,11)]
    for (const ticket of room.tickets) {
      ticket.paid=0
      for (const {spot,amount} of ticket.bets) {
        const {numbers,gross}=spots.get(spot)
        if (numbers.includes(result)) ticket.paid+=amount*gross
      }
      // Player records survive closing the game and short disconnects.
      const player=ctx.players.get(ticket.id)
      if (player && ticket.paid) ctx.pay(ticket.paid,player)
    }
    room.settled=true
  }
  if (age>=roundMs) {
    room.previous=room.tickets
    room.tickets=[]
    room.round+=Math.floor(age/roundMs)*roundMs
    room.settled=false
  }
}

function view(ctx) {
  const {room, me}=ctx
  if (room.round==null) Object.assign(room,{round:ctx.now,history:[],tickets:[],previous:[],settled:false})
  advance(ctx)
  const {tickets,previous,round,settled,history}=room
  const mine=tickets.find(t=>t.id===me.id)
  const prev=previous.find(t=>t.id===me.id)
  let seated=0
  for (const p of ctx.players.values()) if (p.game==='roulette') seated++
  return {
    round, seated, history, phase:settled?'result':ctx.now-round>=openMs?'spin':'open',
    bets:mine?.bets||[], paid:mine?.paid||0,
    previous:prev?sum(prev.bets):0
  }
}

function act(ctx,a) {
  const {room,me}=ctx
  if (!a || typeof a!=='object' || Array.isArray(a) || !Number.isSafeInteger(a.round) || a.round!==room.round)
    throw new Error('A new spin is starting.')
  if (ctx.now<room.round || ctx.now-room.round>=openMs || room.settled)
    throw new Error('Betting has closed for this spin.')
  const mine=room.tickets.find(t=>t.id===me.id)
  if (a.type==='clear' || a.type==='undo') {
    if (!mine) requireBet()
    const count=a.type==='clear'?mine.bets.length:1
    ctx.pay(sum(mine.bets.slice(-count)))
    mine.bets.splice(-count)
    if (!mine.bets.length) room.tickets.splice(room.tickets.indexOf(mine),1)
    return
  }
  let added
  if (a.type==='repeat') {
    if (mine) throw new Error('Clear this round before repeating bets.')
    const last=room.previous.find(t=>t.id===me.id)
    if (!last) throw new Error('No bets from the last round.')
    added=last.bets.slice()
  } else if (a.type==='bet' && spots.has(a.spot) && chips.includes(a.amount)) {
    added=[{spot:a.spot, amount:a.amount}]
  } else throw new Error('Choose a valid chip and betting spot.')
  const amount=sum(added)
  if (sum(mine?.bets||[])+amount>limit) throw new Error('Table limit is 5,000 chips per spin.')
  if ((mine?.bets.length||0)+added.length>60) throw new Error('Up to 60 bets per spin.')
  ctx.take(amount)
  if (mine) mine.bets.push(...added)
  else room.tickets.push({id:me.id,bets:added})
}

export default {view,act,tick:advance}
