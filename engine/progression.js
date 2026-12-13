// Server-side progression. Only outcomes from the seven game engines are
// inputs. Settled play is independent of refunds, refills and chip transfers.
export const costumes = [
  {name:'Original',title:'Visitor',xp:0,color:'#d2bfdc'},
  {name:'Sunset',title:'Regular',xp:40,color:'#ff627e'},
  {name:'Lagoon',title:'Insider',xp:120,color:'#33d6bd'},
  {name:'Orchid',title:'Headliner',xp:250,color:'#af88ff'},
  {name:'Gold',title:'Midnight Ace',xp:450,color:'#ffc25b'}
]
export const venues = {
  blackjack:'Blackjack',poker:'Poker',slots:'Slots',derby:'Derby',
  roulette:'Roulette',baccarat:'Baccarat',craps:'Craps'
}
export const interval=10*60*1000
const level=xp=>costumes.filter(c=>xp>=c.xp).length
const profile=p=>p.club??={
  xp:0,played:0,wins:0,streak:0,best:0,games:{},titles:0,qualified:0,starts:{}
}

function standings(state){
  const all=[]
  for(const p of state.players.values()){
    const t=p.club?.contest
    if(t?.id===state.circuit.id)all.push({p,t,ready:Object.keys(t.counts).length>=3})
  }
  all.sort((a,b)=>Number(b.ready)-Number(a.ready)||b.t.score-a.t.score||a.t.start-b.t.start)
  for(let i=0;i<all.length;i++){
    const entry=all[i]
    entry.rank=!entry.ready?0:i>0&&entry.t.score===all[i-1].t.score?all[i-1].rank:i+1
  }
  return all
}
const display=({p,t,rank})=>({name:p.name,score:t.score,rank})
export function advanceCircuit(state,now){
  const id=Math.floor(now/interval)
  const c=state.circuit??={id,history:[]}
  if(c.id===id)return
  // Finalize before archiving disconnected contestants, even after idle time.
  const rows=standings(state),winners=rows.filter(r=>r.rank===1)
  if(winners.length){
    c.history.unshift({end:(c.id+1)*interval,winners:winners.slice(0,3).map(display),count:winners.length})
    c.history=c.history.slice(0,3)
  }
  for(const {p,t,rank} of rows){
    const s=p.club
    s.last={end:(c.id+1)*interval,score:t.score,rank}
    if(rank===1){s.titles++;s.xp+=30}
    delete s.contest
  }
  c.id=id
}

export function clubAction(state,p,a,now){
  const c=profile(p)
  if(a.kind==='outfit'){
    if(!Number.isInteger(a.outfit)||a.outfit<0||a.outfit>=level(c.xp))throw Error('This outfit is still locked.')
    p.outfit=a.outfit
  }else if(a.kind==='tournament'){
    if(a.round!==state.circuit.id)throw Error('A new tournament has started. Join the next one.')
    if(c.contest)throw Error('You already entered this tournament.')
    c.contest={id:a.round,start:now,counts:{},score:0}
  }
}

// Tag when a wager begins and credit it once on the actual settlement event.
// An already open blackjack hand or ticket cannot be enrolled retroactively.
function open(p,game){
  const c=profile(p)
  c.starts[game]=c.contest?.id??-1
}
function finish(state,p,game,net){
  if(!p||!Number.isFinite(net))return
  const c=profile(p)
  const round=c.starts[game]
  delete c.starts[game]
  const before=c.games[game]||0
  c.games[game]=before+1
  c.played++
  if(net>0)c.wins++
  c.streak=net>0?c.streak+1:0
  c.best=Math.max(c.best,c.streak)
  if(c.period!==state.circuit.id){c.period=state.circuit.id;c.credited={}}
  const recent=c.credited[game]||0
  if(recent<12){
    c.xp+=8+(net>0?4:0)+(before===0?12:0)
    c.credited[game]=recent+1
  }
  const t=c.contest
  if(!t||t.id!==round)return
  const count=t.counts[game]||0
  if(count>=2)return
  t.counts[game]=count+1
  t.score+=net>0?20:net===0?10:5
  if(!count&&Object.keys(t.counts).length===3)c.qualified++
}

// Never read or remember cards and private choices. A fold after the flop
// counts as a hand. Preflop folds, timed-out and abandoned seats do not.
function pokerResults(state){
  for(const t of state.rooms.poker.tables||[]){
    if(t.scored)continue
    if(!t.clubStart&&!t.outcome){
      t.clubStart=true
      for(const s of t.seats)if(s.id)open(state.players.get(s.id),'poker')
    }
    if(!t.outcome)continue
    t.scored=true
    if(t.outcome.reason&&!(t.outcome.reason==='fold'&&t.board.length>=3))continue
    for(const s of t.seats)if(s.id)finish(state,state.players.get(s.id),'poker',s.won-s.paid)
  }
}
export function afterPlay(state,p,action){
  const game=p.game,s=p.tables[game],room=state.rooms[game]
  if(game==='slots'||game==='baccarat'){
    open(p,game)
    finish(state,p,game,(s.last.payout??s.last.paid)-s.last.stake)
  }else if(game==='blackjack'){
    if(action.type==='deal')open(p,game)
    if(s.phase==='settled')finish(state,p,game,s.net)
  }else if(game==='craps'){
    if(!s.last.oldPoint)open(p,game)
    if(!s.point)finish(state,p,game,s.last.linePaid-s.bet)
  }else if(game==='poker'){
    pokerResults(state)
  }else if(game==='roulette'||game==='derby'){
    const live=game==='derby'?room.bets.has(p.id):room.tickets.some(t=>t.id===p.id)
    if(!live)delete profile(p).starts[game]
    else if(profile(p).starts[game]===undefined)open(p,game)
  }
}

// A long interval without sockets may settle and rotate both shared games
// in one tick. Keep references to the original tickets until that tick ends.
export function tournamentTick(state,tick){
  const {roulette,derby}=state.rooms
  const wheel=roulette.settled?null:roulette.tickets
  const tickets=derby.paid?null:derby.bets
  tick()
  if(wheel)for(const t of wheel)if(t.paid!=null){
    const total=t.bets.reduce((n,b)=>n+b.amount,0)
    finish(state,state.players.get(t.id),'roulette',t.paid-total)
  }
  if(tickets)for(const [id,t] of tickets)if(t.paid!=null)finish(state,state.players.get(id),'derby',t.paid-t.stake)
  pokerResults(state)
}

export function clubView(state,p,cache){
  const c=profile(p),rank=level(c.xp)
  const base={xp:c.xp,level:rank,title:costumes[rank-1].title,played:c.played,wins:c.wins,
    best:c.best,titles:c.titles,qualified:c.qualified,games:{...c.games},last:c.last}
  // A spectator's score never causes someone else's game panel to reset.
  if(p.game)return base
  const entries=cache.entries??=standings(state)
  const own=entries.find(e=>e.p.id===p.id)
  const contest={
    id:state.circuit.id,end:(state.circuit.id+1)*interval,joined:!!own,count:entries.length,
    score:own?.t.score||0,rank:own?.rank||0,counts:{...own?.t.counts},
    top:entries.slice(0,5).map(e=>({...display(e),you:e.p.id===p.id})),
    history:state.circuit.history
  }
  return {...base,contest}
}
