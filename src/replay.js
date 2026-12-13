import {createElement,ArrowLeft,Clapperboard,Crosshair,Eye,Orbit,Trophy,SkipForward,RotateCcw,Sunset,CloudRain,Wind,CloudFog,Volume2,VolumeX} from 'lucide'
import {broadcast} from './games/derby.js'
import {runState} from './derby.js'
import {raceLights} from './replayScene.js'
import {raceSound} from './replaySound.js'
import {sonic} from './sound.js'

const racers=['Ruby Rush','Blue Comet','Gold Dust','Jade Moon']
const silks=['#d62550','#2364dc','#d77513','#02795d']
const cameras=[['TV',Clapperboard],['Chase',Crosshair],['Rail',Eye],['Sky',Orbit]]
const conditions=[['Sunset',Sunset],['Rain',CloudRain],['Wind',Wind],['Mist',CloudFog]]
const icon=g=>createElement(g).outerHTML
const lanes=[0,1,2,3]
const badges=i=>`<span class="rd-number" style="--silk:${silks[i]}">${i+1}</span>`

// Only the winning runner is authenticated by Zama. Every camera and every
// viewer of this round sees the same illustrative pace changes.
function illustration(winner,round) {
  let seed=173
  for(const ch of String(round))seed=Math.imul(seed^ch.charCodeAt(0),16777619)>>>0
  const random=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296)
  const keys=[[0,0,0,0]]
  let leader=Math.floor(random()*4)
  for(let leg=0;leg<6;leg++){
    leader=(leader+1+Math.floor(random()*3))%4
    keys.push(lanes.map(i=>i===leader?13+Math.floor(random()*8):-12+Math.floor(random()*19)))
  }
  const order=lanes.filter(i=>i!==winner)
  for(let j=2;j>0;j--){
    const k=Math.floor(random()*(j+1))
    ;[order[j],order[k]]=[order[k],order[j]]
  }
  // One rival has a small advantage on the turn into the home straight.
  keys.push(lanes.map(i=>i===winner?-4:i===order[0]?6:-3))
  keys.push(lanes.map(i=>i===winner?0:-10-order.indexOf(i)*10))
  return {start:0,carry:[0,0,0,0],keys}
}

