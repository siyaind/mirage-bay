import * as T from 'three'

const TAU = Math.PI * 2
const {sin, cos, PI} = Math
const gold = '!#ffbf58', coral = '!#ff507e', ice = '!#6ef8f1', ivory = '!#fff1b5'
const iron = '#352755', plum = '#5d3962', brass = '#bf704c'
const sides = [-1, 1]

// One batch for all lit and unlit windows, and one for the hills below the sun.
function facets(parent) {
  const positions=[], colors=[], color=new T.Color()
  function triangle(a,b,c,top,base=top) {
    positions.push(...a,...b,...c)
    color.set(top)
    colors.push(color.r,color.g,color.b,color.r,color.g,color.b)
    color.set(base)
    colors.push(color.r,color.g,color.b)
  }
  function quad(a,b,c,d,tint) {
    triangle(a,b,c,tint)
    triangle(c,d,a,tint)
  }
  function finish() {
    const geometry = new T.BufferGeometry()
    geometry.setAttribute('position',new T.Float32BufferAttribute(positions,3))
    geometry.setAttribute('color',new T.Float32BufferAttribute(colors,3))
    const material = new T.MeshBasicMaterial({vertexColors:true, side:T.DoubleSide})
    parent.add(new T.Mesh(geometry, material))
  }
  return {triangle,quad,finish}
}

function ridgelines(g,rand) {
  const mesh=facets(g)
  // Viewed from the promenade, the line of the bay sinks beneath the solar disc.
  for (const [radius,peak,crown,rock,base] of [
    [244,44,'#ef9e99','#c77da0','#9f6c9d'],
    [204,32,'#b56f97','#925a95','#694c89'],
    [168,20,'#785186','#634581','#453969']
  ]) {
    const points=[]
    for(let i=0;i<150;i++) {
      const angle=i*TAU/150
      const r=radius+12*rand()
      const path=sin(3*angle+radius)+.53*sin(12*angle+radius/8)+.24*cos(29*angle)
      const bay=1-.83*Math.exp(-9*(1-cos(angle)))
      const open=1-.63*Math.exp(-3*(1+cos(angle-.7)))
      const y=(.59+.16*path+.13*rand())*peak*bay*open
      points.push([sin(angle)*r,y,-cos(angle)*r])
    }
    for(let i=0;i<points.length;i++){
      const a=points[i], b=points[(i+1)%points.length]
      const c=[a[0]*.92,-2,a[2]*.92], d=[b[0]*.92,-2,b[2]*.92]
      mesh.triangle(a,b,c,a[1]>b[1]?crown:rock,base)
      mesh.triangle(c,d,b,base,rock)
    }
  }
  mesh.finish()
}

const cladding=[
  // Main wall, recessed glass, terracotta or stone mullions, crown, neon
  ['#805176','#3f305e','#d88e7c','#c5676f',gold],
  ['#4b5196','#2d325d','#8294cc','#6788b7',ice],
  ['#654882','#3d3157','#a96596','#934875',coral],
  ['#675c95','#373969','#ac9fc6','#7c629b',ivory],
  ['#38527a','#272f5a','#6982b6','#4c709c',gold]
]

