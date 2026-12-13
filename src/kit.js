import * as T from 'three'

const geos = new Map(), mats = new Map()
const get = (k,f)=> { if (!geos.has(k)) geos.set(k,f()); return geos.get(k) }
export function mat(c) {
 if (c?.isMaterial) return c
 const basic = typeof c==='string' && c[0]==='!'
 if(!mats.has(c)) mats.set(c,basic ? new T.MeshBasicMaterial({color:c.slice(1)}) : new T.MeshLambertMaterial({color:c}))
 return mats.get(c)
}
export function surface(w,h,draw) {
 const node=document.createElement('canvas');node.width=w;node.height=h
 draw(node.getContext('2d'),w,h);return node
}
export function texture(canvas){
 const map=new T.CanvasTexture(canvas)
 map.colorSpace=T.SRGBColorSpace;map.anisotropy=4
 return map
}
export const rand = (s)=>()=> ((s=Math.imul(1664525,s)+1013904223>>>0)/4294967296)
let soft
export function softTex() {
 if(!soft) soft=texture(surface(128,128,c=>{
   const q=c.createRadialGradient(64,64,0,64,64,64)
   for(const [stop,a] of [[0,1],[.18,.76],[.44,.35],[.75,.075],[1,0]]) q.addColorStop(stop,'rgba(255,255,255,'+a+')')
   c.fillStyle=q;c.fillRect(0,0,128,128)
 }))
 return soft
}
export function spot(x,y,z,w,h,color,opacity,additive=false){
 const m=new T.MeshBasicMaterial({map:softTex(),color,opacity,transparent:true,depthWrite:false,blending:additive?T.AdditiveBlending:T.NormalBlending})
 const mesh=new T.Mesh(get('panel',()=>new T.PlaneGeometry()),m)
 mesh.rotation.x=-Math.PI/2;mesh.position.set(x,y,z);mesh.scale.set(w,h,1);return mesh
}
export function kit(game,x0=0,z0=0,yaw=0) {
 const g=new T.Group(), motion=new T.Group(), player=new T.Vector3()
 const cs=Math.cos(yaw),sn=Math.sin(yaw)
 for(const node of [g,motion]){node.rotation.y=yaw;node.position.set(x0,0,z0);game.scene.add(node)}
 const mesh=(geometry,c,x,y,z,w,h,d,rot=0)=>{
    const obj=new T.Mesh(geometry,mat(c))
    obj.position.set(x,y,z);obj.scale.set(w,h,d);obj.rotation.y=rot;g.add(obj)
    return obj
 }
 function box(x,y,z,w,h,d,c,rot=0){return mesh(get('box',()=>new T.BoxGeometry()),c,x,y,z,w,h,d,rot)}
 function ball(x,y,z,w,h,d,c,n=12){return mesh(get('b'+n,()=>new T.SphereGeometry(1,n,Math.max(4,Math.ceil(n*.6)))),c,x,y,z,w,h,d)}
 function cyl(x,y,z,rt,rb,h,c,n=16){
   const r=Math.max(rt,rb,.0001), t=rt/r, b=rb/r
   return mesh(get(['c',n,t,b].join(':'),()=>new T.CylinderGeometry(t,b,1,n)),c,x,y,z,r,h,r)
 }
 const up=new T.Vector3(0,1,0)
 function beam(a,b,r,c,n=8){
   const dir=new T.Vector3().fromArray(b).sub(new T.Vector3().fromArray(a))
   const obj=cyl((a[0]+b[0])/2,(a[1]+b[1])/2,(a[2]+b[2])/2,r,r,dir.length(),c,n)
   obj.quaternion.setFromUnitVectors(up,dir.normalize());return obj
 }
 function torus(x,y,z,r,th,c,arc=2*Math.PI,n=32){return mesh(get(['t',r,th,arc,n].join(':'),()=>new T.TorusGeometry(r,th,6,n,arc)),c,x,y,z,1,1,1)}
 function panel(x,y,z,w,h,canvas,rot=0) {
   const m=new T.MeshBasicMaterial({map:texture(canvas),transparent:true,depthWrite:false,side:T.DoubleSide,forceSinglePass:true})
   return mesh(get('panel',()=>new T.PlaneGeometry()),m,x,y,z,w,h,1,rot)
 }
 function label(x,y,z,w,h,str,color,opts={}) {
   const art=surface(Math.max(180,Math.min(2048,Math.ceil(200*w/h))),224,(c,cw,ch)=>{
     c.font=opts.font||'900 144px Arial, sans-serif';c.textAlign='center';c.textBaseline='alphabetic'
     const r=c.measureText(str), height=r.actualBoundingBoxAscent+r.actualBoundingBoxDescent
     c.translate(cw*.5,ch*.5)
     c.scale(cw*.89/Math.max(1,r.width),ch*.70/Math.max(1,height))
     const ty=(r.actualBoundingBoxAscent-r.actualBoundingBoxDescent)/2
     if(opts.stroke){c.lineJoin='round';c.strokeStyle=opts.stroke;c.lineWidth=8;c.strokeText(str,0,ty)}
     if(opts.glow){c.shadowColor=opts.glow;c.shadowBlur=22}
     c.fillStyle=color;c.fillText(str,0,ty)
     if(opts.glow)c.fillText(str,0,ty)
   });return panel(x,y,z,w,h,art,opts.yaw||0)
 }
 function glow(x,y,z,size,col,opacity=.4){
   const a=new T.Sprite(new T.SpriteMaterial({map:softTex(),blending:T.AdditiveBlending,depthWrite:false,transparent:true,color:col,opacity}))
   a.position.set(x,y,z);a.scale.set(size,size,1);g.add(a);return a
 }
 function collider(x,z,data) {
   const item={x:x0+cs*x+sn*z,z:z0+cs*z-sn*x,...data}
   game.solids.push(item);return item
 }
 function block(x,z,w,d,ang=0,h=3) {
   return collider(x,z,{a:Math.cos(yaw+ang),b:Math.sin(yaw+ang),w:w/2,d:d/2,h})
 }
 function disk(x,z,r,h=3){return collider(x,z,{r,h})}
 function animate(obj,f){motion.add(obj);game.ticks.push(f);return obj}
 game.ticks.push(()=>{const p=game.position;player.set((p.x-x0)*cs-(p.z-z0)*sn,p.y,(p.x-x0)*sn+(p.z-z0)*cs)})
 return {g,box,ball,cyl,beam,torus,mat,panel,label,glow,block,disk,animate,player}
}
// Flatten static, solid-color detail into spatial batches. Keep vertex colors,
// UV materials and articulated objects intact.
export function batch(g, shadows=true, chunk=22){
 g.updateMatrixWorld(true)
 const inverse=new T.Matrix4().copy(g.matrixWorld).invert()
 const groups=new Map()
 g.traverse(m=>{
   if(!m.isMesh || m.isInstancedMesh || m.isSkinnedMesh || !m.visible) return
   const s=m.material
   if(s.map||s.transparent||s.vertexColors||s.side!==T.FrontSide||(!s.isMeshLambertMaterial&&!s.isMeshBasicMaterial))return
   const matrix=new T.Matrix4().multiplyMatrices(inverse,m.matrixWorld)
   const [x,z]=[matrix.elements[12],matrix.elements[14]]
   const key=[s.type,Math.round(x/chunk),Math.round(z/chunk)].join('_')
   if(!groups.has(key))groups.set(key,[])
   groups.get(key).push({m,matrix})
 })
 const p=new T.Vector3(),n=new T.Matrix3()
 for(const group of groups.values()) {
   let nv=0,ni=0
   for(const {m} of group){
     const geo=m.geometry; nv+=geo.attributes.position.count;ni+=geo.index?.count??geo.attributes.position.count
   }
   const pos=new Float32Array(nv*3),color=new Float32Array(nv*3),norm=new Float32Array(nv*3),idx=nv>=65535?new Uint32Array(ni):new Uint16Array(ni)
   let v=0,j=0
   for(const {m,matrix} of group){
     const geo=m.geometry, a=geo.attributes
     const count=geo.index?.count??a.position.count
     for(let i=0;i<count;i++) idx[j++]=v+(geo.index?geo.index.array[i]:i)
     n.getNormalMatrix(matrix)
     for(let i=0;i<a.position.count;i++,v++){
       p.fromBufferAttribute(a.position,i).applyMatrix4(matrix).toArray(pos,v*3)
       if(a.normal)p.fromBufferAttribute(a.normal,i).applyNormalMatrix(n).toArray(norm,v*3)
       m.material.color.toArray(color,v*3)
     }
     m.removeFromParent()
   }
   const geometry=new T.BufferGeometry()
   for(const [name,array] of Object.entries({position:pos,color,normal:norm}))geometry.setAttribute(name,new T.BufferAttribute(array,3))
   geometry.setIndex(new T.BufferAttribute(idx,1))
   const lit=!!group[0].m.material.isMeshLambertMaterial
   const material = lit ? new T.MeshLambertMaterial({vertexColors:true}) : new T.MeshBasicMaterial({vertexColors:true})
   const mesh=new T.Mesh(geometry,material)
   mesh.castShadow=mesh.receiveShadow=lit&&shadows;g.add(mesh)
 }
}