export function replay(root,game,{winner,round,practice,horse},onDone){
  const win=Number(winner)
  if(!lanes.includes(win))throw Error('A confirmed winner is required.')
  const pick=lanes.includes(Number(horse))?Number(horse):null
  const weather=Math.abs(Math.trunc(Number(round)||0))%4
  const [label,glyph]=conditions[weather]
  const saved=game.overrideTrack,paused=game.pauseWorld
  const track=illustration(win,round)
  const scene=document.createElement('div')
  scene.className='rd-world mr-replay'
  scene.innerHTML=`
    <div class="rd-score rd-glass">
      <div class="rd-cup">${icon(glyph)}Midnight Derby</div>
      <div class="rd-watch"><strong></strong><span></span></div>
      <div class="rd-fill"><span></span></div>
    </div>
    <div class="rd-cameras rd-glass">
      ${cameras.map(([name,symbol],i)=>`<button data-mr-camera="${i}" title="${name} camera" aria-label="${name} camera">${icon(symbol)}<span>${name}</span></button>`).join('')}
      <button data-mr-action="audio" title="Race audio" aria-label="Race audio"></button>
    </div>
    <div class="mr-conditions">${label} · ${practice?'Local simulation':'Zama replay'}</div>
    <div class="rd-marker" hidden></div>
    <div class="rd-panel rd-glass">
      <div class="mr-call">
        <span class="mr-phase"></span>
        <strong class="mr-story"></strong>
      </div>
      <div class="mr-order" role="group" aria-label="Select a runner to follow">
       ${racers.map((name,i)=>`<button data-mr-lane="${i}" title="Follow ${name}" aria-label="Follow ${name}">
          <span class="mr-rank"></span>${badges(i)}
          <span class="mr-runner">${name}</span>${pick===i?'<b>You</b>':''}
        </button>`).join('')}
      </div>
      <div class="mr-tools">
        <button data-mr-action="back">${icon(ArrowLeft)}Back to ticket</button>
        <div class="mr-caption">${practice?'Local simulation · Illustrative race':'Illustrative race · Zama verifies only the winner'}</div>
        <button data-mr-action="skip">${icon(SkipForward)}See finish</button>
        <button data-mr-action="again" hidden>${icon(RotateCcw)}Replay</button>
      </div>
    </div>`
  root.append(scene)
  const $=sel=>scene.querySelector(sel)
  const options=scene.querySelectorAll('[data-mr-camera]')
  const choices=scene.querySelectorAll('[data-mr-lane]')
  const skip=$('[data-mr-action=skip]'),again=$('[data-mr-action=again]')
  const phase=$('.rd-watch strong'),clock=$('.rd-watch span'),fill=$('.rd-fill span')
  const call=$('.mr-story'),tag=$('.mr-phase'),marker=$('.rd-marker')
  const sound=raceSound(sonic.enabled),audio=$('[data-mr-action=audio]')
  let mode=0,stopped=false,ended=false,focus=pick??0
  let anchor=performance.now()+2700,hiddenAt=0,sec=-2.7,finishAge=0,lastOrder='',lastTag=''
  const slowStart=20.3,photoRate=.39
  const finalTime=slowStart+(21.3-slowStart)/photoRate
  function setCamera(index,runner=focus){
    focus=runner;mode=index
    options.forEach((b,i)=>b.setAttribute('aria-pressed',String(i===mode)))
    choices.forEach((b,i)=>b.setAttribute('aria-pressed',String(i===focus)))
    marker.innerHTML=`<span class="rd-horse-label" style="--silk:${silks[focus]}">#${focus+1} ${racers[focus]}</span>`
  }
  function soundIcon(){
    audio.innerHTML=icon(sound.on?Volume2:VolumeX)
    audio.setAttribute('aria-pressed',String(sound.on))
  }
  function visibility(){
    if(document.hidden)hiddenAt=performance.now()
    else if(hiddenAt){anchor+=performance.now()-hiddenAt;hiddenAt=0}
  }
  function update(){
    if(stopped||ended)return
    const elapsed=((hiddenAt||performance.now())-anchor)/1000
    // Compress the last metre into a slow motion finish, then hold the
    // image with the entire field clear of the line. The main clock is untouched.
    sec=elapsed<slowStart?elapsed:Math.min(21.84,slowStart+(elapsed-slowStart)*photoRate)
    finishAge=Math.max(0,elapsed-finalTime)
    const now=game.now()
    track.start=now-sec*1000
    const r=lanes.map(i=>runState(track,now,i))
    const order=lanes.slice().sort((a,b)=>r[b].fraction-r[a].fraction)
    const leading=order[0],name=racers[leading]
    const progress=Math.max(0,Math.min(1,r[leading].fraction/2))
    const done=sec>=21.3
    if(again.hidden===done){
      again.hidden=!done;skip.hidden=done
      scene.classList.toggle('mr-won',done)
      if(done)setCamera(mode,win)
      cam.dirty()
    }
    const ranked=order.join()
    if(ranked!==lastOrder){
      lastOrder=ranked
      choices.forEach((b,i)=>{
        const rank=order.indexOf(i)
        b.style.order=rank
        b.querySelector('.mr-rank').textContent=rank+1
      })
    }
    let title='Lap 1 of 2',caption='Opening turn',story=name+' leads the field'
    if(done){
      title='Winner';caption='Finish';story=racers[win]+' wins'+(pick===win?' · Your pick':'')
    }else if(sec<0){
      title='At the gate';caption='Ready'
      story=pick!==null?'You backed '+racers[pick]:'The field is set'
    }else if(sec<1.7){caption='Break';story='All four are away'}
    else if(sec>=slowStart){title='Photo finish';caption='Slow motion';story='Down to the wire'}
    else if(sec>=18.5){title='Final turn';caption='Last stretch';story='The field closes in'}
    else if(sec>=15){title='Lap 2 of 2';caption='Back straight';story=name+' takes the lead'}
    else if(progress>=.5){title='Lap 2 of 2';caption='Bell lap';story=name+' in front'}
    else if(sec>=8){caption='First lap';story='One more bend before the bell'}
    else if(sec>=4.6){caption='Back straight';story=name+' moves ahead'}
    if(lastTag!==caption){
      lastTag=caption
      if(done)tag.innerHTML=icon(Trophy)+'Winner'
      else tag.textContent=caption
      cam.dirty()
    }
    if(phase.textContent!==title)phase.textContent=title
    if(call.textContent!==story)call.textContent=story
    clock.textContent=sec<0?String(Math.ceil(-sec)):Math.min(21.3,sec).toFixed(1)+'s'
    fill.style.transform=`scaleX(${progress})`
    cam.frame(track,mode,focus,mode===1||mode===3||(!done&&focus===pick)||done)
    sound.update(sec,finishAge)
  }
  function click(e){
    const b=e.target.closest('button')
    if(!b||ended||stopped)return
    if(b.dataset.mrCamera!==undefined)setCamera(Number(b.dataset.mrCamera))
    if(b.dataset.mrLane!==undefined)setCamera(1,Number(b.dataset.mrLane))
    switch(b.dataset.mrAction){
      case 'back':ended=true;onDone();return
      case 'skip':anchor=Math.min(anchor,performance.now()-slowStart*1000);setCamera(0);break
      case 'audio':sound.toggle();soundIcon();break
      case 'again':anchor=performance.now()+2700;setCamera(0,pick??0);break
    }
    update()
  }
  const decor=raceLights(game,weather)
  const cam=broadcast({world:game,now:()=>game.now()},root)
  // Advance first, before any rig reads the course. Decor follows the final
  // broadcast camera. Store both callbacks for exact teardown on early exits.
  const after=()=>{
    if(mode===0&&sec>=21.57)decor.portrait(runState(track,game.now(),win),finishAge-.69,marker)
    decor.frame(sec>=21.3?21.3+finishAge:sec,performance.now()/1000)
  }
  game.overrideTrack=track;game.pauseWorld=false
  game.ticks.unshift(update);game.ticks.push(after)
  scene.addEventListener('click',click)
  document.addEventListener('visibilitychange',visibility)
  setCamera(0);soundIcon();update()
  return function stop(){
    if(stopped)return
    stopped=true
    document.removeEventListener('visibilitychange',visibility)
    scene.removeEventListener('click',click)
    for(const f of [update,after]){
      const i=game.ticks.indexOf(f)
      if(i!==-1)game.ticks.splice(i,1)
    }
    sound.destroy();cam.destroy();decor.destroy()
    game.pauseWorld=paused
    if(game.overrideTrack===track){
      if(saved===undefined)delete game.overrideTrack
      else game.overrideTrack=saved
    }
    scene.remove()
  }
}
