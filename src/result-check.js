// The wallet's decrypted values stay in this browser. This second implementation
// of the payout rules is independent of the contract and the animation.
const valid=(n,lo,hi)=>Number.isInteger(n)&&n>=lo&&n<=hi
const tables=['Roulette','Blackjack','Craps','Baccarat']
export function expectedReturn(kind,r){
  if(!r || !(r.stake===0||valid(r.stake,10,500)))return null
  const {stake:s,side,first:a,second:b}=r
  if(kind==='spin'){
    if(![r.a,r.b,r.c].every(n=>valid(n,0,3)))return null
    return [0,6,1,0][new Set([r.a,r.b,r.c]).size]*s
  }
  if(kind!=='quick'||!valid(side,0,1)||!valid(r.game,0,3))return null
  let high
  switch(r.game){
    case 0:
      if(!valid(a,0,36))return null
      if(!a)return 0
      high=a>=19
      break
    case 1:
      if(!valid(a,1,10))return null
      high=16+a>21
      break
    case 2:
      if(!valid(a,1,6)||!valid(b,1,6))return null
      if(a+b===7)return s
      high=a+b>7
      break
    case 3:
      if(!valid(a,0,9)||!valid(b,0,9))return null
      if(a===b)return s
      high=b>a
  }
  return Number(high)===side?2*s:0
}

export function checkPoker(hand,r){
  if(!hand||!['A','B'].includes(hand.seat)||!valid(hand.phase,6,9)||
     !valid(r?.outcome,0,2)||!valid(r?.payout,0,200))return false
  if(r.outcome===0)return r.payout===0||r.payout===100
  if(hand.phase===9||!valid(r.card,0,2))return false
  const won=r.outcome===2
  if(hand.phase===6){
    // No second card is needed or requested. J cannot beat another rank, K cannot lose.
    if((r.card===0&&won)||(r.card===2&&!won))return false
    return won?[150,200].includes(r.payout):[0,50].includes(r.payout)
  }
  const folded=hand.seat===(hand.phase===7?'A':'B')
  return won!==folded&&r.payout===(won?150:50)
}

export function receiptChecks(state,plain){
  const checks=[]
  for(const key of ['spin','quick']){
    const r=plain?.[key]
    if(!r)continue
    const gross=expectedReturn(key,r)
    checks.push({name:key==='spin'?'Slots':tables[r.game]||'Table',
      valid:gross!==null&&gross===r.payout,label:'payout math'})
  }
  if(state?.poker?.phase>=6&&plain?.poker){
    checks.push({name:'Poker',valid:checkPoker(state.poker,plain.poker),label:'seat consistency'})
  }
  return checks
}
