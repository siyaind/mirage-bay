// Included only by the local Hardhat playground. Nothing here is served by Vercel.
window.__bayPractice=async status=>{
 const name='mirage:local-account'
 let player=localStorage.getItem(name)
 if(!player){
   player=Array.from(crypto.getRandomValues(new Uint8Array(32)),n=>n.toString(16).padStart(2,'0')).join('')
   localStorage.setItem(name,player)
 }
 async function call(action,...args){
    status('Running the contract on local Hardhat…')
    const res=await fetch('/practice',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({action,args,player})})
    const response=await res.json()
    if(!res.ok||response.error)throw Error(response.error||'Local contract is unavailable.')
    return response.data
 }
 return {
    practice:true,account:'local',address:'local',
    pokerJoin:()=>call('pokerJoin'),pokerMove:(id,move)=>call('pokerMove',id,move),
    pokerTimeout:id=>call('pokerTimeout',id),
    quick:(game,side,stake)=>call('quick',game,side,stake),
    verify:(round,claim)=>call('verify',round,claim),
    read:()=>call('read'),spin:stake=>call('spin',stake),
    enter:(round,horse,stake)=>call('enter',round,horse,stake),
    settle:round=>call('settle',round),advance:()=>call('advance'),
    decrypt:()=>call('decrypt'),topUp:()=>call('topUp')
 }
}
