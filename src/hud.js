import {createElement, Volume2, VolumeX, Camera, Maximize, Minimize, CircleHelp, X, RotateCcw, Eye, Mouse, Map as MapIcon, MapPin, Palmtree, ChevronsUp, ArrowUpFromLine, ChevronRight} from 'lucide'
import {zone} from './plaza.js'
import {charts,stops} from './map.js'

const icon=n=>createElement(n).outerHTML
const el=id=>document.getElementById(id)
const btn=(id,symbol,title)=>`<button id="${id}" title="${title}" aria-label="${title}">${icon(symbol)}</button>`
const key=k=>`<kbd>${k}</kbd>`
const walkKeys=['W','A','S','D'].map(key).join('')
const label=(id,name)=>el(id).title=el(id).ariaLabel=name
const commands=[
  ['Games','G'],['Play nearby game','E'],['Move',walkKeys+' or arrows'],['Look around','Drag or Q / E'],['Walk to a spot','Click the ground'],['Sprint','Hold Shift'],['Jump','Space'],['Zoom','Scroll'],['Switch camera','C'],['District map','M'],['Cancel route','Esc'],['Back to the plaza','R']
]
export function hud(game,input,sonic){
 const p=game.position
 el('interface').innerHTML=`
 <div id="place" class="glass"><div class="sun">${icon(Palmtree)}</div><div><b>Mirage Bay</b><strong id="zone">Palm Plaza</strong></div></div>
 <nav>${btn('audio',VolumeX,'Turn sound on')+btn('camera',Camera,'First-person view (C)')+btn('expand',Maximize,'Enter fullscreen')+btn('help',CircleHelp,'Controls (H)')}</nav>
 <button id="radar" aria-label="Open district map (M)" title="District map (M)"><canvas id="mini" width="512" height="512"></canvas><b>N</b><span>${icon(MapIcon)}${key('M')}</span></button>
 <div class="glass" id="hints"><span>${walkKeys} Move</span><span>${key('Shift')} Sprint</span><span>${key('Space')} Jump</span><span>${icon(Mouse)} Drag to look</span></div>
 <button id="route" class="glass" title="Cancel route" hidden>${icon(MapPin)} <span></span> ${icon(X)}</button>
 <div id="stick" class="mobile"><div></div></div>
 <div id="actions" class="mobile">${btn('sprint',ChevronsUp,'Toggle sprint')+btn('jump',ArrowUpFromLine,'Jump')}</div>
 <dialog id="panel" aria-labelledby="heading">
   <header><div><b>Mirage Bay</b><h2 id="heading"></h2></div>${btn('close',X,'Close')}</header>
   <section id="atlas"><canvas id="large" width="900" height="900" aria-label="Map of Mirage Bay"></canvas>
     <div id="stops"><p>Choose a stop to walk there.</p>
     ${stops.map(([name,x,z,s,col],i)=>`<button data-stop="${i}"><span style="background:${col}">${icon(s)}</span><strong>${name}</strong>${icon(ChevronRight)}</button>`).join('')}</div>
   </section>
   <section id="guide"><div id="keys">${commands.map(([a,b])=>`<div><span>${a}</span><span>${b}</span></div>`).join('')}</div>
   <div id="touchHelp"><p>Use the left stick to walk. Drag the scene to look around, or tap the ground to walk there.</p><p>Use the arrows on the right to toggle sprint and jump. Tap the camera to change the view.</p></div>
   <p>Pick a destination on the minimap to walk there automatically. Move manually to take over.</p>
   <p>This project is not audited, endorsed or operated by Zama. Use at your own risk.</p>
   <div id="options"><button id="reset">${icon(RotateCcw)} Back to plaza</button><button id="find">${icon(MapIcon)} District map</button></div></section>
 </dialog>`
 const panel=el('panel'),canvas=el('view'),route=el('route'),knob=el('stick').firstElementChild
 let current='',run=false,joyId,eye=false,lastRoute=''
 const focus=()=>canvas.focus({preventScroll:true})
 function release(){joyId=null;input.joy.x=input.joy.y=0;knob.style.transform=''}
 function close(){
   if(panel.open)panel.close()
   input.paused=false;current='';focus()
 }
 function choose([name,x,z]){
   close();game.manual?.();input.go(x,z,name)
 }
 const draw=charts(input,p,el('mini'),el('large'),choose)
 function open(which){
   if(current===which)return close()
   input.paused=true;release();current=which
   const map=which==='map'
   el('heading').textContent=map?'District map':'Controls'
   el('atlas').hidden=!map;el('guide').hidden=map
   if(map)draw(true)
   if(!panel.open)panel.showModal()
 }
 panel.oncancel=e=>{e.preventDefault();close()}
 panel.onclick=e=>{if(e.target===panel){
   const r=panel.getBoundingClientRect()
   if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)close()
 }}
 el('close').onclick=close
 el('find').onclick=el('radar').onclick=()=>open('map')
 el('help').onclick=()=>open('help')
 el('reset').onclick=()=>{close();input.reset()}
 el('stops').querySelectorAll('button').forEach(b=>b.onclick=()=>choose(stops[b.dataset.stop]))
 el('camera').onclick=()=>{input.first();focus()}
 el('audio').onclick=async()=>{
    focus();await sonic.toggle()
    el('audio').innerHTML=icon(sonic.enabled?Volume2:VolumeX)
    label('audio',sonic.enabled?'Turn sound off':'Turn sound on')
    el('audio').classList.toggle('active',sonic.enabled)
 }
 if(!document.fullscreenEnabled)el('expand').hidden=true
 el('expand').onclick=async()=>{
    focus()
    try{if(document.fullscreenElement)await document.exitFullscreen()
    else await document.documentElement.requestFullscreen()}catch{el('expand').hidden=true}
 }
 document.addEventListener('fullscreenchange',()=>{
    el('expand').innerHTML=icon(document.fullscreenElement?Minimize:Maximize)
    label('expand',document.fullscreenElement?'Exit fullscreen':'Enter fullscreen')
 })
 route.onclick=()=>{game.manual?.();input.cancel();focus()}
 document.addEventListener('keydown',e=>{
   if(e.altKey||e.ctrlKey||e.metaKey||e.repeat||game.layer)return
   if(e.code==='KeyM')open('map')
   if(e.code==='KeyH'||e.key==='?')open('help')
   if(e.key==='Escape'&&!panel.open)input.cancel()
 })
 const stick=el('stick')
 const steer=e=>{
   if(e.pointerId!==joyId)return
   const r=stick.getBoundingClientRect(),x=e.clientX-r.left-r.width/2,y=e.clientY-r.top-r.height/2
   const rad=r.width*.32,l=Math.max(rad,Math.hypot(x,y))
   input.joy.x=x/l;input.joy.y=-y/l
   knob.style.transform=`translate(${x/l*rad}px,${y/l*rad}px)`
 }
 stick.onpointerdown=e=>{if(joyId!=null)return;joyId=e.pointerId;stick.setPointerCapture(joyId);steer(e)}
 stick.onpointermove=steer
 stick.onlostpointercapture=stick.onpointercancel=stick.onpointerup=e=>{if(e.pointerId===joyId)release()}
 window.addEventListener('blur',release)
 el('sprint').onclick=()=>{run=!run;input.sprint=run;el('sprint').classList.toggle('active',run);focus()}
 el('jump').onpointerdown=e=>{e.preventDefault();input.jump()}
 return ()=>{
    const location=zone(p.x,p.z)
    if(el('zone').textContent!==location)el('zone').textContent=location
    if(eye!==input.eye){
       eye=input.eye;el('camera').innerHTML=icon(eye?Eye:Camera)
       label('camera',eye?'Third-person view (C)':'First-person view (C)')
    }
    let dest=''
    if(input.target) {
       let total=0,x=p.x,z=p.z
       for(const [a,b] of input.path){total+=Math.hypot(a-x,b-z);x=a;z=b}
       dest=input.name+' · '+Math.ceil(total)+' m'
    }
    if(lastRoute!==dest){
       route.hidden=!dest;route.querySelector('span').textContent=dest
       lastRoute=dest
    }
    draw(false)
 }
}
