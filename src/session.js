// Session credentials live in this browser. A guest owns a long random secret,
// and only the derived player ID is sent to other visitors.
const key='mirage:guest'
function guestKey(){
  let saved
  try {saved=localStorage.getItem(key)}catch{}
  if(!/^[a-f0-9]{64}$/.test(saved)){
    saved=Array.from(crypto.getRandomValues(new Uint8Array(32)),v=>v.toString(16).padStart(2,'0')).join('')
    try{localStorage.setItem(key,saved)}catch{}
  }
  return saved
}
export function session(events){
 const token=guestKey()
 let resume=null
 try{resume=JSON.parse(sessionStorage.getItem('mirage:resume'))}catch{}
 function remember(data){
   resume=data
   try{if(data)sessionStorage.setItem('mirage:resume',JSON.stringify(data))
     else sessionStorage.removeItem('mirage:resume')}catch{}
 }
 let socket,seq=0,delay=750,lastPos='',wallet,skew=0,challenge='',online=false,me=null,signing=false
 let cancelSignature
 const changed='The resort connection changed. Connect again to sign a fresh message.'
 const waiting=new Map()
 const send=data=>{
    if(socket?.readyState!==1)return false
    socket.send(JSON.stringify(data))
    return true
 }
 function request(kind,extra={}){
   const id=++seq
   if((kind!=='hello'&&!online)||!send({...extra,kind,seq:id})){
     events.warn('Still connecting to the resort. Try again in a moment.')
     return Promise.resolve(false)
   }
   const connection=socket
   return new Promise(resolve=>{
     const timeout=setTimeout(()=>{waiting.delete(id);resolve(false);connection.close()},12000)
     waiting.set(id,result=>{clearTimeout(timeout);waiting.delete(id);resolve(result)})
   })
 }
 function detach(){
    online=false;challenge=''
    cancelSignature?.(changed)
    for(const cb of waiting.values())cb(false)
 }
 function open(){
    if(socket&&socket.readyState<2)return
    // A browser online event may arrive before the old socket's close event.
    detach()
    events.online(false)
    const url=new URL('/api/live',location.href)
    url.protocol=url.protocol==='https:'?'wss:':'ws:'
    const connection=socket=new WebSocket(url)
    connection.onmessage=({data})=>{
       if(connection!==socket||connection.readyState!==1)return
       const a=JSON.parse(data)
       if(a.kind==='challenge'){
          challenge=a.challenge
          if(resume&&resume.expires>Date.now()){
             const previous=resume
             request('hello',{address:previous.address,resume:previous.key}).then(ok=>{
                if(ok||connection!==socket||connection.readyState!==1||previous!==resume)return
                wallet=null;remember(null);request('hello',{token})
             })
          }else{
             wallet=null
             if(resume)remember(null)
             request('hello',{token})
          }
          return
       }
       if(a.kind==='pong'){skew=a.now-(Date.now()+a.sent)/2;return}
       if(!online&&a.now)skew=a.now-Date.now()
       if(a.error)events.warn(a.error)
       if(a.kind==='state'){
          if(a.challenge)challenge=a.challenge
          me=a.me
          if(wallet&&me.wallet?.toLowerCase()!==wallet.address.toLowerCase())wallet=null
          if(a.resume&&me.wallet)remember({key:a.resume,address:me.wallet,expires:a.sessionExpires})
          if(!online){online=true;delay=750;lastPos='';events.online(true);send({kind:'ping',sent:Date.now()})}
          try{events.state(me,a.view)}catch(e){console.error(e);events.warn('Reopen this table to try again.')}
       }
       if(a.kind==='world'){events.world(a.people,a.track)}
       waiting.get(a.seq)?.(!a.error)
    }
    connection.onclose=({code})=>{
      if(connection!==socket)return
      detach()
      events.online(false,code)
      if(code===4001){events.warn('This profile is open in another tab. Reload here to play.');return}
      setTimeout(open,delay);delay=Math.min(delay*1.6,12000)
    }
 }
 async function login(pair){
    if(!online||!challenge||socket.readyState!==1)throw Error('Wait for a connection to the resort.')
    if(signing)throw Error('Finish the open wallet request.')
    signing=true
    const connection=socket,message=challenge,address=pair.address
    let timer
    try{
      const data='0x'+Array.from(new TextEncoder().encode(message),b=>b.toString(16).padStart(2,'0')).join('')
      const interrupted=new Promise((_,reject)=>{
        cancelSignature=reason=>reject(Error(reason))
        timer=setTimeout(()=>reject(Error('Profile signature timed out. Close the wallet prompt and connect again.')),90000)
      })
      // The provider can resolve long after the tab reconnects or the user leaves.
      // Only the winning result may submit a signature, once, on its original socket.
      const signature=await Promise.race([
        pair.provider.request({method:'personal_sign',params:[data,address]}),interrupted
      ])
      clearTimeout(timer);cancelSignature=null
      if(connection!==socket||connection.readyState!==1||message!==challenge)throw Error(changed)
      if(!signature||!await request('hello',{address,signature})||
          connection!==socket||!online||me?.wallet?.toLowerCase()!==address.toLowerCase())
        throw Error('Could not verify this profile. Connect again to retry.')
      wallet=pair
      return pair
    }finally{clearTimeout(timer);cancelSignature=null;signing=false}
 }
 function logout(){
   cancelSignature?.('Sign-in cancelled.')
   remember(null)
   wallet=null
   return request('hello',{token})
 }
 function move(p,d){
    if(!online)return
    const pos=[p.x,p.y,p.z,d].map(n=>+n.toFixed(2))
    const s=pos.join()
    if(lastPos!==s){lastPos=s;send({kind:'pos',pos})}
 }
 setInterval(()=>{if(online)send({kind:'ping',sent:Date.now()})},15000)
 window.addEventListener('online',open)
 open()
 return {request,move,login,logout,now:()=>Date.now()+skew,get wallet(){return online?wallet:null},get me(){return me},get online(){return online}}
}
