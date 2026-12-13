// Procedural arena ambience. The transport is independent of the resort
// music so replay sound can be switched on and off without changing it.
export function raceSound(enabled) {
  let ctx,bus,roar,level=0,last=-5,started=false,cheered=false,off=true
  function start(){
    const AC=window.AudioContext||window.webkitAudioContext
    if(!AC)return
    ctx=new AC()
    bus=ctx.createGain();bus.gain.value=.5;bus.connect(ctx.destination)
    const noise=ctx.createBuffer(1,ctx.sampleRate*3,ctx.sampleRate)
    const data=noise.getChannelData(0)
    for(let i=0;i<data.length;i++) data[i]=Math.random()*2-1
    const wave=ctx.createBufferSource()
    wave.buffer=noise;wave.loop=true
    roar=ctx.createGain();roar.gain.value=.002;roar.connect(bus)
    for(const freq of [340,730,1175]){
      const band=ctx.createBiquadFilter()
      band.type='bandpass';band.frequency.value=freq;band.Q.value=2.6
      wave.connect(band);band.connect(roar)
    }
    wave.start()
  }
  function active(){
    if(!ctx)return
    if(off||document.hidden)ctx.suspend().catch(()=>{})
    else ctx.resume().catch(()=>{})
  }
  function toggle(){
    if(!ctx){try{start()}catch{return false}}
    if(!ctx)return false
    off=!off;active();return !off
  }
  function note(t,f,decay,volume,to=f){
    const gain=ctx.createGain(),wave=ctx.createOscillator()
    wave.type='sine';wave.frequency.value=f
    wave.frequency.setValueAtTime(f,t)
    wave.frequency.exponentialRampToValueAtTime(to,t+decay)
    gain.gain.setValueAtTime(.0001,t)
    gain.gain.linearRampToValueAtTime(volume,t+.003)
    gain.gain.exponentialRampToValueAtTime(.0001,t+decay)
    wave.connect(gain);gain.connect(bus)
    wave.start(t);wave.stop(t+decay+.025)
  }
  function update(sec,dt){
    if(sec<0){started=cheered=false;last=-5}
    if(off||document.hidden||!ctx)return
    const now=ctx.currentTime
    const excitement=sec<0?.02:sec<18?.063:sec>21.3?.35:.14
    const target=excitement*Math.max(.04,1-dt*.27)
    if(level!==target){
      level=target
      roar.gain.setTargetAtTime(level,now,.2)
    }
    if(sec<0)return
    if(!started){
      if(sec<1){note(now,1050,.65,.09);note(now,1490,.4,.035)}
      started=true
    }
    if(!cheered&&sec>=21.3){
      cheered=true
      ;[392,493.9,587.3,783.9].forEach((f,i)=>note(now+i*.117,f,.72,.09))
    }
    if(sec<=21.99&&sec-last>.342){
      last=sec
      const scale=sec>=20.4?2.3:1
      for(const [time,f] of [[0,116],[.078,93],[.192,137],[.246,121]]){
        note(now+time*scale,f*2,.081,.14,f*.5)
        note(now+time*scale,540,.026,.047,180)
      }
    }
  }
  document.addEventListener('visibilitychange',active)
  if(enabled)toggle()
  return {get on(){return !off},toggle,update,destroy(){
    document.removeEventListener('visibilitychange',active)
    ctx?.close().catch(()=>{})
  }}
}
