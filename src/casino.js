import * as T from 'three'

const tau = 2 * Math.PI
const navy = '#151537', blue = '#292359', deep = '#0d102b', glass = '#225377'
const purple = '#552758', wine = '#90294f', coral = '#de566c', cream = '#ffe6bf'
const bronze = '#9d552e', brass = '#e89d52', gold = '#ffca78'
const amber = '!#ffbc57', ivory = '!#fff1bd', pink = '!#ff3278'
const blush = '!#ff8a9c', teal = '!#40ffe1', cyan = '!#1bbacb'
const sides = [-1, 1]

function art(w, h, draw) {
  const canvas = document.createElement('canvas')
  canvas.width = w
  canvas.height = h
  draw(canvas.getContext('2d'), w, h)
  return canvas
}

function diamond(c, x, y, w, h, color, line = 0) {
  c.beginPath()
  c.moveTo(x, y-h)
  c.lineTo(x+w, y)
  c.lineTo(x, y+h)
  c.lineTo(x-w, y)
  c.closePath()
  if (line) { c.strokeStyle=color; c.lineWidth=line; c.stroke() }
  else { c.fillStyle=color; c.fill() }
}

// A custom, single-line geometric alphabet for the resort's neon wordmark.
// The larger tube and its luminous centre follow exactly the same path.
function wordmark(name, hot, tube, core) {
  const w = 2048, h = 448
  return art(w,h,c=>{
    const glyph = {
      A:'M 2 100 L 34 2 L 43 2 L 75 100 M 14 69 H 63',
      U:'M 3 1 V 66 C 3 114 74 114 74 66 V 1',
      R:'M 3 100 V 2 H 44 C 84 2 84 54 44 54 H 4 M 37 54 L 75 100',
      O:'M 38 1 C 15 1 3 16 3 39 V 62 C 3 114 74 114 74 62 V 39 C 74 16 61 1 38 1 Z',
      C:'M 72 23 C 62 -9 3 -10 3 40 V 63 C 3 112 62 110 73 80',
      S:'M 69 18 C 49 -12 4 1 6 25 Q 7 44 39 50 Q 75 56 72 77 C 72 101 20 111 4 81',
      I:'M 38 1 V 100',
      N:'M 4 100 V 2 H 10 L 67 99 H 74 V 1',
    }
    c.lineCap = 'square'
    c.lineJoin = 'round'
    const narrow=name.includes('I')
    c.translate(64,63)
    c.scale(narrow?3.51:3.19,3.19)
    const paths = Array.from(name, k=>new Path2D(glyph[k]))
    for (const [stroke, width, blur, shift] of [
      ['#110b2a',20,0,5], [hot,17,49,0], [hot,14,19,0], [tube,11,4,0], [core,5,1,0],
    ]) {
      c.save()
      c.lineWidth=width
      c.shadowColor=hot
      c.shadowBlur=blur
      c.strokeStyle=stroke
      c.translate(13,shift)
      paths.forEach((path,i)=>{
        c.stroke(path)
        c.translate(name[i]==='I'||name[i+1]==='I'?72:100,0)
      })
      c.restore()
    }
  })
}

// The carpet medallions share the same rising-sun theme as the tower.
function carpet(exterior) {
  return art(512,1536,(c,w,h)=>{
    const grad = c.createLinearGradient(0,0,w,0)
    grad.addColorStop(0,'#461b44')
    grad.addColorStop(.13,exterior?'#be2559':'#852048')
    grad.addColorStop(.5,exterior?'#df3157':'#a61c4a')
    grad.addColorStop(.87,exterior?'#be2559':'#852048')
    grad.addColorStop(1,'#461b44')
    c.fillStyle=grad
    c.fillRect(0,0,w,h)
    for(let i=-1;i<18;i++) for(let j=0;j<6;j++){
      const x=j*96+(i%2)*48+16, y=i*96
      diamond(c,x,y,48,96,'#ff9f702f',2)
      diamond(c,x,y,5,10,'#ffcd7745')
    }
    for(let j=0;j<3;j++) {
      const y=256+j*512
      for (const k of [0,1,2]) diamond(c,256,y,98-10*k,182-17*k,k===1?'#ff8d61':'#f6a954',3)
      diamond(c,256,y,44,103,'#611638')
      diamond(c,256,y,24,70,'#f4ab58')
      diamond(c,256,y,12,39,'#912245')
      for(const s of sides) diamond(c,256+s*130,y,9,34,'#ffe4a3')
    }
    for(const x of [4,w-41]) {
      c.fillStyle='#471b3f'; c.fillRect(x,0,37,h)
      c.fillStyle='#ffd584'; c.fillRect(x+2,0,3,h); c.fillRect(x+32,0,3,h)
      for(let y=0;y<h;y+=32) diamond(c,x+18,y,9,15,'#db8746',2)
    }
  })
}

