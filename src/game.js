import * as T from 'three'
import {kit,batch,spot} from './kit.js'
import {plaza,sites} from './plaza.js'
import {person} from './people.js'
import {atmosphere} from './sky.js'
import {casino} from './casino.js'
import {derby} from './derby.js'
import {marina} from './marina.js'
import {horizon} from './horizon.js'
import {controller} from './walk.js'
import {sonic} from './sound.js'
import {resort} from './resort.js'
import {hud} from './hud.js'
const el=id=>document.getElementById(id)
function loadingError(e) {
 console.error(e)
 el('loading').classList.remove('loaded')
 el('loadtext').textContent="This 3D map needs WebGL 2. Try opening it in a current browser with hardware acceleration turned on."
}
function start() {
 const canvas=el('view')
 const ctx=canvas.getContext('webgl2',{alpha:false,antialias:true,powerPreference:'high-performance'})
 if(!ctx)throw Error('No WebGL2')
 const ext=ctx.getExtension('WEBGL_debug_renderer_info')
 const software=ext&&/swiftshader|llvmpipe|softpipe|software|basic render driver|lavapipe/i.test(ctx.getParameter(ext.UNMASKED_RENDERER_WEBGL))
 const renderer=new T.WebGLRenderer({canvas,context:ctx,antialias:true})
 const scene=new T.Scene(),camera=new T.PerspectiveCamera(53,1,.136,440)
 const game={now:()=>Date.now(),renderer,scene,camera,software,ticks:[],solids:[],position:new T.Vector3()}
 let scale=1
 function resize(){
   const w=innerWidth,h=innerHeight
   const pixelLimit=software?820000:2650000
   const dpi=Math.min(devicePixelRatio,Math.sqrt(pixelLimit/(w*h)),2)*scale
   game.paint=true
   renderer.setSize(Math.max(2,Math.round(w*dpi)),Math.max(2,Math.round(h*dpi)),false)
   camera.aspect=w/h
   camera.fov=T.MathUtils.clamp(89-17*camera.aspect,56,82)
   camera.updateProjectionMatrix()
 }
 window.addEventListener('resize',resize);resize()
 atmosphere(game)
 for(const [f,where,shadow,chunk] of [[plaza,[],true,22],[casino,sites.casino,true,24],[derby,sites.derby,true,26],[marina,[],false,50],[horizon,[],false,1024]]){
   const v=kit(game,...where);f(v,game);batch(v.g,shadow,chunk)
 }
 const hero=person()
 const shadow=spot(0,.08,0,1.65,1.12,'#311934',.67)
 scene.add(hero.root,shadow)
 const input=controller(game,hero,shadow,canvas,sonic)
 const drawHud=hud(game,input,sonic)
 const resortTick=resort(game,input,hero,shadow,sonic)
 const routes=[
  [[-21,8],[-10,8]],[[24,10],[10,10]],[[30.4,15],[31,24]],[[5.2,19],[5.2,3]],[[16,35],[40,35]],
  [[-4.25,3],[-4.25,-16]],[[3.3,-14],[3.3,2]],[[-32,22],[-16,22]],
  [[-19,31],[-9,31]],[[-15,-2],[-23.6,-24]],[[15,-2],[20,-15]],
  [[-29,4],[-29,4]],[[12,3],[12,3]],[[12.9,3.35],[12.9,3.35]],[[31,-3],[31,-3]]
 ]
 for(let i=0;i<routes.length;i++){
    const npc=person(1+i%8)
    const [[x,z],[a,b]]=routes[i],l=Math.hypot(x-a,z-b),speed=.93+i%3*.22
    const shade=spot(0,.082,0,1.29,.87,'#2b1732',.54)
    scene.add(npc.root,shade)
    game.ticks.push(t=>{
      const u=(t*speed/(l||1)+i*.386+.38)%2,step=Math.min(u,2-u)
      const px=x+(a-x)*step,pz=z+(b-z)*step
      const d=Math.hypot(game.position.x-px,game.position.z-pz)
      npc.root.visible=shade.visible=d<(software?27:48)&&d>.79
      if(!npc.root.visible)return
      npc.root.position.set(px,.051,pz);shade.position.set(px,.078,pz)
      npc.root.rotation.y=l?Math.atan2(a-x,b-z)+(u>1?Math.PI:0):i%2?1.8:-1.6
      npc.update(t,l?speed:0,false)
    })
 }
 const clock=new T.Clock()
 let time=0,first=true,steps=0,secs=0
 function frame(){
   const dt=Math.min(.40,clock.getDelta())
   if(document.hidden){requestAnimationFrame(frame);return}
   const painting=game.playing&&(!game.pauseWorld||game.paint)
   if(!input.paused||first||painting||game.paint) {
     game.paint=false
     // Keep jumping, camera smoothing and path following stable on slower devices.
     const slices=Math.max(1,Math.ceil(dt*45))
     for(let i=0;i<slices;i++){
        time+=dt/slices
        if(!game.playing&&!input.paused)input.update(dt/slices,time)
     }
     resortTick(time,dt)
     for(const f of game.ticks)f(time,dt)
     renderer.render(scene,camera)
     drawHud(time)
     if(first){
        console.info('Scene ready',renderer.info.render.calls,'draws',renderer.info.render.triangles,'triangles',software?'software':'GPU')
        first=false;el('loading').classList.add('loaded')
     }else if(++steps>5){
        secs+=dt
        if(steps>=35||(software&&steps>=10&&secs>1.18)){
           if(secs>1.18&&scale>.65){scale-=.125;resize()}
           else if(secs<.59&&scale<1){scale+=.125;resize()}
           steps=0;secs=0
        }
     }
   }
   requestAnimationFrame(frame)
 }
 canvas.addEventListener('webglcontextlost',e=>{e.preventDefault();loadingError('Graphics context lost')})
 canvas.addEventListener('webglcontextrestored',()=>location.reload())
 document.addEventListener('visibilitychange',()=>clock.getDelta())
 requestAnimationFrame(frame)
}
try{start()}catch(e){loadingError(e)}

