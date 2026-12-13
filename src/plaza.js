import * as T from 'three'
import {surface, rand, spot, texture} from './kit.js'
const {sin,cos,PI}=Math
const tau=2*PI
export const sites={casino:[-18,-10,.36],derby:[18,-10,-.36],fountain:[0,1],dock:[0,37]}
export function local(x,z,key) {
 const [a,b,t=0]=sites[key]
 return [(x-a)*cos(t)-(z-b)*sin(t),(x-a)*sin(t)+(z-b)*cos(t)]
}
export function zone(x,z) {
 const [cx,cz]=local(x,z,'casino')
 if(Math.abs(cx)<16&&cz<3.2&&cz>-24)return 'Aurora Casino'
 const [dx,dz]=local(x,z,'derby')
 if(dx>-15&&dx<24&&dz<3.2&&dz>-34)return 'Royal Derby'
 if(z>28)return 'Marina Walk'
 if(z< -17)return 'Sunset Point'
 if(x< -30 || x>30)return 'Ocean Drive'
 return 'Palm Plaza'
}
export function plaza(v) {
 const {g,cyl,box,ball,beam,disk,block,torus,glow,animate}=v
 const rng=rand(470),sides=[-1,1]
 const amber='!#ffcc74',yellow='!#fff8bb',sea='!#6efbe7',pink='!#ff6b9d',iron='#342342',gold='#bd7144'
 function pool(x,z,r,h=r,col='#32163d',o=.55,lit=false) {
   const a=spot(x,.028,z,r,h,col,o,lit);g.add(a)
 }
 const map=texture(surface(1024,1024,(c,w,h)=>{
   c.fillStyle='#a28294';c.fillRect(0,0,w,h)
   const palette=['#e1bdad','#edcbb2','#e0c3b9','#e4c3b3','#e7c6b9','#dcb8ae']
   for(let i=0;i<8;i++)for(let j=0;j<8;j++){
     const x=i*128,y=j*128
     c.fillStyle=palette[Math.floor(rng()*palette.length)];c.fillRect(x+1.1,y+1.1,126.6,126.6)
     c.fillStyle='#fff3df';c.fillRect(x+1.4,y+1.4,126,1.6)
     c.fillRect(x+1.4,y+1.4,1.6,126)
   }
   for(let i=0;i<74000;i++){
      c.fillStyle=rng()<.5?'rgba(99,75,115,.12)':'rgba(254,243,226,.18)'
      c.fillRect(rng()*w,rng()*h,rng()*3,1+rng()*2)
   }
 }))
 map.wrapS=map.wrapT=T.RepeatWrapping;map.repeat.set(106/12,92/12)
 box(0,-.84,-6,106,1.61,92,'#9e7480')
 const floor=new T.Mesh(new T.PlaneGeometry(106,92),new T.MeshLambertMaterial({map}))
 floor.rotation.x=-PI/2;floor.position.z=-6;floor.receiveShadow=true;g.add(floor)
 function border(x,z,w,d,col,y=.008){box(x,y,z,w,.006,d,col)}
 for(const side of sides) {
   for(const [r,w,col] of [[4.9,.3,'#89566e'],[5.15,.086,'#914b66'],[4.54,.11,gold],[4.3,.05,'#9e496a']]){
     border(side*r,21, w,35,col)
     border(side*r,-29, w,42,col)
     border(side*29,r+1,48,w,col)
   }
   for(let j=0;j<2;j++){
     const z=j?22:-20
     for(let i=-7;i<8;i++) box(side*4.9,.016,z+i*2,.22,.008,.22,'#ffd695',PI*.25)
   }
 }
 for(const [radius,width,col] of [[6.8,.18,'#b36669'],[7,.05,gold],[6.38,.05,'#914b66'],[5.9,.12,'#f8ac61'],[4,.23,'#ae5d64']]){
   const ring=new T.Mesh(new T.RingGeometry(radius-width,radius+width,96),v.mat(col))
   ring.position.set(0,.016,1);ring.rotation.x=-PI/2;g.add(ring)
 }
 for(let i=0;i<32;i++) {
   const k=i*tau/32
   box(5.15*sin(k),.019,1+5.15*cos(k),.34,.008,.34,i%2?'#a66270':'#e99e5a',k+PI/4)
 }
 for(let i=0;i<2;i++) {
   const [x,z,yaw]=i?sites.derby:sites.casino
   pool(x,z,40,14,'#491f56',.45)
   pool(x+sin(yaw)*3,z+cos(yaw)*3,15,7,i?'#31e6dd':'#ff478d',.52,true)
   for(const s of sides)for(let j=0;j<6;j++) {
     const a=x+sin(yaw)*(3.9+j*1.18)+s*cos(yaw)*3.65,b=z+cos(yaw)*(3.9+j*1.18)-s*sin(yaw)*3.65
     box(a,.019,b,.55,.02,.55,i?'#287779':'#b4596d',PI/4+yaw)
     box(a,.034,b,.19,.01,.19,amber,PI/4+yaw)
   }
 }
 // A faceted fountain with a crown of water and gold rings.
 function fountain() {
   const z=1
   pool(0,z,13,13)
   disk(0,z,3.64,1.2)
   for(const [y,r,base,h,c] of [[.17,3.62,3.75,.34,'#8d5668'],[.34,3.61,3.68,.1,sea],[.49,3.68,3.55,.21,'#f5d9ac'],[.603,3.5,3.55,.04,'#317e8c'],[.631,3.41,3.43,.02,'!#40cbd9'],[.9,.65,1.3,.58,'#215576'],[1.26,1,.7,.18,amber],[1.55,1.4,.84,.39,'#9d6371'],[1.8,1.46,1.36,.16,'#f6bd68'],[1.9,1.42,1.4,.04,sea]])cyl(0,y,z,r,base,h,c,48)
   const glass=new T.MeshBasicMaterial({color:0x89f9ff,transparent:true,opacity:.56,depthWrite:false})
   cyl(0,1.22,z,1.39,1.6,1.16,glass,40)
   const paths=[]
   for(let i=0;i<14;i++){
     const k=i*tau/14
     const a=[3.12*sin(k),.64,z+3.12*cos(k)],b=[1.5*sin(k),.65,z+1.5*cos(k)]
     const jet=new T.QuadraticBezierCurve3(new T.Vector3(...a),new T.Vector3(2.65*sin(k),2.72,z+2.65*cos(k)),new T.Vector3(...b))
     paths.push(jet)
     const f=new T.Mesh(new T.TubeGeometry(jet,10,.028,4,false),v.mat('!#93f7ff'));g.add(f)
     ball(...a,.09,.08,.09,sea,6)
     cyl(3.54*sin(k),.28,z+3.54*cos(k),.16,.19,.45,gold,7)
     if(i%3===0)glow(...a,2.4,'#56edff',.48)
   }
   const jewel=new T.Mesh(new T.OctahedronGeometry(.62),new T.MeshStandardMaterial({color:'#ffd26e',flatShading:true,emissive:'#ad5126',roughness:.4}))
   jewel.scale.y=1.5
   animate(jewel,t=>{jewel.position.set(0,2.96+.1*Math.sin(t*2),1);jewel.rotation.y=t*.85})
   for(const d of [-1,1]){const ring=torus(0,2.97,z,1.07,.042,amber,2*PI,40);ring.rotation.y=d*.7;ring.rotation.x=d*.5}
   glow(0,3,z,3.9,'#ff9333',.54)
   const pts=new T.BufferGeometry(),buf=new Float32Array(14*9*3)
   pts.setAttribute('position',new T.BufferAttribute(buf,3))
   const stars=new T.Points(pts,new T.PointsMaterial({color:'#e2ffff',size:.052}));stars.frustumCulled=false
   const p=new T.Vector3()
   animate(stars,t=>{for(let i=0;i<buf.length/3;i++){
     const f=(t*.84+i*.235)%1
     paths[i%14].getPoint(f,p);p.x+=.047*sin(17*i);p.z+=.053*cos(19*i);p.y+=.09*cos(22*i)
     p.toArray(buf,3*i)
   }pts.attributes.position.needsUpdate=true})
 }
 fountain()
 // Sculpted coconut fronds. A folded spine with intermittent notches
 // catches warm rim light even when viewed from a distance.
 const blades=[[],[],[]]
 function frond(o,k,l,h,fall,index,num=8){
    const out=blades[index],dx=sin(k),dz=cos(k),s=Math.sign(cos(k*9))
    let old
    for(let i=0;i<=num;i++){
      const a=i/num,r=l*a
      const c=[o[0]+dx*r+dz*s*r*a*.1,o[1]+Math.sin(a*PI*.86)*h-fall*a*a,o[2]+dz*r-dx*s*r*a*.1]
      const w=l*.13*Math.pow(Math.sin(a*PI),.67)*(i%3===1?.69:1)
      const p=[c[0]+dz*w,c[1]-w*.58,c[2]-dx*w],q=[c[0]-dz*w,c[1]-w*.58,c[2]+dx*w]
      if(old){
         const [m,u,b]=old
         out.push(...m,...u,...p,...p,...c,...m,...q,...b,...m,...m,...c,...q)
      }
      old=[c,p,q]
    }
 }
 function palm(x,z,height=8,base=0) {
   const k=rng()*6.28, step=height/8,wide=.184+height*.009
   let p=[x,base,z]
   const lean=1.15*rng()
   for(let j=1;j<=8;j++){
     const t=j/8,q=[x+lean*t*t*cos(k),base+j*step,z+lean*t*t*sin(k)]
     const r=wide*(1.06-.37*t)
     beam(p,q,r,j%2?'#643746':'#744250',7)
     cyl(q[0],q[1],q[2],r*1.08,r*1.18,.089,'#4d2b39',7)
     if(j<6){
       for(let i=0;i<3;i++)cyl(q[0],q[1]-step*i/3,q[2],r*1.12,r*1.12,.04,i===1?'#e58e44':amber,8).rotation.z=.28
     }
     p=q
   }
   for(let j=0;j<14;j++){
     const a=k+2.4*j
     frond(p,a,(j>8?1.75:2.9)*(.96+rng()*.38)*height/8,.85+j*.09,(j<6?1.95:1.04)+rng(),j%3,10)
   }
   for(let j=0;j<4;j++)ball(p[0]+.25*cos(1.57*j),p[1]-.27,p[2]+.25*sin(1.57*j),.18,.26,.18,'#7a431c',5)
   if(!base)disk(x,z,.32,height)
 }
 function shrub(x,z,y,sz=1) {
   const k=rng()*tau
   for(let i=0;i<7;i++){
     const l=(rng()*.45+.51)*sz
     frond([x,y,z],k+i*2.4,l,.52*sz+i*.07,.13+rng()*.3,i%3,4)
   }
   if(rng()>.26){
     const col=rng()<.5?'#ff3b6e':'#ff8443'
     for(let j=0;j<4;j++)ball(x+.27*sin(k+j),y+.82*sz+rng()*.16,z+.25*cos(k+j),.14,.17,.1,col,4)
   }
 }
 function garden(x,z,r=1.65,H=7.4){
    pool(x,z,r*3.8)
    for(const [y,rt,rb,h,col] of [[.23,r,r-.12,.48,'#965461'],[.49,r+.03,r,.08,amber],[.59,r+.075,r+.075,.17,'#ffe6c2'],[.68,r-.08,r-.06,.07,'#375345']])cyl(x,y,z,rt,rb,h,col,20)
    disk(x,z,r+.06,.85);disk(x,z,.26,H)
    palm(x,z,H,.63)
    for(let j=0;j<7;j++) shrub(x+sin(j*tau/7)*r*.59,z+cos(j*tau/7)*r*.59,.64,r*.53)
 }
 function bench(x,z,k) {
    const mk=(u,y,q,w,h,d,c)=>box(x+cos(k)*u+sin(k)*q,y,z+cos(k)*q-sin(k)*u,w,h,d,c,k)
    for(let j=0;j<5;j++)mk(0,.51,j*.15-.30,2.64,.08,.129,'#b76136')
    for(let j=0;j<3;j++)mk(0,.74+.17*j,-.32,2.66,.137,.073,'#dc8349')
    for(let i of sides){mk(i,.28,0,.12,.5,.55,iron);mk(i,.76,-.34,.086,.87,.12,iron);mk(i,.78,0,.12,.09,.7,gold)}
    block(x,z,2.62,.73,k,1.1);pool(x,z,4.3,2.3)
 }
 function light(x,z) {
    disk(x,z,.21,3.6)
    cyl(x,.28,z,.19,.26,.56,iron,8);cyl(x,1.79,z,.068,.11,2.8,iron,8)
    for(let j=0;j<3;j++)cyl(x,.49+1.3*j,z,.125,.13,.12,amber,8)
    cyl(x,3.12,z,.24,.09,.31,gold,8)
    cyl(x,3.61,z,.21,.15,.7,yellow,8);cyl(x,4,z,.12,.28,.18,iron,8)
    glow(x,3.55,z,2.6,'#ffbe6d',.67);pool(x,z,5,5,'#ffa960',.23,true)
 }
 for(const s of sides){
   // Palm-lined boulevard opens onto both venues.
   for(const [x,z,r,h] of [[9.2,16,1.65,8.3],[8.5,25,1.95,9.2],[27.9,3.8,1.8,9.5],[33,12,1.6,8],[35,24,1.9,7],[21,19.6,1.8,7.7],[5,-6.3,1.29,7.5],[9,34,1.5,7],[38,34,1.6,7.8]]) {
      garden(x*s,z,r,h)
   }
   // The rotated oval extends into the eastern boulevard. Keep the planter
   // and its walking collider together beyond the bend.
   for(let j=0;j<5;j++){
     const [x,z]=s>0&&j===1?[50,-36.5]:[48*s,-42+15.3*j]
     garden(x,z,1.55,6.5+rng()*2)
   }
   for(const [x,z] of [[10.2,13.5],[10.7,22],[24,3],[15,31],[42,11],[3.7,-13],[28,32],s>0?[2,-27]:[3.7,-32],[39,-43],[37,2]])light(x*s,z)
   for(const [x,z,k] of [[7.75,20.2,-1],[20.8,15,-.7],[33.5,16,-1],[6.8,-11,-1],[20,36,0],[27,36,0],[44,6,.5]])bench(x*s,z,k*s*PI/2)
 }
 // Leave room for the full frond spread above both rails. Keep the same
 // number and order of palms so the rest of the seeded landscape is stable.
 for(const [x,z] of [[-5.2,-24],[3,-21],[-5.2,-33],[1,-45],[-5.2,-42],[6,-49]]){
   palm(x,z,6.4+rng()*2.6)
 }
 for(const x of [-40,-25,-10,33,26,40])garden(x,-48,1.4,7)
 for(const [a,b,c0,d] of [[-52.8,39.8,52.8,39.8],[52.8,39.8,52.8,-51.8],[52.8,-51.8,-52.8,-51.8],[-52.8,-51.8,-52.8,39.8]]){
   const n=Math.round(Math.hypot(a-c0,b-d)/3.2)
   for(let i=0;i<=n;i++){
      const x=a+(c0-a)*i/n,z=b+(d-b)*i/n
      box(x,.55,z,.14,1.13,.14,iron);box(x,1.135,z,.16,.06,.16,i%2?gold:yellow)
   }
   for(const y of [.21,.57,1.04])beam([a,y,b],[c0,y,d],y===1.04?.069:.033,y===1.04?gold:iron)
 }
 // Parasols, cocktail tables and bar stools by the waterfront.
 for(const s of sides) {
   for(let i=0;i<3;i++){
      const x=s*(14.8+i*8.2),z=26.2
      pool(x,z,7.3);disk(x,z,1.25,2.87)
      cyl(x,1.53,z,.06,.08,3.1,gold)
      cyl(x,.96,z,.79,.79,.1,'#ffe1b6')
      for(let j=0;j<4;j++){
       const u=x+1.18*sin(j*PI*.5),v=z+1.18*cos(j*PI*.5)
       cyl(u,.33,v,.095,.14,.64,iron);cyl(u,.68,v,.33,.33,.14,i%2?'#2bacac':'#ec7352')
      }
      for(let j=0;j<12;j++){
        const m=new T.Mesh(new T.CylinderGeometry(.035,2.17,.78,1,1,false,j*tau/12,tau/12),v.mat(j%2?'#fff7d5':(i%2?'#1cbcbc':'#f25359')))
        m.position.set(x,2.82,z);g.add(m)
      }
      ball(x,3.29,z,.089,.16,.089,amber,6)
   }
 }
 // Sculpted foliage shares three materials for the entire district.
 for(const [i,positions] of blades.entries()) {
   const geo=new T.BufferGeometry();geo.setAttribute('position',new T.Float32BufferAttribute(positions,3));geo.computeVertexNormals()
   const obj=new T.Mesh(geo,new T.MeshLambertMaterial({color:['#145551','#108373','#46b36e'][i],side:T.DoubleSide}))
   obj.name='Plaza foliage'
   obj.receiveShadow=obj.castShadow=true;g.add(obj)
 }
}

