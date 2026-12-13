// Shared by Hardhat and the browser. Each snapshot comes from one block.
// Never include an opponent's hand or a pool in a user decryption request.
const active=h=>h && !/^0x0+$/i.test(h)?h:''
async function snapshot(cup,account,block){
 const tag={blockTag:block.number}
 const [round,latest,balance,spin,hand,waiting,quick]=await Promise.all([
  cup.currentRound(tag),cup.latestRound(account,tag),cup.balanceOf(account,tag),
  cup.lastSpin(account,tag),cup.pokerLatest(account,tag),cup.pokerWaiting(tag),cup.lastQuick(account,tag)
 ])
 const [ticket,winner,h,entrants,ticketCount,pools]=await Promise.all([
   latest?cup.ticket(latest,account,tag):null,latest?cup.result(latest,tag):'',
   hand?cup.pokerHands(hand,tag):null,cup.entrants(round,tag),
   latest?cup.entrants(latest,tag):0,
   Promise.all([0,1,2,3].map(i=>cup.pools(latest||round,i,tag)))
 ])
 const seat=h?.a.toLowerCase()===account.toLowerCase()?'A':'B'
 if(h && h[seat.toLowerCase()].toLowerCase()!==account.toLowerCase())throw Error('Unexpected poker seat.')
 const poker=h?{id:Number(hand),seat,phase:Number(h.phase),deadline:Number(h.deadline),
     card:active(h['card'+seat]),payout:active(h['payout'+seat]),outcome:active(h['outcome'+seat])}:null
 return {
   timestamp:Number(block.timestamp),blockNumber:Number(block.number),
   round:Number(round),latest:Number(latest),balance:active(balance),winner:active(winner),
   entrants:Number(entrants),ticketCount:Number(ticketCount),pools:pools.map(active),
   ticket:ticket&&active(ticket.horse)?{horse:ticket.horse,stake:ticket.stake,payout:active(ticket.payout),settled:ticket.settled}:null,
   spin:active(spin.stake)?{a:spin.a,b:spin.b,c:spin.c,stake:spin.stake,payout:spin.payout}:null,
   quick:active(quick.stake)?{game:Number(quick.game),side:quick.side,first:quick.first,
     second:active(quick.second),stake:quick.stake,payout:quick.payout}:null,
   poker,waiting:Number(waiting)
 }
}
const widths={ticket:{horse:8,stake:16,payout:64},spin:{a:8,b:8,c:8,stake:16,payout:64},
   poker:{card:8,outcome:8,payout:64},quick:{side:8,first:8,second:8,stake:16,payout:64}}
function userHandles(state){
 const handles=new Map()
 if(state.balance)handles.set(state.balance,64)
 for(const [name,fields] of Object.entries(widths)){
    const receipt=state[name]
    if(receipt)for(const [key,width] of Object.entries(fields)){
       if(receipt[key])handles.set(receipt[key],width)
    }
 }
 return handles
}
function unpack(state,values) {
 function decode(k) {
   if(!k)return null
   const n=Number(values[k]??values[k.toLowerCase()])
   if(!Number.isSafeInteger(n)||n<0)throw Error('Incomplete Zama response. Retry decryption.')
   return n
 }
 const out={balance:state.balance?decode(state.balance):10000}
 for(const [name,fields] of Object.entries(widths)){
   const receipt=state[name]
   if(receipt)out[name]=Object.fromEntries(Object.keys(fields).map(k=>[k,decode(receipt[k])]))
 }
 if(out.quick)out.quick.game=state.quick.game
 return out
}
module.exports={snapshot,userHandles,unpack}
