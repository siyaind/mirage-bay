import * as T from 'three'
import {zone} from './plaza.js'
const {cos,sin,atan2,hypot,min,max}=Math
const clamp=(n,a,b)=>max(a,min(n,b))
const angle=(n,target,f)=>n+atan2(sin(target-n),cos(target-n))*f
export function controller(game,hero,shadow,canvas,sonic){
 const {camera,position:p,solids}=game
 const keys=new Set(),joy={x:0,y:0}
 let yaw=0, pitch=-.004,travel=0,velY=0,heading=Math.PI,orbit=5.1,distance=5,run=false,eye=false,route=[],end=null,paused=false
 let lastJump=-1,clock=0,turnAfter=0,step=0,destination='',idle=false
 const camTarget=new T.Vector3()
 // Named walks end looking at the attraction. A manual camera turn takes priority.
 const views={'Aurora Casino':[-.36,.06],'Royal Derby':[.36,.117],'Marina Walk':[3.89,.06],'Sunset Point':[.205,-.08],'Diamond Fountain':[0,-.065]}
 let facing=null
 const drag={id:-1}
 const cells=new Map()
 for(const s of solids){
   const r=(s.r??hypot(s.w,s.d))+1
   for(let x=Math.floor((s.x-r)/6);x<=Math.floor((s.x+r)/6);x++)for(let z=Math.floor((s.z-r)/6);z<=Math.floor((s.z+r)/6);z++){
     const k=x*100+z;if(!cells.has(k))cells.set(k,[]);cells.get(k).push(s)
   }
 }
 const neighbors=(x,z)=>cells.get(Math.floor(x/6)*100+Math.floor(z/6))||[]
 function inside(x,z,s,r) {
   const a=x-s.x,b=z-s.z
   if(s.r)return a*a+b*b<(s.r+r)**2
   const dx=max(Math.abs(a*s.a-b*s.b)-s.w,0),dz=max(Math.abs(a*s.b+b*s.a)-s.d,0)
   return dx*dx+dz*dz<r*r
 }
 function valid(x,z,r=.46){
   return Math.abs(x)<52.1&&z>-51.1&&z<39.1&&!neighbors(x,z).some(s=>inside(x,z,s,r))
 }
 function move(dx,dz){
   // Resolve wall normals in local space so diagonal facades slide smoothly.
   let x=clamp(p.x+dx,-52.05,52.05),z=clamp(p.z+dz,-51.05,39.05)
   const radius=.365
   for(let n=0;n<2;n++)for(const s of neighbors(x,z)){
     const a=x-s.x,b=z-s.z
     if(s.r){
       const l=hypot(a,b)
       if(l>0&&l<s.r+radius){const k=(s.r+radius-l)/l;x+=a*k;z+=b*k}
     }else{
       const u=a*s.a-b*s.b,w=a*s.b+b*s.a
       const dd=u-clamp(u,-s.w,s.w),dh=w-clamp(w,-s.d,s.d)
       const l=hypot(dd,dh)
       if(l>0&&l<radius){const k=(radius-l)/l;x+=(dd*s.a+dh*s.b)*k;z+=(dh*s.a-dd*s.b)*k}
     }
   }
   p.x=x;p.z=z
 }
 function clearLine(x,z,xx,zz) {
   const n=Math.ceil(hypot(xx-x,zz-z)*5)
   for(let i=1;i<=n;i++)if(!valid(x+(xx-x)*i/n,z+(zz-z)*i/n,.4))return false
   return true
 }
 // A compact grid route search also powers walking to a place from the map.
 function path(tx,tz){
   const step=.6, from=[p.x,p.z],queue=[from],prev=[-1],seen=new Set()
   let closest=0,best=Infinity
   const dirs=[[1,0],[-1,0],[0,1],[0,-1],[1,1],[1,-1],[-1,1],[-1,-1]]
   for(let i=0;i<queue.length&&i<30000;i++){
     const [x,z]=queue[i],d=hypot(tx-x,tz-z)
     if(d<best){closest=i;best=d}
     if(d<.46)break
     for(const dir of dirs){
       const a=x+dir[0]*step,b=z+dir[1]*step,id=Math.round(a/step)*500+Math.round(b/step)
       if(seen.has(id)||!valid(a,b)||!valid((a+x)/2,(b+z)/2,.4))continue
       seen.add(id);queue.push([a,b]);prev.push(i)
     }
   }
   const raw=[]
   for(let n=closest;n>0;n=prev[n])raw.push(queue[n])
   raw.push(from)
   const result=[]
   for(let i=raw.length-1;i>0;){
     let j=0
     while(j<i-1&&!clearLine(...raw[i],...raw[j]))j++
     result.push(raw[j]);i=j
   }
   return result
 }
 function cancel(){facing=null;route=[];end=null;destination='';idle=false}
 function go(x,z,title='Waypoint'){
   cancel();route=path(x,z)
   if(route.length){end=route.at(-1);destination=title;turnAfter=0;idle=false}
 }
 const first=()=>{facing=null;eye=!eye;pitch=.06;distance=5}
 const jump=()=>{if(!paused&&p.y<=0&&clock-lastJump>.39){velY=6.3;lastJump=clock;sonic.jump()}}
 function reset(){
    p.set(0,0,21.5);cancel();eye=false;orbit=5.1;pitch=-.004;distance=5.1;yaw=0;heading=Math.PI;velY=0;travel=0
 }
 reset()
 function clear(){keys.clear();joy.x=joy.y=0;drag.id=-1}
 const down=k=>Number(keys.has(k))
 window.addEventListener('blur',clear)
 document.addEventListener('keydown',e=>{
   if(e.altKey||e.ctrlKey||e.metaKey||paused||(e.code==='KeyE'&&game.near))return
   if(e.code==='Space'&&e.target.closest?.('button')&&e.target.matches(':focus-visible'))return
   if(!['KeyW','KeyA','KeyS','KeyD','ArrowUp','ArrowDown','ArrowRight','ArrowLeft','ShiftLeft','ShiftRight','Space','KeyQ','KeyE','KeyC','KeyR'].includes(e.code))return
   e.preventDefault();keys.add(e.code)
   if(e.code==='KeyQ'||e.code==='KeyE'){facing=null;turnAfter=clock+1.1}
   if(!e.repeat){if(e.code==='Space')jump();if(e.code==='KeyC')first();if(e.code==='KeyR')reset()}
 })
 document.addEventListener('keyup',e=>keys.delete(e.code))
 canvas.addEventListener('contextmenu',e=>e.preventDefault())
 canvas.addEventListener('wheel',e=>{e.preventDefault();orbit=clamp(orbit+e.deltaY*.006,2.6,8.6)},{passive:false})
 canvas.addEventListener('pointerdown',e=>{
   if(paused||drag.id>=0)return
   canvas.setPointerCapture(e.pointerId);canvas.focus({preventScroll:true})
   Object.assign(drag,{id:e.pointerId,x:e.clientX,y:e.clientY,moved:0})
 })
 canvas.addEventListener('pointermove',e=>{
   if(drag.id!==e.pointerId||paused)return
   const x=e.clientX-drag.x,y=e.clientY-drag.y;drag.x=e.clientX;drag.y=e.clientY
   drag.moved+=Math.abs(x)+Math.abs(y)
   facing=null;yaw-=x*(e.pointerType==='touch'?.007:.0044);pitch=clamp(pitch-y*.004,-.38,.82);turnAfter=clock+1.1
 })
 canvas.addEventListener('lostpointercapture',()=>drag.id=-1)
 canvas.addEventListener('pointerup',e=>{
   if(drag.id!==e.pointerId)return
   drag.id=-1
   if(drag.moved>7||paused||e.button!==0)return
   const ray=new T.Raycaster(),r=canvas.getBoundingClientRect()
   ray.setFromCamera(new T.Vector2(2*(e.clientX-r.left)/r.width-1,1-2*(e.clientY-r.top)/r.height),camera)
   const hit=ray.ray.intersectPlane(new T.Plane(new T.Vector3(0,1,0),0),new T.Vector3())
   if(hit&&hit.distanceTo(p)<72){game.manual?.();go(hit.x,hit.z)}
 })
 function update(dt,t){
   clock=t
   const k=1-Math.exp(-dt*14)
   let x=paused?0:down('KeyD')-down('KeyA')+down('ArrowRight')-down('ArrowLeft')+joy.x
   let y=paused?0:down('KeyW')-down('KeyS')+down('ArrowUp')-down('ArrowDown')+joy.y
   if(down('KeyE')||down('KeyQ')){turnAfter=clock+1.1;facing=null}
   yaw+=(down('KeyE')-down('KeyQ'))*dt*2.3
   let l=hypot(x,y),v=0,dx=0,dz=0
   if(l>.12){
     game.manual?.();cancel();dx=(x*cos(yaw)+y*sin(yaw))/l;dz=(x*sin(yaw)-y*cos(yaw))/l
     v=min(1,l)*(run||down('ShiftLeft')||down('ShiftRight')?8.3:4.4)
   }else if(route.length&&!paused){
     const [ax,az]=route[0],d=hypot(ax-p.x,az-p.z)
     if(d<.25){
       route.shift()
       if(!route.length){
         const view=views[destination]
         cancel()
         if(view&&turnAfter<clock&&drag.id<0)facing=view
         sonic.bell();game.arrive?.()
       }
     }
     else{
       dx=(ax-p.x)/d;dz=(az-p.z)/d;v=min(6.8,d/max(dt,.01))
       if(turnAfter<clock&&drag.id<0)yaw=angle(yaw,atan2(dx,-dz),1-Math.exp(-dt*4))
     }
   }
   if(facing){
     const a=1-Math.exp(-dt*4.6)
     yaw=angle(yaw,facing[0],a)
     pitch+=(facing[1]-pitch)*a
     heading=angle(heading,Math.PI-facing[0],a)
     if(Math.abs(Math.sin(yaw-facing[0]))<.001&&Math.abs(pitch-facing[1])<.001)facing=null
   }
   const bx=p.x,bz=p.z
   const n=Math.max(1,Math.ceil(v*dt/.13))
   for(let i=0;i<n;i++)move(dx*v*dt/n,dz*v*dt/n)
   const actual=hypot(bx-p.x,bz-p.z)
   if(route.length&&v>0&&actual<.001){if(!idle)idle=clock;else if(clock-idle>.65)cancel()}else idle=false
   travel+=((dt?actual/dt:0)-travel)*k
   if(v>0)heading=angle(heading,atan2(dx,dz),1-Math.exp(-dt*21))
   hero.root.rotation.y=heading
   velY-=dt*19;p.y=max(0,p.y+velY*dt);if(!p.y)velY=0
   if(actual&&p.y===0){step+=actual;if(step>1.42){sonic.step();step=0}}
   hero.root.position.copy(p);hero.root.position.y+=.055
   shadow.position.set(p.x,.087,p.z);shadow.material.opacity=.66-p.y*.33
   hero.update(t,travel,p.y>.04)
   const insideCasino=zone(p.x,p.z)==='Aurora Casino'
   const isHall=insideCasino||zone(p.x,p.z)==='Royal Derby'
   const tilt=isHall?Math.min(pitch,.39):pitch
   const dy=Math.sin(tilt),cr=Math.cos(tilt)
   const a=sin(yaw),b=cos(yaw)
   camTarget.set(p.x,2.14+p.y*.58,p.z)
   let far=eye?0:Math.min(orbit,isHall?4.65:10)
   if(!eye) {
     for(let d=.14;d<=far;d+=.115){
       const u=p.x-a*cr*d,w=p.z+b*cr*d,h=camTarget.y+dy*d
       if(neighbors(u,w).some(s=>s.h+.2>h&&inside(u,w,s,.21))){far=max(.05,d-.19);break}
     }
   }
   distance=min(distance+dt*6,far)
   hero.root.visible=distance>.98
   camera.position.set(p.x-a*distance*cr,max(.28,eye?1.71+p.y:camTarget.y+dy*distance),p.z+b*distance*cr)
   const look=eye?tilt:tilt+.022
   camera.rotation.order='YXZ';camera.rotation.set(-look,-yaw,0)
   camera.updateMatrixWorld()
 }
 function place(x,z,angle){
   clear();cancel();p.set(x,0,z);velY=0;travel=0
   yaw=angle;heading=Math.PI-yaw;pitch=.07;eye=false;distance=4.55
   hero.root.position.set(x,.055,z);hero.root.rotation.y=heading
 }
 return {update,go,cancel,jump,reset,first,joy,clear,place,
   set sprint(b){run=b},get yaw(){return yaw},get eye(){return eye},
   get path(){return route},get target(){return end},get name(){return destination},
   set paused(v){paused=v;clear()},get paused(){return paused}}
}