function skyline(v,rand) {
  const {box}=v
  const windows=facets(v.g)
  const warm=['#ffd67e','#ffb36f','#ff8e7b','#ffc25a','#ffefd3']
  const cool=['#9de8f2','#7ab3e2','#d986ce','#a7bbff']
  const dim=['#292a59','#4f467c','#43426d','#342c56','#573b72']
  const choose=arr=>arr[Math.floor(arr.length*rand())]

  function tower(x,z,w,depth,h,style,yaw=0,tier=1) {
    const [wall,glass,stone,cap,neon]=cladding[style]
    const point=(u,y,f)=>[x+u*cos(yaw)+f*sin(yaw),y,z+f*cos(yaw)-u*sin(yaw)]
    const part=(u,y,f,a,b,c,color)=>box(...point(u,y,f),a,b,c,color,yaw)
    const floor = tier===0 ? 2.25 : 1.83
    const rows=Math.max(2,Math.floor((h-2.4)/floor))
    const stride=(h-2.4)/rows
    const height=(h-.2)/2
    part(0,height,0,w,h+.4,depth,wall)
    part(0,h-.55,0,w+.4,1.15,depth+.4,glass)
    part(0,h-.07,0,w+.65,.23,depth+.65,tier?neon:cap)

    // Every lit room has a slightly different curtain position. Opaque quads
    // sit just clear of the facade so the strips read at shallow angles.
    function facade(length,at){
      const cols=Math.max(2,Math.floor(length/(tier===0?2.15:1.5)))
      const span=(length-1.15)/cols
      for(let j=0;j<rows;j++){
        const hotel=style===1||style===4
        const y=1.25+j*stride
        const occupied=rand()*.5+.15
        for(let k=0;k<cols;k++){
          const x0=.575-length/2+k*span+.11
          const x1=x0+span-(hotel ? .15 : .34)
          const top=y+stride*(hotel ? .58 : .67)
          const lit=rand()<occupied
          const shade=lit?choose(rand()<.76?warm:cool):choose(dim)
          const lower=y+(lit && rand()<.18 ? .27 : 0)
          windows.quad(at(x0,top),at(x1,top),at(x1,lower),at(x0,lower),shade)
        }
      }
    }
    facade(w,(u,y)=>point(u,y,depth/2+.038))
    const near=-x*cos(yaw)-(15-z)*sin(yaw)>0?1:-1
    facade(depth,(u,y)=>point(near*(w/2+.038),y,u))
    if(!tier){
      part(w*.12,h+.75,0,w*.61,1.5,depth*.7,cap)
      return
    }
    for(const side of sides){
      part(side*w*.49,height,depth/2,.55,h,.72,stone)
      if(tier>1)part(side*w*.49,height,depth/2+.39,.15,h,.12,neon)
      part(side*w*.49,height,-depth/2,.6,h,.65,cap)
    }
    if(style===1||style===4){
      for(let j=3;j<rows;j+=4) {
        part(0,1+j*stride,0,w+.85,.35,depth+.75,stone)
        part(0,.82+j*stride,depth/2+.37,w+.81,.12,.12,j%3?glass:neon)
      }
    } else {
      for(const side of sides) {
        const u=side*w*.24
        part(u,height+.22,depth/2+.1,.42,h,.38,cap)
        if(tier===2)part(u,h*.78,depth/2+.35,.17,h*.41,.12,ivory)
      }
    }

    const offset=style%2===0 ? 0 : w*.085
    const levels=tier===2?3:2
    for(let i=0;i<levels;i++) {
      const sy=h+i*1.8
      const ww=w*(.82-i*.21), dd=depth*(.78-i*.2)
      part(offset,sy+.88,-.15,ww,1.78,dd,i%2?glass:cap)
      part(offset,sy+1.65,-.15,ww+.32,.27,dd+.32,i===levels-1?ivory:neon)
      if(tier===2)for(let k=-2;k<=2;k++){
        part(offset+k*ww*.16,sy+.76,dd*.5-.1,.29,1.12,.13,k===0?neon:stone)
      }
    }
    if(tier===2) {
      const top=h+levels*1.8
      // Paired setback wings step up to the finials of the two main hotels.
      if(style===0||style===1)for(const side of sides) {
        for(let j=0;j<2;j++){
          const a=side*(w/2+1.1+j*1.9)
          const high=h*(.86-j*.19)
          const front=depth*(.44-j*.12)
          part(a,high*.5,0,2.3,high,front*2,cap)
          part(a,high*.52,front+.05,1.37,high*.96,.19,glass)
          part(a+side*.91,high*.5,front+.04,.16,high,.27,neon)
          part(a,high,0,2.51,.24,front*2+.48,ivory)
          for(let floor=0;floor<Math.floor(high/2)-1;floor++) {
            const y=1.3+floor*2
            const at=(u,v)=>point(a+u,v,front+.17)
            windows.quad(at(-.44,y),at(.44,y),at(.44,y+.78),at(-.44,y+.78),
              (3*floor+j+side*2)%5<2?'#ffd888':'#614785')
            const edge=j===0?front*.64:-front*.78
            const outer=(f,v)=>point(a+side*1.18,v,f)
            for(let f=edge;f<front-.96;f+=1.44) {
              windows.quad(outer(f,y),outer(f+.92,y),outer(f+.92,y+.92),outer(f,y+.92),
                (floor+Math.round(f*3))%5===1?'#efaf98':'#49375d')
            }
          }
        }
      }
      for(const i of [-1,0,1]) {
        const vertical=i===0?5.8:2.5
        const u=offset+i*w*.135
        part(u,top+vertical*.5,0,.43,vertical,.44,stone)
        part(u,top+vertical*.55,.24,.15,vertical*.95,.1,neon)
        part(u,top+vertical+.15,0,.51,.61,.51,ivory)
      }
      if(style===0||style===2) {
        part(0,h-5,depth/2+.2,3.6,10,.52,glass)
        for(let i=0;i<4;i++){
          const p=j=>point(1.49*sin(j*PI/2),h-4.7+3.7*cos(j*PI/2),depth/2+.58)
          v.beam(p(i),p(i+1),.136,i%2?ivory:coral,5)
        }
        part(0,h-4.7,depth/2+.68,.29,2.1,.13,gold)
      }
    }
  }

  // Islands are broad enough to carry their own promenades above the tide.
  function quay(x,z,w,d,yaw) {
    const shore=(u,y,f,a,b,c,color)=>box(x+u*cos(yaw)+f*sin(yaw),y,z+f*cos(yaw)-u*sin(yaw),a,b,c,color,yaw)
    shore(0,-.6,0,w,1.9,d,'#463660')
    shore(0,.28,0,w+.5,.28,d+.5,'#a26872')
    shore(0,.13,d/2+.39,w,.13,.12,gold)
    for(let i=0;i<Math.floor(w/6);i++){
      const xx=i*6-w/2+2
      shore(xx,.78,d/2-.4,.23,1.25,.23,iron)
      shore(xx,1.56,d/2-.4,.46,.57,.46,ivory)
    }
  }
  quay(-56,-102,83,52,0)
  quay(74,-110,94,49,0)
  quay(-103,-34,90,37,PI/2)
  quay(114,-24,79,34,-PI/2)
  quay(-93,71,67,41,PI*.7)
  quay(81,118,69,38,-PI*.9)

  // Keep the opening between the hotel districts free of towers at sunset.
  for(const args of [
    [-18.9,-114,7,8,14,3,.07,0],[-30,-109,11,9,24,2,.08,1],
    [-46,-97,14,13,40,0,.09,2],[-59,-100,9,9,22,3,.11,1],
    [-68,-116,10,11,34,2,-.05,0],[-82,-94,14,11,29,1,.21,2],
    [-26,-85,13,8,8,0,0,0],[-40,-81,10,7,11,3,0,0],
    [-55,-83,14,8,7,2,0,0],[-72,-82,14,8,13,4,0,1],
    [34,-119,12,11,8,1,0,0],[47,-126,9,12,10,3,0,0],
    [60,-114,9,10,18,2,-.09,0],[69,-101,13,12,33,1,-.15,2],
    [84,-111,12,12,22,0,-.07,1],[102,-118,11,9,30,2,.02,1],
    [77,-92,15,9,10,3,-.02,0],[95,-95,12,10,13,4,-.06,0],
    [112,-103,11,12,20,1,-.25,0],
    [-105,-68,14,11,27,4,1.25,1],[-97,-48,13,10,15,2,1.4,0],
    [-107,-27,12,10,32,3,1.41,2],[-102,-6,14,12,20,0,1.57,1],
    [113,-52,10,11,28,2,-1.37,1],[118,-39,11,10,15,3,-1.57,0],
    [109,-24,13,12,20,4,-1.42,1],[116,-9,14,11,11,0,-1.45,0],
    [-105,56,14,13,13,0,2.2,0],[-94,73,12,9,25,1,2.22,1],
    [-79,89,11,9,18,3,2.38,0],[61,124,13,11,15,1,-2.67,0],
    [82,119,10,9,27,2,-2.88,1],[95,111,12,10,16,0,-2.85,0]
  ])tower(...args)
  windows.finish()
}

