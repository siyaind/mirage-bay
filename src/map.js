import {createElement, Spade, Flag, Diamond, Anchor, Sunset} from 'lucide'

export const stops=[
  ['Aurora Casino',-20.65,-17,Spade,'#ff5896'],
  ['Royal Derby',20.73,-17.25,Flag,'#42dbac'],
  ['Diamond Fountain',0,6,Diamond,'#ffbf5c'],
  ['Marina Walk',0,37,Anchor,'#42bcfa'],
  ['Sunset Point',0,-43,Sunset,'#c88afa']
]

function landscape(){
 const base=document.createElement('canvas')
 base.width=base.height=1024
 const c=base.getContext('2d'), k=1024/144
 c.scale(k,k);c.translate(72,78)
 function box(x,z,w,d,r,f,s='',l=.45) {
   c.beginPath();c.roundRect(x-w/2,z-d/2,w,d,r)
   if(f){c.fillStyle=f;c.fill()}
   if(s){c.strokeStyle=s;c.lineWidth=l;c.stroke()}
 }
 const ring=(x,z,r,fill,s,w)=>box(x,z,2*r,2*r,r,fill,s,w)
 const ship=(x,z,a,size)=>{
   c.save();c.translate(x,z);c.rotate(a);c.scale(size,size)
   box(0,0,5,11,[4,4,.7,.7],'#7195b0');box(0,.5,3.9,5.8,1,'#43607f');box(0,.5,2.6,3,.4,'#85a9be');c.restore()
 }
 c.fillStyle='#135378';c.fillRect(-72,-78,144,144)
 for(let i=-75;i<67;i+=3)for(let j=-72;j<72;j+=7){
   c.fillStyle=i%2?'#296d8866':'#328ba655';c.fillRect(j+(i%2)*3.5,i,3,.28)
 }
 for(let i=0;i<3;i++)box(0,-6,110+i*5,96+i*5,4+i*2,'','#41b9cd77',.4)
 box(0,-6,106,92,2,'#555877','#84dbda',.7)
 box(0,-6,101,87,1,'#3a425e','#a2acc7',.29)
 for(const i of [-1,1]) {
   box(i*25,20.5,34,24,1,'#2c3552','#576385')
   box(i*25,-25,34,35,1,'#303953','#576385')
   box(i*25,16,40,2,0,'#444d6d')
   box(i*25,24,40,2,0,'#444d6d')
   box(i*34,20,2,32,0,'#444d6d')
 }
 box(0,1,105,8,0,'#69718c')
 box(0,-6,9,91,0,'#69718c')
 ring(0,1,7.4,'#69718c','#a5acc1')
 ring(0,1,4.1,'#279ebe','#8bf7ff',.65)
 c.save();c.translate(-18,-10);c.rotate(-.36)
 box(0,6,5.5,13,.2,'#944f77')
 box(0,-12,32,24,1.5,'#7a426e','#ff7ba1',.67)
 box(0,-12,28,20,1.5,'#513457','#b56b87')
 box(0,-11,6,22,0,'#8b4b77')
 for (const i of [-1,1])for(let j=0;j<3;j++)box(i*9,-5-j*6,7.6,3,.6,'#99527d')
 c.restore()
 c.save();c.translate(18,-10);c.rotate(.36)
 box(0,6,5.5,13,.2,'#388184')
 box(0,-4,30,8,.7,'#235966','#67d0ae')
 box(4,-21,47,24,12,'#916258','#e7ad82',.8)
 box(4,-21,42,19,10,'','#e7ad82')
 box(4,-21,37,14,7,'#235d5c','#77dbb0',.6)
 box(0,-4,6,10,0,'#388184')
 c.restore()
 for(let s of [-1,1]){
    for(const [x,z] of [[9,16],[9,25],[28,4],[33,12],[35,24],[21,20],[5,-6],[9,34],[38,34],[5,-24],[5,-33],[5,-42],...Array.from({length:5},(_,i)=>[48,-42+i*15])]){
       ring(x*s,z,1.73,'#216061','#368e7d')
       ring(x*s-.43,z-.36,1.06,'#3aa184')
    }
    for(const x of [15,23,31])ring(x*s,26.2,1.59,'#906073','#cca0a4')
 }
 ship(-25,50,.92,1.34);ship(20,49,-1.19,1.07);ship(-2,57,.24,.8)
 return base
}