function slotFace(style) {
  const accent=['#ff338b','#27ffe0','#ffad32'][style]
  return art(256,384,(c,w,h)=>{
    const fill=c.createLinearGradient(0,0,0,h)
    fill.addColorStop(0,'#27154d'); fill.addColorStop(.6,'#711c5a'); fill.addColorStop(1,'#141238')
    c.fillStyle=fill; c.fillRect(0,0,w,h)
    c.strokeStyle=accent; c.lineWidth=6; c.strokeRect(5,5,w-10,h-10)
    c.textAlign='center'
    c.font='900 39px sans-serif'
    c.shadowColor=accent; c.shadowBlur=20
    c.fillStyle='#fff3be'; c.fillText(['LUCKY','TIDES','LUXE'][style],128,59)
    c.shadowBlur=0
    for (let i=0;i<15;i++) {
      const a=-Math.PI+i*Math.PI/14
      c.fillStyle=i%2?accent:'#ffca65'
      c.beginPath();c.arc(128+76*Math.cos(a),161+76*Math.sin(a),4,0,tau);c.fill()
    }
    diamond(c,128,134,39,31,accent); diamond(c,128,134,22,23,'#fffcaf')
    c.fillStyle='#171027'; c.fillRect(15,177,226,113)
    for(let j=0;j<3;j++){
      const x=23+j*72
      c.fillStyle='#fff0b8'; c.fillRect(x,185,66,96)
      c.font='italic 900 74px sans-serif'; c.fillStyle='#de214d'
      if(style===1)diamond(c,x+33,232,25,36,'#09989f')
      else if(style===2) {
        c.beginPath()
        for(let i=0;i<10;i++){
          const a=-Math.PI/2+i*tau/10,r=i%2?13:32
          c.lineTo(x+33+Math.cos(a)*r,231+Math.sin(a)*r)
        }
        c.fill()
      } else c.fillText('7',x+30,260)
    }
    c.fillStyle=accent
    for(let x=28;x<=228;x+=20) c.fillRect(x,317,7,7)
    c.fillStyle='#feb241'; c.fillRect(89,343,78,9)
  })
}

function fanWindow() {
  return art(512,256,(c,w,h)=>{
    const grad=c.createLinearGradient(0,0,0,h)
    grad.addColorStop(0,'#1a1645');grad.addColorStop(.6,'#683665');grad.addColorStop(1,'#de5f74')
    c.fillStyle=grad;c.fillRect(0,0,w,h)
    c.fillStyle='#ffca79'
    c.beginPath();c.arc(256,252,91,Math.PI,2*Math.PI);c.fill()
    for(let i=0;i<11;i++){
      const a=Math.PI*(1+i/10)
      c.beginPath();c.moveTo(256,252);c.lineTo(256+390*Math.cos(a),252+390*Math.sin(a))
      c.strokeStyle='#ffba68';c.lineWidth=4;c.stroke()
    }
    for(const rad of [100,114,186,193]) {
      c.beginPath();c.arc(256,252,rad,Math.PI,tau)
      c.strokeStyle='#ffbe72';c.lineWidth=3;c.stroke()
    }
    c.strokeStyle='#ffe4a3';c.strokeRect(5,5,w-10,h-10)
  })
}