function observationWheel(v) {
  const center=new T.Vector3(20,17,-62)
  const yaw=-.62
  const around=(x,y,z)=>[20+cos(yaw)*x+sin(yaw)*z,17+y,-62+cos(yaw)*z-sin(yaw)*x]
  const localBox=(x,y,z,w,h,d,color)=>v.box(...around(x,y,z),w,h,d,color,yaw)
  const colors=['#ff6587','#ffbb49','#75f8df','#a988ff','#ff7ab9']
  const cabins=20
  const pitch=TAU/cabins

  // Stationary A frames. The deck sits low enough for the lowest carriage.
  localBox(0,-17.65,0,27,1.55,12,iron)
  localBox(0,-16.85,0,27.4,.25,12.4,brass)
  localBox(0,-16.76,6.25,27,.14,.14,ice)
  // A low jetty ties the boarding platform to the eastern hotel quay.
  const head=around(0,-16.85,-5.9), dx=39-head[0], dz=-86-head[2]
  const length=Math.hypot(dx,dz), heading=Math.atan2(-dx,-dz)
  v.box(head[0]+dx*.5,.06,head[2]+dz*.5,2.7,.45,length,plum,heading)
  for(let i=0;i<8;i++)for(const k of sides) {
    const x=head[0]+dx*i/8+1.27*k*cos(heading),z=head[2]+dz*i/8-1.27*k*sin(heading)
    v.box(x,-.27,z,.26,2.5,.26,iron,heading)
    v.box(x,1.05,z,.32,.3,.32,gold,heading)
  }
  for(const side of sides)for(const face of sides) {
    const xx=side*8.5, offset=face*3.05
    localBox(xx,-16.28,offset,2.9,1.07,2.3,plum)
    v.beam(around(xx,-16.1,offset),around(0,0,face*2.23),.41,iron,7)
    v.beam(around(xx,-16.1,offset+.37),around(0,0,face*2.23+.37),.095,face>0?gold:coral,5)
    if(face>0)v.beam(around(xx*.76,-12,offset),around(0,-14.4,offset),.16,brass,5)
  }
  localBox(0,-14.4,3.05,15.2,.22,.38,plum)
  localBox(0,-14.33,3.29,15.2,.12,.09,coral)
  for(const side of sides) {
    // Trimmed boarding gates, railings and a luminous cornice on either side.
    const x=side*10
    for(const k of sides) {
      localBox(x+k*2.05,-15.2,4.1,.29,3.3,.36,iron)
      localBox(x+k*2.05,-15.2,4.3,.12,3.3,.09,gold)
    }
    localBox(x,-13.56,4,5.4,.48,2.65,plum)
    localBox(x,-13.53,5.4,5.43,.23,.16,coral)
    localBox(x,-13.19,4,4.14,.24,1.88,brass)
    for(let i=-3;i<=3;i++)localBox(x+i*.54,-13.14,4.99,.22,.19,.12,ivory)
    for(let i=0;i<8;i++)localBox(side*(i*1.43+2),-16,5.31,.12,1.4,.12,iron)
    localBox(side*7,-15.31,5.31,10.36,.13,.18,gold)
    localBox(side*7,-16.15,5.31,10.36,.15,.18,plum)
  }
  v.beam(around(0,0,-2.7),around(0,0,2.8),1.57,iron,24)
  for(const [rad,z,col] of [[1.56,2.83,coral],[1.29,2.86,gold],[.97,2.91,ivory]]){
    const ring=v.torus(...around(0,0,z),rad,.092,col,TAU,30)
    ring.rotation.y=yaw
  }
  localBox(0,0,2.95,.83,.83,.13,ivory).rotation.set(0,yaw,PI/4)
  v.glow(...around(0,0,3.14),5.4,'#ff8063',.55)

  // One rigid rotor with two box batches, one for tubing and one for lights.
  const rig=new T.Group(),rotor=new T.Group()
  rig.position.copy(center)
  rig.rotation.y=yaw
  rig.add(rotor)
  v.g.add(rig)
  const cube=new T.BoxGeometry()
  const pose=new T.Object3D()
  const shade=new T.Color()
  const parts=[[],[]]
  function part(light,x,y,z,w,h,d,roll,color) {
    pose.position.set(x,y,z);pose.scale.set(w,h,d);pose.rotation.set(0,0,roll)
    pose.updateMatrix()
    parts[light].push([pose.matrix.clone(),color])
  }
  function segment(lit,a,b,z,width,depth,color){
    const dx=b[0]-a[0],dy=b[1]-a[1]
    part(lit,(a[0]+b[0])/2,(a[1]+b[1])/2,z,Math.hypot(dx,dy)+.04,width,depth,Math.atan2(dy,dx),color)
  }
  const polar=(a,r)=>[cos(a)*r,sin(a)*r]
  function rim(radius,z,tube,c,n,light=1) {
    for(let i=0;i<n;i++){
      segment(light,polar(i*TAU/n,radius),polar((i+1)*TAU/n,radius),z,tube,tube,c)
    }
  }
  rim(15.85,-.84,.32,'#5b2c5d',80,0)
  rim(15.85,.22,.36,'#322554',80,0)
  rim(16,.45,.21,'#ffefa5',80)
  rim(14.67,.48,.22,'#ff5683',80)
  rim(4.4,.36,.17,'#ffc858',40)
  for(let i=0;i<cabins;i++) {
    const a=i*pitch
    const neon=colors[i%colors.length]
    segment(0,polar(a,1),polar(a,15.9),-.1,.38,.52,'#522e61')
    segment(1,polar(a,1.4),polar(a,14.72),.23,.218,.1,neon)
    segment(1,polar(a,6.65),polar(a+pitch/2,4.42),.28,.116,.1,neon)
    segment(1,polar(a+pitch,6.65),polar(a+pitch/2,4.42),.28,.116,.1,neon)
    segment(1,polar(a+pitch/2,2),polar(a,4.45),.32,.105,.1,'#ffb56f')
    segment(1,polar(a+pitch/2,2),polar(a+pitch,4.45),.32,.105,.1,'#ff8f66')
    segment(1,polar(a,14.65),polar(a+pitch/2,15.9),.38,.11,.1,neon)
    segment(1,polar(a+pitch/2,15.9),polar(a+pitch,14.65),.38,.11,.1,neon)
    for(let j=0;j<4;j++){
      const t=a+j*pitch*.25
      part(1,...polar(t,15.39),.64,.18,.23,.14,t,j%2?'#ffeaaa':'#ff89b2')
    }
    part(0,...polar(a,14.67),.36,.29,.29,2.33,a,'#714262')
    part(0,...polar(a,15.85),-.28,.23,.23,1.16,a,'#714262')
  }
  const tube=new T.MeshLambertMaterial()
  const neon=new T.MeshBasicMaterial()
  for(let i=0;i<2;i++){
    const mesh=new T.InstancedMesh(cube,i?neon:tube,parts[i].length)
    parts[i].forEach(([matrix,col],n)=>{
      mesh.setMatrixAt(n,matrix)
      mesh.setColorAt(n,shade.set(col))
    })
    parts[i].length=0
    rotor.add(mesh)
  }

  // Each hanging cabin moves to its hub's orbital position without inheriting
  // the rotor's roll. All twenty carriages share a single instanced draw.
  const details=[
    [0,-.22,.14,.42,.18,'#4a2c57'],[0,-.49,1.79,.23,1.17,null],
    [0,-1.08,1.52,1.02,.91,'#241e4d'],[0,-.99,1.33,.47,.95,'#ffd789'],
    [0,-1,.15,.54,.98,'#44305c'],[0,-1.49,1.66,.49,1.05,null],
    [0,-1.78,1.22,.14,.82,'#593464'],[0,-.99,1.54,.47,.61,'#ffd789'],
    [0,-.62,1.75,.076,1.1,'#fff5aa']
  ]
  const cars=new T.InstancedMesh(cube,neon,cabins*details.length)
  cars.instanceMatrix.setUsage(T.DynamicDrawUsage)
  cars.frustumCulled=false
  rig.add(cars)
  const matrix=new T.Matrix4()
  for(let i=0;i<cars.count;i++){
    cars.setColorAt(i,shade.set(details[i%details.length][5] || colors[Math.floor(i/details.length)%colors.length]))
  }
  function move(t) {
    const angle=t*.087+.19
    rotor.rotation.z=angle
    for(let i=0;i<cabins;i++) {
      const x=14.67*cos(angle+i*pitch),y=14.67*sin(angle+i*pitch)
      for(let j=0;j<details.length;j++) {
        const [u,h,w,d,depth]=details[j]
        matrix.makeScale(w,d,depth)
        matrix.setPosition(x+u,y+h,1.21)
        cars.setMatrixAt(i*details.length+j,matrix)
      }
    }
    cars.instanceMatrix.needsUpdate=true
  }
  move(0)
  v.animate(rig,move)
}

export function horizon(v) {
  let state=745381
  const rand=()=>((state=Math.imul(state,1664525)+1013904223>>>0)/4294967296)
  ridgelines(v.g,rand)
  skyline(v,rand)
  observationWheel(v)
}