export function charts(input,p,mini,large,onChoose){
 const base=landscape(),scale=113
 const icons=stops.map(s=>{
   const image=new Image(),node=createElement(s[3])
   node.setAttribute('stroke','#141833');node.setAttribute('stroke-width','2.6')
   image.src='data:image/svg+xml;charset=utf-8,'+encodeURIComponent(node.outerHTML)
   return image
 })
 function render(canvas,big=false){
   const size=canvas.width,c=canvas.getContext('2d')
   const cx=big?0:p.x*.48,cz=big?-6:p.z*.43-4,span=big?scale:108
   const k=size/span
   c.setTransform(k,0,0,k,size*.5-cx*k,size*.5-cz*k)
   c.fillStyle='#135378';c.fillRect(cx-span/2,cz-span/2,span,span)
   c.drawImage(base,-72,-78,144,144)
   if(input.target){
      c.beginPath();c.moveTo(p.x,p.z)
      for(const [x,z] of input.path)c.lineTo(x,z)
      c.setLineDash([1,1]);c.lineCap='round';c.lineWidth=big?.65:1.1;c.strokeStyle='#faeeae';c.stroke();c.setLineDash([])
      c.beginPath();c.arc(...input.target,1.6,0,Math.PI*2);c.lineWidth=.7;c.stroke()
   }
   const r=big?3.45:6.45
   for(const [i,[name,tx,tz,icon,col]] of stops.entries()){
     let x=tx,z=i===2?1:tz
     const d=Math.hypot(x-cx,z-cz)
     if(!big&&d>span/2-7)continue
     c.beginPath();c.arc(x,z,r,0,Math.PI*2);c.fillStyle=col;c.fill();c.strokeStyle='#182444';c.lineWidth=r*.19;c.stroke()
     const img=icons[i],w=r*1.24
     if(img.naturalWidth)c.drawImage(img,x-w/2,z-w/2,w,w)
   }
   c.save();c.translate(p.x,p.z);c.rotate(input.yaw)
   const u=big?.64:1.28;c.scale(u,u)
   let beam=c.createRadialGradient(0,0,1,0,0,15);beam.addColorStop(0,'#c9f9ffb0');beam.addColorStop(1,'#c9f9ff00')
   c.fillStyle=beam;c.beginPath();c.moveTo(0,0);c.arc(0,0,15,-2.22,-.92);c.closePath();c.fill()
   c.beginPath();c.moveTo(0,-6.4);c.lineTo(4.6,4.8);c.lineTo(0,2.85);c.lineTo(-4.6,4.8);c.closePath()
   c.fillStyle='#fff';c.strokeStyle='#162137';c.lineJoin='round';c.lineWidth=1.45;c.stroke();c.fill()
   c.restore()
 }
 large.onclick=e=>{
   const rect=large.getBoundingClientRect()
   const x=((e.clientX-rect.x)/rect.width-.5)*scale,z=((e.clientY-rect.y)/rect.height-.5)*scale-6
   const s=stops.find(([,a,b],i)=>Math.hypot(x-a,z-(i===2?1:b))<=5)
   if(s)onChoose(s)
   else if(Math.abs(x)<53&&z>-52&&z<40)onChoose(['Waypoint',x,z])
 }
 let last=''
 return big=>{
   const key=[p.x.toFixed(1),p.z.toFixed(1),input.yaw.toFixed(2),input.name,input.path.length,input.target,icons.filter(i=>i.complete).length].join('/')
   if(big)render(large,true)
   else if(last!==key){render(mini);last=key}
 }
}