export function casino(v) {
  const {box,cyl,beam,ball,torus,block,disk,glow,animate}=v
  // Reuse canvas textures for repeated fixtures and machine faces.
  const panels=new Map()
  function panel(x,y,z,w,h,canvas,yaw=0) {
    if (!panels.has(canvas)) {
      const mesh=v.panel(x,y,z,w,h,canvas,yaw)
      panels.set(canvas,mesh)
      return mesh
    }
    const clone=panels.get(canvas).clone()
    clone.position.set(x,y,z)
    clone.rotation.set(0,yaw,0)
    clone.scale.set(w,h,1)
    v.g.add(clone)
    return clone
  }
  const flat=(x,y,z,w,d,canvas)=>{
    const mesh=panel(x,y,z,w,d,canvas)
    mesh.rotation.x=-Math.PI/2
  }
  const arch=(x,y,z,w,h,c,thickness)=>{
    // A slim rhombus built from square-section metal bars.
    for (const s of sides) for(const t of sides)
      beam([x+s*w,y,z],[x,y+t*h,z],thickness,c,4)
  }
  const bulb=(x,y,z,r=.071)=>ball(x,y,z,r,r,r,ivory,6)
  // Exterior shell. The ground through the lobby has no raised thresholds.
  box(0,.012,-12,32,.024,24,blue)
  box(0,5.37,-12,32,.28,24,navy)
  box(0,2.66,-23.81,32,5.32,.38,navy)
  block(0,-23.81,32,.38,0,6.35)
  for(const s of sides) {
    box(15.82*s,2.66,-12,.36,5.32,24,navy)
    block(15.82*s,-12,.36,24,0,7.3)
    box(10.6*s,2.66,-.24,10.8,5.32,.48,navy)
    block(10.6*s,-.24,10.8,.48,0,8.45)
    for(const y of [.3,4.52,5.07]) {
      box(10.6*s,y,.02,10.8,.12,.15,y===.3?brass:pink)
      box(15.98*s,y,-12,.1,.12,24,y===.3?brass:pink)
    }
    for(let i=0;i<4;i++){
      const z=-3.1-i*5.9
      box(s*16,2.45,z,.09,3.62,5.2,glass)
      box(s*16,1,z,.12,.075,5.2,teal)
      for(const offset of [-2.6,-1.3,0,1.3,2.6])box(s*16.07,2.48,z+offset,.14,3.72,.095,brass)
    }
    for(const x of [6.68,9.2,11.72,14.24]) {
      box(s*x,2.48,.05,2.4,3.78,.11,glass)
      box(s*x,2.48,.12,2.13,3.44,.055,deep)
      arch(s*x,2.42,.19,.79,1.6,amber,.05)
      arch(s*x,2.42,.19,.51,1.09,teal,.043)
      box(s*x,2.42,.2,.095,.82,.09,ivory)
      box(s*(x+1.24),2.55,.08,.14,4.29,.22,brass)
    }
    // Illuminated portal piers, with glass doors parked in the side pockets.
    for(const x of [5.16,7.99,15.62]){
      box(s*x,2.6,.23,.56,5.2,.69,cream)
      box(s*x,2.6,.59,.34,4.54,.08,bronze)
      box(s*x,2.6,.64,.14,4.34,.06,ivory)
      for(const y of [.25,4.77])box(s*x,y,.24,.84,.5,.87,brass)
      block(s*x,.24,.84,.88,0,5)
    }
    const pane=new T.MeshBasicMaterial({color:0x5dcbd2,transparent:true,opacity:.27,depthWrite:false})
    const leaf=new T.Group()
    v.g.add(leaf)
    leaf.add(box(0,2.02,0,3.52,4.04,.09,pane))
    for (const i of sides) {
      leaf.add(box(1.74*i,2.02,0,.075,4.04,.18,brass))
      leaf.add(box(1.74*i,2.02,.09,.035,4,.03,ivory))
      leaf.add(box(0,2.02+i*1.94,0,3.52,.13,.15,brass))
      leaf.add(box(0,2.02+i*.54,.051,3.5,.035,.035,teal))
    }
    leaf.add(box(-s*1.45,1.55,.16,.068,1.03,.085,amber))
    block(s*4.22,-.52,1.45,.16,0,4)
    function slideDoor(){
      const player=v.player
      // A broad trigger on both sides keeps the doorway open through a sprint.
      const d=player?Math.max(Math.abs(player.x)-4.4,Math.abs(player.z+.52)-4.2):0
      const open=1-T.MathUtils.smoothstep(d,0,2.8)
      leaf.position.set(s*(1.77+3.55*open),0,-.52)
    }
    slideDoor()
    animate(leaf,slideDoor)
  }
  box(0,4.59,-.3,10.2,1.03,.78,blue)
  box(0,4.1,.18,10.2,.095,.14,amber)
  box(0,.027,3,8.7,.028,6,navy)
  flat(0,.045,3,8.16,6,carpet(true))
  const hallRug=carpet(false)
  flat(0,.048,-8.72,6.4,17.44,hallRug)
  for(const s of sides){
    box(s*4.23,.047,3,.065,.024,6,amber)
    for(const z of [1.22,3.36,5.5]){
      const x=s*4.46
      cyl(x,.06,z,.19,.25,.12,brass,10)
      cyl(x,.54,z,.052,.08,.95,gold,8)
      ball(x,1.06,z,.125,.125,.125,amber,8)
      disk(x,z,.21,1.12)
      if(z>2)for(let i=0;i<4;i++){
        const at=k=>[x,.96-.27*Math.sin(k*Math.PI/4),z-2.14+k*.535]
        beam(at(i),at(i+1),.055,coral,6)
      }
    }
  }
  // Clipped corners, stacked terraces and vertical gold reveals on the skyline.
  const tiers=[
    [31.95,23.96,7.14,-12,blue],
    [26.4,22.7,9.95,-12.48,navy],
    [21.8,20.9,11.5,-12.8,blue],
    [17.9,18.2,12.83,-12.6,navy],
    [14.8,15.8,14.48,-12,blue],
    [11.8,14,16.24,-11.4,navy],
    [8.4,11.9,17.8,-10.73,blue],
    [5,9.7,19.16,-9.95,navy],
  ]
  let prev=5.5
  for(const [i,[w,d,top,z,col]] of tiers.entries()) {
    const h=top-prev
    box(0,prev+h/2,z,w,h,d,col)
    box(0,top-.25,z,w+.03,.22,d+.08,i%2?bronze:brass)
    box(0,top-.075,z,w+.04,.095,d+.11,i%3===1?teal:pink)
    for(const side of sides){
      for(let k=0;k<3;k++){
        box(side*(w/2-.35-k*.37),prev+h/2,z+d/2+.04,.15,h,.15,k===1?amber:gold)
      }
      const count=Math.floor(d/1.38)
      for(let k=0;k<count;k++) {
        const zp=z+(k-(count-1)/2)*1.38
        box(side*(w/2+.035),prev+h*.38,zp,.08,h*.46,1.17,k%4?glass:cyan)
      }
      const wingZ=z-d/2-.06
      for(let k=1;k<w/2;k+=1.6)box(side*k,prev+h*.41,wingZ,1.31,h*.43,.12,(Math.floor(k)+i)%4?glass:amber)
    }
    prev=top
  }
  for(const s of sides){
    // The two round observation bays read clearly from the promenade.
    const x=s*13.26,z=-1.8
    for(const [y,r,h,c] of [
      [5.5,2.69,.43,brass],[6.33,2.61,1.42,glass],[7.09,2.71,.17,pink],
      [7.74,2.38,1.25,navy],[8.32,2.44,.12,teal],[8.48,2.29,.15,brass],
      [8.8,2.01,.5,blue],[9.09,2.03,.09,blush],[9.29,1.84,.35,navy],
    ]) cyl(x,y,z,r,r,h,c,24)
    for(let i=0;i<=10;i++){
      const a=(i/10-.5)*Math.PI
      box(x+2.57*Math.sin(a),6.39,z+2.57*Math.cos(a),.13,1.36,.12,brass,a)
    }
    for(let i=0;i<4;i++){
      const x=s*(10.91+i*.43), h=6.35-i*.42
      box(x,5.56+h/2,-.23,.32,h,.61,brass)
      box(x,5.56+h/2,.095,.105,h-.18,.09,i%2?pink:ivory)
    }
    for(const x of [10.18,12.87]) {
      box(x*s,4.36,.21,.27,8.63,.41,navy)
      box(x*s,4.36,.44,.13,8.45,.09,blush)
    }
  }
  // A rising sun medallion, fluted crown, and light rays in relief.
  for(let i=-4;i<=4;i++){
    const top=21.2-Math.abs(i)*.83
    box(i*.68,(top+10.9)/2,-2.5,.67,top-10.9,4,Math.abs(i)%2?purple:navy)
    box(i*.68,(top+10.9)/2,-.42,.27,top-10.9,.17,i?pink:ivory)
    box(i*.68,top,-2.5,.68,.16,4.1,brass)
  }
  const sunY=10.32
  const sun=(r,z,c)=>{
    const mesh=cyl(0,sunY,z,r,r,.24,c,48)
    mesh.rotation.x=Math.PI/2
  }
  sun(6.23,-.14,brass)
  sun(6.04,.04,navy)
  for(let i=0;i<=18;i++){
    const angle=Math.PI*i/18
    const p=r=>[Math.cos(angle)*r, sunY+Math.sin(angle)*r,.24]
    const r=5.84
    beam(p(2.55),p(r),.063,i%2?pink:amber,6)
  }
  for(const [r,c] of [[5.97,pink],[5.53,amber],[3.35,blush],[2.95,amber]]) {
    torus(0,sunY,.32,r,.065,c,Math.PI,36)
  }
  sun(2.74,.36,coral)
  sun(2.58,.51,amber)
  for(let j=1;j<=4;j++){
    const h=j*.43,w=2*Math.sqrt(2.6**2-h*h)
    box(0,sunY+h,.67,w,.2-j*.03,.09,pink)
  }
  for(const s of sides){
    for(let i=0;i<5;i++) {
      const x=s*(6.48+i*.74),top=14.57-i*.85
      box(x,(top+10)/2,-1.87,.63,top-10,3.45,navy)
      box(x,(top+10)/2,-.1,.17,top-10,.21,i%2?blush:teal)
      box(x,top,-1.87,.65,.14,3.49,brass)
    }
  }
  // Broad, layered signboard. The marquee below leaves this unobstructed
  // even when the camera is low in the approach avenue.
  for(const [w,h,z,c] of [
    [21.3,4.82,.22,brass],[21.04,4.58,.4,pink],[20.9,4.45,.55,navy],
    [20.39,4.01,.71,amber],[20.28,3.92,.86,deep]
  ]) box(0,8.17,z,w,h,.34,c)
  for(const s of sides) {
    for(let i=0;i<3;i++){
      const x=s*(10.66+i*.33)
      box(x,8.17,.53,.27,3.5-i*.99,.75,bronze)
      box(x,8.17,.95,.16,3.46-i*.99,.12,blush)
    }
  }
  const fan=fanWindow()
  const titleArt=wordmark('AURORA','#ff1c6e','#ff5d94','#fff7e5')
  panel(0,8.17,1.07,19.72,4.12,titleArt)
  box(0,2.78,-24.015,17.84,4.28,.13,bronze)
  box(0,2.78,-24.092,17.57,4.02,.04,blue)
  panel(0,2.78,-24.13,17.16,3.48,titleArt,Math.PI)
  for(const side of sides){
    for(const x of [9.32,15.67])box(x*side,2.67,-24.04,.13,5.26,.09,teal)
    for(const y of [.36,5.06])box(side*12.5,y,-24.08,6.2,.13,.19,amber)
    panel(12.51*side,2.7,-24.1,5.48,3.73,fan,Math.PI)
  }
  for(const s of sides)glow(s*7,8.13,1.13,4.9,'#ff246b',.14)
  // Elliptical glass canopy. Concentric rings form the fascia and soffit.
  function ellipse(y,rx,rz,h,c){
    const mesh=cyl(0,y,0,1,1,h,c,48)
    mesh.scale.x=rx
    mesh.scale.z=rz
    return mesh
  }
  for(const data of [
    [4.02,8.12,3.09,.23,brass],[4.19,8.32,3.22,.14,amber],
    [4.8,8.19,3.16,1.28,glass],[4.78,8.26,3.2,1.13,blue],
    [5.43,8.34,3.25,.14,pink],[5.58,8.39,3.31,.14,gold],
    [5.75,8.05,3.06,.15,blue],[5.87,7.94,3,.105,teal],
  ]) ellipse(...data)
  for(let i=0;i<37;i++) {
    const a=Math.PI*(i/36-.5)
    bulb(8.1*Math.sin(a),3.91,3.05*Math.cos(a),.084)
    if(Math.abs(a)>.56&&i%2===0)box(8.22*Math.sin(a),4.82,3.19*Math.cos(a),.13,1.07,.13,amber)
  }
  box(0,4.84,2.95,9.36,1.38,.67,brass)
  box(0,4.84,3.27,9.23,1.3,.17,deep)
  panel(0,4.86,3.38,8.09,1.26,wordmark('CASINO','#00cdbe','#4bfedf','#fcfff5'))
  for(const s of sides) {
    arch(4.2*s,4.84,3.38,.24,.45,pink,.047)
    for(const y of [4.5,4.8,5.1]){
      beam([4.55*s,y,3.12],[7.11*s,y,1.8],.035,y===4.8?amber:blush,5)
    }
  }
  // Interior. Low dividers reserve an unobstructed central promenade.
  // A single carpet texture carries the patterned inlays and occlusion
  // around the furniture, so the hall works without a grid of point lights.
  const parquet=art(1536,1152,(c,w,h)=>{
    c.fillStyle='#211943'
    c.fillRect(0,0,w,h)
    for(let i=0;i<25;i++) for(let j=0;j<33;j++) {
      const x=48*j+24*(i%2),y=48*i
      diamond(c,x,y,24,48,'#a06e862d',2)
      diamond(c,x,y,3,9,'#d674793d')
    }
    c.translate(w/2,h)
    c.scale(48,48)
    function halo(x,z,r,d,ink) {
      c.save();c.translate(x,z);c.scale(r,d)
      const fill=c.createRadialGradient(0,0,.18,0,0,1)
      fill.addColorStop(0,ink);fill.addColorStop(1,ink.slice(0,7)+'00')
      c.fillStyle=fill;c.fillRect(-1,-1,2,2)
      c.restore()
    }
    for(const s of sides) {
      for(const z of [-7.27,-15.71]){
        const x=s*6.47
        halo(x,z,3.39,3.39,'#a32d4caa')
        c.strokeStyle='#be765c';c.lineWidth=.029
        for(const r of [2.53,2.63]){c.beginPath();c.arc(x,z,r,0,tau);c.stroke()}
        halo(x,z,2.52,1.77,'#000318f1')
        for(const i of sides)for(const j of sides)halo(x+i*.99,z+j*1.61,.59,.57,'#03051aed')
      }
      for(const z of [-7.95,-15.48]) {
        for(let j=-2;j<=2;j++)halo(12.3*s,z+j*1.18,1.92,.89,j%2?'#ea168174':'#18b4f867')
      }
      for(const z of [-4.28,-11.77,-19.18])halo(9.83*s,z,1.31,1.35,'#0d0a21eb')
    }
    for(let i=-3;i<=3;i++)halo(i*1.55,-18.95,.56,.54,'#03051ae3')
    halo(0,-20.41,8.06,1.52,'#fd246391')
  })
  const floor=panel(0,.03,-12,31.8,23.83,parquet)
  floor.rotation.x=-Math.PI/2
  floor.material.transparent=false
  floor.material.depthWrite=true
  const screens=[slotFace(0),slotFace(1),slotFace(2)]
  for(const s of sides){
    for(const x of [3.18,3.32,9.85,14.9]){
      box(s*x,.034,-11.99,x===3.32?.09:.04,.012,23.82,brass)
    }
    for(const y of [.22,3.94,4.95]){
      box(s*15.61,y,-11.92,.11,.16,23.58,y===3.94?pink:brass)
      box(s*8,y,-23.56,15.6,.16,.12,y===3.94?pink:brass)
      box(s*10.39,y,-.54,10.22,.095,.1,y===3.94?teal:brass)
    }
    for(const x of [8.33,13.35])panel(s*x,2.24,-.61,4.5,2.9,fan,Math.PI)
    for(const x of [4.13,10.18,14.91]) {
      box(s*x,5.2,-12,.27,.16,23.86,bronze)
      box(s*x,5.1,-12,.08,.055,23.82,x===10.18?teal:ivory)
    }
    for(const z of [-4.28,-11.77,-19.18]){
      const x=s*9.83
      box(x,2.56,z,.67,5.13,.67,wine)
      block(x,z,.7,.7,0,5.28)
      for(const k of sides)box(x+.34*k,2.56,z,.045,4.42,.18,pink)
      for(const y of [.26,4.88])box(x,y,z,1.03,.43,1.02,brass)
      box(x,4.55,z,1.11,.13,1.1,amber)
      box(s*15.52,2.45,z,.22,4.66,.55,bronze)
    }
    for(const z of [-7.95,-15.48]){
      const x=s*14.29
      box(x,1.31,z,2.44,2.54,6.13,purple)
      block(x,z,2.54,6.13,0,2.75)
      box(x,2.59,z,2.43,.14,6.18,brass)
      box(x,2.7,z,2.43,.1,6.22,blush)
      panel(s*13.02,3.36,z,4.12,1.03,titleArt,-s*Math.PI/2)
      box(s*13.24,3.28,z,.23,1.28,6.22,navy)
      for(let j=-2;j<=2;j++) {
        const zp=z+j*1.18, color=[pink,teal,amber][(j+2)%3]
        box(s*13.16,1.36,zp,.65,2.35,1.13,deep)
        box(s*12.76,1.05,zp,.25,1.57,1.04,blue)
        panel(s*12.59,1.63,zp,.89,1.34,screens[(j+2)%3],-s*Math.PI/2)
        box(s*12.51,.91,zp,.49,.12,1.06,brass)
        box(s*12.44,.98,zp,.16,.08,.42,color)
        box(s*12.75,.44,zp,.26,.62,.98,navy)
        box(s*12.8,2.39,zp,.14,.09,1.09,color)
        box(s*12.77,1.49,zp-.535,.1,1.94,.045,color)
      }
      box(s*12.43,.16,z,.34,.3,6.09,bronze)
      box(s*12.24,.19,z,.07,.055,6,pink)
      block(s*12.64,z,.8,6.1,0,1.2)
      glow(s*12.22,1.66,z,3.7,'#ff257e',.22)
    }
    for(const z of [-3.04,-20.47])panel(s*15.42,2.05,z,3.62,2.11,fan,-s*Math.PI/2)
  }
  // Gaming salons, with an inlaid felt oval, exposed hands of cards and stacks
  // of chips. Station names and interactions are projected by the game HUD.
  function chair(x,z){
    const r=.38
    cyl(x,.33,z,.094,.16,.63,brass,8)
    cyl(x,.09,z,.31,.34,.11,bronze,8)
    cyl(x,.64,z,r,r,.1,gold,10)
    cyl(x,.75,z,r,r,.14,wine,10)
    disk(x,z,.39,.84)
  }
  function gameTable(x,z,k){
    const felt=k?'#0b6c73':'#0b7358'
    const oval=(y,r,h,c)=>{
      const m=cyl(x,y,z,r,r,h,c,20)
      m.scale.x*=1.48
      return m
    }
    const edge=torus(x,1.139,z,.782,.018,amber,tau,32)
    edge.rotation.x=-Math.PI/2
    edge.scale.x=1.55
    oval(.55,.67,1.05,purple)
    oval(.15,.73,.15,bronze)
    oval(.89,.78,.15,brass)
    oval(1,1.25,.19,woodTone)
    oval(1.064,1.235,.1,gold)
    oval(1.113,1.15,.048,felt)
    block(x,z,3.68,2.42,0,1.18)
    for(const sx of sides)for(const sz of sides) {
      const angle=(sx*sz)*.25
      chair(x+sx*.99,z+sz*1.61)
      box(x+sx*.78,1.152,z+sz*.71,.23,.017,.35,ivory,angle)
      box(x+sx*.76,1.163,z+sz*.72,.079,.018,.093,sz<0?deep:velvet,.68)
      for(let j=0;j<3;j++)cyl(x+sx*.49,1.17+j*.039,z+sz*.59,.073,.073,.04,[pink,cream,teal][j],7)
    }
    if(k){
      cyl(x,1.184,z,.49,.49,.1,bronze,20)
      cyl(x,1.249,z,.42,.42,.038,deep,20)
      for(let j=0;j<16;j++){
        const a=j*tau/16
        box(x+.33*Math.sin(a),1.285,z+.33*Math.cos(a),.11,.035,.13,j%2?velvet:gold,a)
      }
      cyl(x,1.35,z,.07,.14,.22,brass,10)
    }else {
      for(let i=-2;i<=2;i++)box(x+i*.32,1.154,z,.24,.024,.38,i%2?blush:cream)
    }
  }
  const woodTone='#4a263c', velvet='#d92348'
  for(const s of sides){
    gameTable(6.47*s,-7.27,s>0)
    gameTable(6.47*s,-15.71,false)
  }
  // Dice table in the rear section with a clear path down either side.
  box(0,.57,-15.71,3.5,1.14,1.75,bronze)
  box(0,1.16,-15.71,3.6,.09,1.85,brass)
  box(0,1.21,-15.71,3.49,.03,1.73,'#17725e')
  for(let i=-3;i<=3;i++)box(i*.4,1.23,-15.71,.015,.02,1.5,amber)
  for(const s of sides){
    box(0,1.3,-15.71+s*.85,3.68,.21,.14,wine)
    box(s*1.74,1.3,-15.71,.14,.21,1.73,wine)
    box(s*.48,1.37,-15.71,.28,.28,.28,velvet,s*.26)
    for(let j=-1;j<=1;j++)cyl(s*.48+j*.071,1.518,-15.71+j*.056,.022,.022,.015,ivory,6)
  }
  block(0,-15.71,3.68,1.85,0,1.44)
  // Back bar with lit bottle shelves and the evening sun frieze.
  for(const s of sides){
    box(s*10,2.08,-23.34,8.61,3.54,.5,deep)
    panel(s*9.95,2.14,-23.03,7.2,3.47,fan)
    for(const x of [5.94,14.02]) {
      box(s*x,2.28,-22.93,.29,4.35,.66,brass)
      box(s*x,2.28,-22.55,.077,3.56,.09,teal)
    }
  }
  box(0,2.24,-23.16,10.78,4.1,.68,blue)
  panel(0,3.57,-22.74,6.61,1.28,titleArt)
  for(let j=0;j<2;j++){
    const y=1.4+j*.76
    box(0,y,-22.68,10.29,.11,.58,amber)
    for(let i=-13;i<=13;i++){
      const x=i*.354
      if(i%7===0)continue
      const c=[pink,cyan,coral,amber,teal][Math.abs(i+j)%5]
      box(x,y+.22,-22.67,.197,.34,.17,c)
      box(x,y+.46,-22.67,.084,.15,.09,c)
      box(x,y+.24,-22.57,.154,.13,.023,cream)
    }
  }
  box(0,.6,-20.43,12.08,1.2,1.01,wine)
  box(0,1.21,-20.43,12.36,.15,1.39,brass)
  box(0,1.31,-20.43,12.38,.08,1.37,deep)
  box(0,.97,-19.9,12.21,.071,.09,pink)
  block(0,-20.43,12.32,1.36,0,1.33)
  block(0,-23.11,12,.98,0,4.22)
  for(let i=-3;i<=3;i++) {
    arch(i*1.55,.53,-19.9,.46,.36,amber,.026)
    chair(i*1.55,-18.95)
  }
  for(const z of [-5.07,-12.03,-18.8]){
    box(0,5.16,z,31.26,.1,.21,brass)
    cyl(0,4.88,z,.32,.19,.68,brass,10)
    for(const [y,r,c] of [[4.63,1.43,gold],[4.5,1.47,ivory],[4.1,.97,amber],[3.82,.57,pink]]) {
      const ring=torus(0,y,z,r,.066,c,tau,24)
      ring.rotation.x=Math.PI/2
    }
    for(let i=0;i<16;i++){
      const a=i*tau/16, x=Math.cos(a), u=Math.sin(a)
      box(x*1.31,4.27,z+u*1.31,.112,i%2?.54:.73,.11,i%2?amber:cream,-a)
      box(x*.91,4,z+u*.91,.104,.49,.1,ivory,-a)
      if(i%4===0)beam([0,4.81,z],[x*1.42,4.59,z+u*1.42],.053,brass,5)
    }
    ball(0,3.91,z,.47,.44,.47,ivory,10)
    glow(0,4.05,z,5.61,'#ff8844',.41)
  }
}
