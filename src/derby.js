import * as T from 'three'

const { sin, cos, PI, abs, min, max, atan2, hypot, acos } = Math
const tau = 2 * PI
const ivory = '#fff1cd', gilt = '#dc9344', palm = '#0d625f', jade = '#139a89', navy = '#112e40', coral = '#ea5a50'
const mint = '!#73ffe0', candle = '!#fff7c7', gold = '!#ffca62'
const silk = [
  ['#a33e21','#431e25','#fa2643','#ffd849'],
  ['#e3dbcc','#705555','#1549a5','#7af9eb'],
  ['#452234','#201831','#ff8e12','#fff4d5'],
  ['#bc602e','#442527','#018778','#ffea9e'],
]

// A horse runs toward local +X. Elliptical cross-sections describe the barrel,
// haunches, head, silks and tack. A single skinned mesh carries all these
// colours and the moving limbs, so each runner only adds two draw calls.
function racehorse(v, lane, game) {
  const [coat,mane,jersey,trim] = silk[lane]
  const leather='#40202b', cream='#ffecd5', ink='#1a1824'
  const positions=[], colors=[], indices=[], joints=[], weights=[], bones=[]
  function joint(parent,x=0,y=0,z=0) {
    const b = new T.Bone()
    bones.push(b)
    b.position.set(x,y,z)
    if(parent) parent.add(b)
    return b
  }
  function form(bone,color,path,n=7) {
    const id=bones.indexOf(bone), c=new T.Color(color)
    let start=positions.length/3
    for(let i=0;i<path.length;i++) {
      const [x,y,z,r,d=r]=path[i]
      const a=path[max(0,i-1)], b=path[min(path.length-1,i+1)]
      const theta=atan2(b[1]-a[1],b[0]-a[0])
      for(let j=0;j<n;j++){
        const phase=tau*j/n
        positions.push(x-r*sin(theta)*cos(phase),y+r*cos(theta)*cos(phase),z+d*sin(phase))
        colors.push(c.r,c.g,c.b)
        joints.push(id,0,0,0)
        weights.push(1,0,0,0)
        if(i) {
          const k=start+(i-1)*n, u=k+j, w=k+(j+1)%n
          indices.push(u,w,u+n, w,w+n,u+n)
        }
      }
    }
    const end=start+(path.length-1)*n
    for(let j=1;j<n-1;j++) indices.push(start,start+j+1,start+j, end,end+j,end+j+1)
  }
  function rod(b,c,a,z,r,q=r,n=5) {
    form(b,c,[[...a,r],[...z,q]],n)
  }
  const root=joint(null)
  const body=joint(root,0,1.26)
  form(body,coat,[
    [-.95,-.01,0,.115,.145],[-.83,.036,0,.303,.281],[-.62,.045,0,.353,.325],
    [-.35,0,0,.294,.287],[-.05,-.04,0,.345,.315],[.31,-.025,0,.378,.328],
    [.58,.016,0,.367,.295],[.75,.015,0,.265,.248],[.85,.035,0,.13,.13],
  ],10)
  const head=joint(body,.48,.115)
  form(head,coat,[[-.105,.07,0,.264,.24],[.16,.185,0,.235,.205],
    [.315,.41,0,.178,.14],[.515,.555,0,.145,.124]],8)
  form(head,mane,[[-.28,.195,0,.014,.03],[.067,.39,0,.088,.085],
    [.27,.57,0,.083,.075],[.47,.687,0,.03,.04]],6)
  form(head,coat,[[.366,.54,0,.126,.127],[.533,.56,0,.18,.157],[.72,.44,0,.131,.122],[.908,.302,0,.096,.106]],8)
  form(head,mane,[[.84,.339,0,.105,.113],[.922,.295,0,.098,.113],[.966,.268,0,.062,.096]],8)
  form(head,leather,[[.775,.4,0,.124,.123],[.81,.377,0,.12,.119]],8)
  form(head,cream,[[.658,.656,0,.047,.043],[.824,.474,0,.022,.028]],5)
  for(const s of [-1,1]) {
    rod(head,coat,[.466,.648,s*.088],[.398,.858,s*.13],.066,.008)
    rod(head,ink,[.605,.551,s*.143],[.627,.577,s*.149],.029,.024)
    rod(head,leather,[.44,.63,s*.121],[.55,.434,s*.16],.022)
    rod(head,leather,[.55,.434,s*.16],[.91,.292,s*.11],.018)
    rod(head,gilt,[.858,.303,s*.106],[.86,.307,s*.143],.047,.041,7)
    rod(body,leather,[1.34,.42,s*.126],[.49,.401,s*.17],.012)
  }
  const tail=joint(body,-.818,.115)
  form(tail,mane,[[0,0,0,.083],[-.23,-.06,0,.126],[-.44,-.26,.04,.083],[-.69,-.37,0,.015]])
  // Saddlecloth, white breeches, kneeling boots and stirrups.
  form(body,jersey,[[-.44,.125,0,.194,.37],[-.32,.128,0,.216,.395],[.044,.145,0,.202,.374],[.145,.165,0,.145,.35]],8)
  for (const s of [-1,1]) {
    rod(body,trim,[-.36,.119,s*.385],[-.14,.119,s*.393],.047)
    rod(body,cream,[-.14,.43,s*.16],[.15,.223,s*.351],.12,.087)
    rod(body,ink,[.147,.235,s*.35],[-.044,-.029,s*.363],.077,.05)
    rod(body,ink,[-.058,-.02,s*.363],[.071,-.014,s*.36],.057,.042)
    rod(body,gilt,[-.058,-.067,s*.379],[.066,-.051,s*.38],.016)
  }
  const rider=joint(body,-.162,.43)
  form(rider,cream,[[-.12,-.048,0,.098,.12],[.035,.017,0,.125,.156],[.123,.05,0,.081,.12]])
  form(rider,jersey,[[.027,.029,0,.119,.13],[.265,.205,0,.166,.175],[.416,.27,0,.14,.154]],8)
  for(const s of [-1,1]){
    rod(rider,jersey,[.38,.267,s*.126],[.307,.074,s*.206],.081,.06)
    rod(rider,trim,[.307,.083,s*.206],[.605,-.022,s*.16],.058,.04)
    rod(rider,ink,[.556,0,s*.16],[.659,-.041,s*.166],.051)
  }
  form(rider,'#aa6447',[[.401,.291,0,.08],[.506,.379,0,.129],[.583,.441,0,.096]],8)
  form(rider,ink,[[.544,.351,0,.123,.125],[.583,.403,0,.129,.122]],8)
  form(rider,jersey,[[.48,.442,0,.15,.154],[.49,.53,0,.128,.127],[.482,.58,0,.052,.066]],9)
  rod(rider,trim,[.46,.43,0],[.715,.402,0],.038,.02)

  // Each foreleg folds forward at the knee. The rear hocks bend back.
  const legs=[]
  for(const end of [1,-1]) for (const side of [1,-1]) {
    const upper=joint(body,end*.581,-.065,side*.192)
    const lower=joint(upper,0,-.614)
    const hoof=joint(lower,0,-.594)
    form(upper,coat,[[0,.132,0,.118],[0,-.035,0,.16,.138],[end*.022,-.27,0,.114,.09],[0,-.624,0,.065]],7)
    form(lower,coat,[[0,.045,0,.072],[0,-.101,0,.068],[0,-.49,0,.041],[0,-.622,0,.049]],6)
    if(side*end>0) rod(lower,cream,[0,-.414,0],[0,-.602,0],.057,.062,6)
    form(hoof,ink,[[0,.034,0,.052,.053],[.024,-.046,0,.071,.065],[.05,-.121,0,.101,.076]],7)
    legs.push({upper,lower,hoof,end,phase:(side>0 ? .115 : 0)+(end>0 ? 0 : .445)})
  }
  const shape=new T.BufferGeometry()
  shape.setAttribute('position',new T.Float32BufferAttribute(positions,3))
  shape.setAttribute('color',new T.Float32BufferAttribute(colors,3))
  shape.setAttribute('skinIndex',new T.Uint16BufferAttribute(joints,4))
  shape.setAttribute('skinWeight',new T.Float32BufferAttribute(weights,4))
  shape.setIndex(indices)
  shape.computeVertexNormals()
  const runner=new T.SkinnedMesh(shape,new T.MeshLambertMaterial({vertexColors:true,flatShading:true}))
  runner.add(root)
  // The sections above are already authored relative to each bone's pivot.
  runner.bind(new T.Skeleton(bones,bones.map(()=>new T.Matrix4())),new T.Matrix4())
  runner.boundingSphere=new T.Sphere(new T.Vector3(0,1.23,0),2.15)
  const shadow=new T.Mesh(new T.CircleGeometry(1,16),new T.MeshBasicMaterial({
    color:'#34132b',transparent:true,opacity:.35,depthWrite:false,
  }))
  shadow.rotation.x=-PI/2
  shadow.position.y=.072
  shadow.scale.set(1.38,.44,1)
  runner.add(shadow)
  v.g.add(runner)
  v.animate(runner,(t)=>{
    const track=game?.overrideTrack||game?.derbyStatus
    const state=track && runState(track,game.now(),lane)
    const course=t/14.5+lane*.021+.03*sin(.78*t+lane*1.81)
    const [x,z,angle]=state ? [state.x,state.z,state.angle] : oval(course,7.26+lane*1.12)
    runner.position.set(x,.049,z)
    runner.rotation.y=-angle
    const stride=state ? min(1,state.speed/6.8) : 1
    const u=(state ? state.strides : t*(2.13+lane*.048))+.18*lane, k=u*tau
    body.position.y=1.25+stride*(.066*cos(k+.83)+.021*sin(2*k))+.078*(1-stride)
    body.rotation.z=.052*sin(k-.5)*stride
    head.rotation.z=(.08*sin(k+.85)-.086)*stride+.058*sin(t*2.65+lane)*(1-stride)
    tail.rotation.z=.22*sin(k-.83)-.018
    tail.rotation.y=.23*cos(k*.63)+.19*sin(t*2+lane)*(1-stride)
    rider.rotation.z=(-.146+.105*sin(k+1.72))*stride+.16*(1-stride)
    rider.position.y=.422+.058*cos(k+1.08)*stride
    for(const {upper,lower,hoof,end,phase} of legs) {
      const f=((u+phase)%1+1)%1, a=max(0,(f-.27)/.73)
      const lift=sin(a*PI)*stride
      const target=f<.27 ? .579-1.158*f/.27 : -.579*cos(a*PI)
      const h=body.position.y+upper.position.y+end*.581*sin(body.rotation.z)-.12-lift*(end===1?.41:.34)
      const dx=(target+.116*sin(2*PI*a))*stride
      const d=min(1.207,hypot(dx,h))
      const turn=atan2(dx,h)
      const knee=turn+end*acos((d*d+.614**2-.594**2)/(2*d*.614))
      upper.rotation.z=knee-body.rotation.z
      lower.rotation.z=turn-end*acos((d*d+.594**2-.614**2)/(2*d*.594))-knee
      hoof.rotation.z=-knee-lower.rotation.z-.7*lift
    }
  })
}

const straight=12.65
function oval(f,r) {
  const half=2*straight+PI*r
  let d=((f%1+1)%1)*2*half
  const side=d<half?1:-1
  d%=half
  if(d<2*straight) return [side*(d-straight),-21+side*r,side>0?0:PI]
  const a=(d-2*straight)/r
  return [side*(straight+r*sin(a)),-21+side*r*cos(a),(side>0?0:PI)-a]
}

// Lap fractions are fitted to each lane. Every nose passes the same
// physical finish stripe at the corresponding server time.
const sprint=2/20.5, finishX=4.43
const knots=[0,3,6,9,12,15,18,20,21.3]
function motion(track,sec,lane) {
  if (sec >= 0 && sec < 22) {
    const keys=track.keys
    const phase=sec<1.6 ? sec*sec/3.2 : sec-.8
    if(sec>=20 && track.sprint){
      const q=min((sec-20)*10,track.sprint.length-1), j=Math.floor(q)
      const a=track.sprint[j][lane], b=track.sprint[min(j+1,track.sprint.length-1)][lane]
      return phase*sprint+(a+(b-a)*(q-j))*.001
    }
    let j=1
    while(j<knots.length-1 && sec>=knots[j])j++
    j=min(j,keys.length-1)
    if(!j)return phase*sprint
    const t=max(0,min(1,(sec-knots[j-1])/(knots[j]-knots[j-1])))
    const a=keys[j-1][lane],b=keys[j][lane]
    return phase*sprint+(a+(b-a)*t*t*(3-2*t))*.001
  }
  // Coast, circle back at parade pace, then brake to a stop at the gate.
  const before=sec<0, dt=before ? sec+43 : sec-22
  const arrival=(before ? track.carry[lane] : track.keys.at(-1)[lane])*.001+.7*sprint
  const v=(1-arrival-2*sprint)/37
  const n=dt<4 ? arrival+dt*(sprint+(v-sprint)*dt/8)
      :dt<38 ? 1-(39-dt)*v
      :dt<40 ? 1-v*(40-dt)**2/4 : 1
  return n + (before ? -1 : 2)
}
export function runState(track,now,lane) {
  const sec=max(-35,(now-track.start)/1000)
  const fraction=motion(track,sec,lane)
  const r=7.26+lane*1.12, length=4*straight+tau*r
  const speed=max(0,(fraction-motion(track,sec-.012,lane))*length/.012)
  const [x,z,angle]=oval(fraction+(straight+finishX)/length,r)
  return {x,z,angle,fraction,speed,strides:fraction*(23+lane)}
}

// Retracting illuminated start stalls. The ground rails stay clear for the
// second lap and the moving pieces are kept outside the static geometry batch.
function stalls(v,game){
  const gates=new T.Group()
  function beam(x,y,z,w,h,d,col,parent=gates){
    const m=v.box(x,y,z,w,h,d,col)
    parent.add(m)
  }
  beam(4.7,3.05,-12.06,2.72,.24,4.76,palm)
  beam(4.7,3.19,-12.06,2.78,.06,4.79,gold)
  for(let j=0;j<5;j++){
    const z=-14.3+1.12*j
    for(const x of [3.48,5.93]) beam(x,1.53,z,.08,3.05,.068,palm)
    beam(4.7,.86,z,2.46,1.29,.054,navy)
    beam(4.7,1.53,z,2.46,.054,.066,gilt)
  }
  const leaves=[]
  for(let j=0;j<4;j++){
    const z=-13.74+j*1.12
    beam(6.1,3.05,z,.065,.23,1.03,'!'+silk[j][2])
    for(const s of [-1,1]){
      const leaf=new T.Group()
      leaf.position.set(5.99,0,z-.515*s)
      gates.add(leaf);leaves.push([s,leaf])
      beam(0,1.05,.25*s,.06,1.25,.49,jade,leaf)
      for(const y of [.5,1.65,2.32])beam(0,y,.25*s,.075,.066,.49,gold,leaf)
      for(const u of [.035,.26,.461])beam(0,1.965,u*s,.045,.72,.041,ivory,leaf)
    }
  }
  gates.visible=false
  v.animate(gates,()=>{
    const track=game?.overrideTrack||game?.derbyStatus
    if(!track)return
    const age=(game.now()-track.start)/1000
    gates.visible=age>-3.95&&age<3.4
    if(!gates.visible)return
    gates.position.y=-3.32*max(0,min(1,max((-3.2-age)/.75,(age-2.3)/1.1)))
    for(const [s,leaf] of leaves) leaf.rotation.y=s*PI*.5*min(1,max(0,(age+.17)*4))
  })
}

export function derby(v,game) {
  grounds(v)
  if(game)stalls(v,game)
  for(let i=0;i<4;i++) racehorse(v,i,game)
}

function art(w,h,draw) {
  const c=document.createElement('canvas')
  c.width=w;c.height=h
  draw(c.getContext('2d'),w,h)
  return c
}

// Hand-drawn race club seal. The mane follows the same fluted line as the
// marquee wings. The inside strokes and crown stay readable at road distance.
function emblem() {
  return art(720,720,c=>{
    c.translate(360,360)
    const metal=c.createLinearGradient(-130,-250,80,228)
    for(const [stop,k] of [[0,'#fff9cc'],[.47,'#ffbf4b'],[.69,'#ffea85'],[1,'#f69926']])metal.addColorStop(stop,k)
    const paint=(path,color)=>{c.fillStyle=color;c.fill(new Path2D(path))}
    c.shadowColor='#ffc453';c.shadowBlur=13
    paint('M -142 226 Q -125 114 -44 45 Q 52 -34 51 -105 Q 79 -66 66 -21 L 120 10 L 159 70 Q 178 97 216 64 L 240 41 L 192 -46 L 154 -143 L 109 -184 L 89 -264 L 58 -206 L 8 -248 L 20 -187 Q -108 -182 -188 -60 L -111 -99 Q -178 -57 -242 48 L -149 0 Q -204 51 -232 145 L -121 70 Q -172 127 -174 207 Z',metal)
    c.shadowBlur=0
    paint('M 66 -25 L 40 49 Q -41 134 -25 233 L 92 210 Q 48 135 97 53 Z',metal)
    paint('M 98 -116 L 146 -112 L 125 -89 L 105 -94 Z M 194 19 L 219 28 L 210 43 L 193 37 Z M -129 133 Q -65 25 -14 4 Q -51 47 -129 133 M -133 -29 Q -86 -116 3 -133 Q -68 -88 -133 -29','#0a3b42')
    paint('M 191 -43 L 145 22 L 136 14 L 183 -51 Z M 95 -187 Q 70 -73 93 -15 L 76 -15 Q 55 -75 83 -191','#7a4628')
    c.fillStyle='#ffeff2';c.beginPath();c.arc(120,-104,5,0,tau);c.fill()
    for(const [x,y] of [[-191,-174],[210,-170],[167,154]]) {
      c.save();c.translate(x,y)
      paint('M 0 -30 L 8 -8 L 27 0 L 8 8 L 0 29 L -8 8 L -26 0 L -8 -8 Z','#fff4ad')
      c.restore()
    }
  })
}

function marquee() {
  return art(2048,300,c=>{
    c.font='900 229px Georgia, serif'
    c.textAlign='center';c.textBaseline='middle'
    c.translate(1024,161)
    const title='ROYAL DERBY'
    c.scale(1780/c.measureText(title).width,1.07)
    const fill=c.createLinearGradient(0,-90,0,90)
    fill.addColorStop(0,'#ffffed');fill.addColorStop(.56,'#fff2a6');fill.addColorStop(1,'#ffbf59')
    c.fillStyle='#f28830';c.shadowColor='#ffd150';c.shadowBlur=29;c.shadowOffsetY=1
    c.fillText(title,0,6)
    c.fillStyle=fill;c.shadowBlur=0;c.fillText(title,0,0)
    c.lineWidth=3;c.strokeStyle='#fffdea';c.strokeText(title,0,0)
  })
}

function flag(v,x,y,z,color,size,offset) {
  v.cyl(x,y*.5,z,.043,.064,y,gilt,7)
  v.ball(x,y+.06,z,.115,.135,.115,gold,6)
  const cloth=new T.PlaneGeometry(size,size*.54,10,2)
  const position=cloth.attributes.position
  const pattern=[]
  for(let i=0;i<position.count;i++) {
    const f=position.getX(i)/size+.5
    position.setX(i,f*size)
    const k=new T.Color(i%11===2||i%11===8?ivory:color)
    pattern.push(k.r,k.g,k.b)
  }
  cloth.setAttribute('color',new T.Float32BufferAttribute(pattern,3))
  const mesh=new T.Mesh(cloth,new T.MeshBasicMaterial({vertexColors:true,side:T.DoubleSide}))
  mesh.position.set(x,y-.29*size,z)
  v.animate(mesh,t=>{
    for(let i=0;i<position.count;i++) {
      const f=(i%11)/10
      position.setZ(i,.122*size*f*sin(f*6-t*4+offset))
      position.setY(i,size*((1-Math.floor(i/11))*.27+f*(.066*cos(f*5-t*4+offset)-.055)))
    }
    position.needsUpdate=true
  })
}

function rim(r,steps=24) {
  const pts=[]
  for(const s of [1,-1]) for(let i=0;i<=steps;i++){
    const a=PI*i/steps
    pts.push([s*(straight+r*sin(a)),-21+s*r*cos(a)])
  }
  return pts
}

function track(v,seal) {
  const {box,cyl,block}=v
  // Flush, continuous lanes. Their lighter inside edges double as chalk lines.
  function strip(inner,outer,color) {
    const a=rim(inner,32),b=rim(outer,32)
    const vertices=[],faces=[]
    for(let i=0;i<a.length;i++){
      vertices.push(a[i][0],.041,a[i][1],b[i][0],.041,b[i][1])
      const j=i*2,k=(j+2)%(a.length*2)
      faces.push(j,j+1,k,k,j+1,k+1)
    }
    const geo=new T.BufferGeometry()
    geo.setAttribute('position',new T.Float32BufferAttribute(vertices,3))
    geo.setIndex(faces)
    geo.computeVertexNormals()
    v.g.add(new T.Mesh(geo,v.mat(color)))
  }
  strip(6.2,6.7,'#309a6f')
  for(let i=0;i<4;i++) {
    const r=6.7+i*1.12
    strip(r,r+.048,'#ffe6ac')
    strip(r+.048,r+1.12,i%2?'#c57c4b':'#d79761')
  }
  strip(11.18,11.28,ivory)
  strip(11.28,11.86,'#29906a')
  const grass='#21875d'
  box(0,.01,-21,2*straight,.054,12.4,grass)
  for(const s of [-1,1]) cyl(straight*s,.01,-21,6.21,6.21,.053,grass,64)
  for(let i=-4;i<5;i++)box(i*3,.039,-21,1.5,.008,12.39,'#349b61')
  // Two rails per circuit. The curved collider is continuous with the straights.
  for(const r of [6.38,11.59]){
    const edge=rim(r)
    for(let i=0;i<edge.length;i++){
      const [x,z]=edge[i], [a,b]=edge[(i+1)%edge.length]
      const angle=-atan2(b-z,a-x), width=hypot(a-x,b-z)+.035
      for(const [height,k] of [[.9,ivory],[.44,palm]]) box((x+a)/2,height,(z+b)/2,width,.095,.092,k,angle)
      if (r>10) block((x+a)/2,(z+b)/2,width,.18,angle,1)
      const count=width>20?16:1
      for(let k=0;k<count;k++) {
        const xx=x+k*(a-x)/count,zz=z+k*(b-z)/count
        box(xx,.47,zz,.1,.94,.1,i%2?ivory:palm,angle)
        box(xx,.99,zz,.138,.096,.138,gilt,angle)
      }
    }
  }
  for(let a=0;a<12;a++) for(let b=0;b<2;b++) {
    box(5.73+b*.2,.046,-10.05-.36*a,.2,.008,.36,(a+b)%2?ivory:navy)
  }
  for(const z of [-9.41,-14.62]){
    cyl(5.87,1.52,z,.09,.12,3.05,ivory,9)
    for(let i=0;i<4;i++)cyl(5.87,.39+i*.72,z,.13,.13,.36,coral,9)
    v.ball(5.87,3.07,z,.164,.164,.164,gold,8)
  }

  // Twin timing standards and the club shield in the infield.
  for(const s of [-1,1]){
    const x=s*8.75
    box(x,.4,-21,2.8,.79,1.9,palm)
    box(x,.85,-21,3,.13,2,gilt)
    flag(v,x,4.95,-21,s<0?coral:'#56debc',1.84,s)
    for(let j=-2;j<3;j++){
      box(x+j*.48,1.04,-21,.5,.38,1.64,j%2?'#2ab38a':'#187b65')
      v.ball(x+j*.48,1.24,-20.53,.27,.18,.26,j%2?'#fc5370':ivory,6)
    }
  }
  box(0,.43,-21,7.1,.79,1.55,palm)
  box(0,.86,-21,7.32,.15,1.65,gilt)
  box(0,1.64,-21,6.7,1.49,.78,navy)
  box(0,2.43,-21,7.15,.16,1,gilt)
  box(0,2.54,-21,6.95,.06,.96,mint)
  for(const s of [-1,1]){
    box(s*2.64,1.68,-20.59,.84,1.27,.13,jade)
    v.panel(s*2.64,1.68,-20.5,1,1,seal)
  }
  v.label(0,1.72,-20.575,4.17,.75,'MIRAGE CUP','#ffdd86')
}

function ticketHouse(v,s) {
  const {box,cyl,block,beam}=v
  const x=s*7.62
  block(x,-3.13,8.67,5.59,0,7.88)
  box(x,2.64,-3.13,8.52,5.27,5.34,ivory)
  box(x,.41,-3.17,8.64,.8,5.47,palm)
  box(x,.84,-3.17,8.7,.13,5.52,gilt)
  // Recessed brass-grille service windows and their striped canvas awning.
  box(x,2.06,-.44,6.73,2.92,.22,palm)
  for(let i=-1;i<=1;i++) {
    const u=x+i*2.13
    box(u,2.035,-.31,1.99,2.14,.08,gilt)
    box(u,2.04,-.242,1.86,2,.065,'#103249')
    box(u,2.28,-.19,1.78,.78,.02,'#215261')
    for(let j=-3;j<=3;j++) {
      if(abs(j)>1)box(u+j*.267,1.87,-.153,.038,1.37,.044,gilt)
      box(u+j*.267,2.813,-.15,.187,.225,.038,j%2?candle:mint)
    }
    box(u,2.6,-.15,1.95,.084,.034,gilt)
    box(u,1.21,-.124,1.97,.165,.2,gilt)
    box(u-.38,1.445,-.164,.24,.32,.04,'#ffd687')
    box(u,1.382,-.159,.34,.19,.05,'#0c1d36')
  }
  box(x,1.055,-.194,6.82,.137,.34,navy)
  box(x,3.5,-.3,6.84,.72,.36,navy)
  v.label(x,3.506,-.094,5.38,.506,s<0?'T I C K E T S':'C L U B   P A S S','#ffedaa')
  for(let i=0;i<17;i++){
    const u=x-3.2+i*.4, k=i%2?ivory:jade
    box(u,3.949,-.31,.404,.145,.554,k).rotation.x=.31
    box(u,3.813,-.071,.396,.202,.105,k)
  }
  for(const dx of [-3.725,3.725]) {
    const u=x+dx
    cyl(u,2.623,-.62,.432,.49,5.25,palm,12)
    for(const y of [.39,.67,4.61,4.86])cyl(u,y,-.62,.54,.54,.134,gilt,12)
    for(const n of [-1,1])box(u+.153*n,2.63,-.188,.055,3.65,.051,mint)
    box(u,2.63,-.143,.121,3.85,.063,gilt)
    v.glow(u,4.7,-.1,1.95,'#5dfbdc',.25)
  }
  for(let i=0;i<4;i++)box(x,4.19+i*.176,-.405,6.9,.067,.19,i===2?mint:palm)
  // Back windows overlook the promenade behind the stalls.
  for(let i=-2;i<=2;i++){
    const u=x+i*1.4
    box(u,2.63,-5.85,1.23,3.05,.14,palm)
    box(u,2.65,-5.953,1.037,2.72,.078,'#24435b')
    box(u,3.78,-6.004,1.04,.31,.031,candle)
    box(u,2.65,-6.015,.05,2.86,.045,gilt)
  }
  for (let j=0;j<4;j++){
    const u=3.288*s,z=-1.02-j*1.347
    box(u,2.34,z,.06,4.6,.71,palm)
    box(u-s*.053,2.25,z,.055,3.62,.062,mint)
    box(u-s*.104,3.69,z,.175,.64,.41,candle)
    for(const y of [3.37,4.015])box(u-s*.103,y,z,.25,.091,.49,gilt)
    beam([u,4.1,z],[u-.52*s,5.19,z],.092,gilt)
  }
}

function entrance(v,seal) {
  const {box,torus,cyl,panel,beam}=v
  const sign=marquee()
  box(0,.008,-3.24,23.97,.042,6.46,'#b09086')
  box(0,.039,-3.21,5.98,.022,6.4,'#16424b')
  for(let i=0;i<6;i++)for(const s of [-1,1]){
    box(s*2.61,.056,-.62-i*1.02,.059,.015,1.035,gilt)
    box(s*2.92,.056,-.62-i*1.02,.064,.015,1.035,mint)
    box(s*1.14,.061,-.8-i*.973,2.23,.018,.039,gilt,-s*.39)
  }
  box(0,5.446,-3.07,23.96,.742,5.834,palm)
  box(0,5.11,-3.04,23.985,.136,5.912,gilt)
  box(0,5.287,-3.019,23.97,.085,5.938,mint)
  box(0,5.685,-3.02,23.96,.094,5.919,gilt)
  for(let i=0;i<8;i++)box(0,5.021,-.49-i*.72,5.84,.066,.14,i%2?mint:candle)
  for(let i=0;i<58;i++)box((i-28.5)*.394,5.492,-.077,.126,.125,.109,candle)
  for(const s of [-1,1]){
    ticketHouse(v,s)
    // Stepped corner towers with fluted pilasters and horseshoe ornaments.
    box(s*9.59,6.65,-3.13,4.59,2.04,5.02,jade)
    for(let i=0;i<3;i++){
      const w=4.54-.62*i
      box(s*9.625,7.584+.303*i,-3.166,w,.293,5.15-.62*i,palm)
      box(s*9.625,7.707+.303*i,-3.166,w+.075,.099,5.237-.62*i,i===1?mint:gilt)
    }
    for (let j=-2;j<=2;j++)box(s*(11.444+j*.128),6.655,-.57,.067,1.68,.249,j%2?gold:palm)
    const shoe=torus(s*9.74,6.89,-.422,.668,.137,gold,PI*1.411,20)
    shoe.rotation.z=PI*.81
    for(let j=0;j<5;j++){
      const a=.81*PI+j*.353*PI
      v.ball(s*9.74+.665*cos(a),6.89+.665*sin(a),-.273,.073,.073,.032,ivory,6)
    }
    flag(v,9.82*s,10.35,-3.38,s<0?coral:jade,1.83,s)
  }
  for (const z of [-.706,-5.413]){
    const arc=torus(0,3.414,z,3.26,.133,gilt,PI,32)
    arc.scale.y=.51
    const tube=torus(0,3.414,z+(z> -3?.16:-.16),3.26,.064,candle,PI,32)
    tube.scale.y=.51
  }
  // A deep cornice with illuminated lettering on both sides of the gateway.
  box(0,6.957,-3.084,16.84,2.68,5.45,navy)
  for(let j=0;j<3;j++) {
    const w=15.68-1.96*j
    box(0,8.446+.49*j,-3.032,w,.52,4.237-.524*j,palm)
    box(0,8.665+.49*j,-3.032,w,.087,4.3-.524*j,j%2?gold:mint)
  }
  for (const [z,s] of [[-.272,1],[-5.89,-1]]) {
    box(0,6.948,z,16.95,2.63,.204,gilt)
    box(0,6.948,z+.111*s,16.76,2.437,.085,navy)
    for(const y of [5.817,8.058])box(0,y,z+s*.166,16.62,.055,.04,mint)
    panel(0,6.962,z+s*.202,16.48,2.35,sign,s===1?0:PI)
    for(let i=0;i<6;i++)for(const dir of [-1,1]){
      const a=(1+i*.753)*dir,b=(4.23+i*.67)*dir
      beam([a,8.327,z-.229*s],[b,10.888-i*.399,z-.229*s],.129,gilt,6)
      beam([a,8.327,z-.084*s],[b,10.888-i*.399,z-.084*s],.071,mint,6)
    }
  }
  const disk=cyl(0,10.139,-3.049,2.524,2.524,4.826,navy,48)
  disk.rotation.x=PI/2
  for(const [z,s] of [[-.483,1],[-5.658,-1]]) {
    torus(0,10.139,z,2.402,.133,gilt,tau,46)
    torus(0,10.139,z+s*.107,2.393,.053,mint,tau,46)
    torus(0,10.139,z,2.192,.041,gold,tau,44)
    panel(0,10.139,z+s*.099,5.238,5.238,seal,s===1?0:PI)
    for(let i=0;i<19;i++){
      const a=PI*i/18
      box(2.577*cos(a),10.139+2.577*sin(a),z-.063*s,.126,.376,.21,gold).rotation.z=a-PI/2
    }
  }
}

// Guests in the boxes share the residents' summer palette. Use static shapes
// here so the whole audience can be batched together with the stands.
function spectator(v,x,y,z,i) {
  const skin=['#d17f57','#f1af81','#8c503a','#f8cda4'][i%4]
  const cloth=[ivory,'#00baaa','#8261c4',coral,'#e03474','#3f75cc','#ffc54e'][i%7]
  const hat=i%3===0 ? '#efb965' : i%3===1 ? '#322438' : ivory
  const h=i%2?.04:0
  v.cyl(x,y+.67+h,z-.074,.224,.15,.542+h,cloth,7).scale.z*=.71
  v.ball(x,y+1.04+h,z-.135,.136,.179,.149,skin,6)
  v.ball(x,y+1.145+h,z-.108,.147,.104,.147,hat,6)
  v.box(x,y+1.061+h,z-.236,.242,.051,.077,navy)
  v.cyl(x,y+.934+h,z-.11,.078,.079,.116,skin,5)
  if (i%3!==1) v.cyl(x,y+1.12+h,z-.132,.225,.225,.034,hat,9)
  else v.ball(x,y+1.11+h,z+.018,.082,.09,.089,hat,5)
  for (const s of [-1,1]) {
    const u=x+.105*s,b=x+.204*s
    v.beam([u,y+.407,z-.071],[u,y+.413,z-.409],.097,navy,5)
    v.beam([u,y+.447,z-.409],[u,y+.084,z-.383],.071,skin,5)
    v.box(u,y+.073,z-.439,.13,.103,.232,navy)
    const cheering=i%5===1&&s===1
    const elbow=[b,y+(cheering?.957:.67)+h,z-.214]
    v.beam([b,y+.877+h,z-.092],elbow,.067,cloth,5)
    v.beam(elbow,[cheering?b+.064:u,y+(cheering?1.269:.544),z-.351],.052,skin,5)
  }
}

function stand(v,x,width,bays) {
  const {box,beam,cyl,block}=v
  block(x,-4.55,width,6.85,0,5.92)
  box(x,1.045,-1.46,width,2.08,.69,palm)
  box(x,2.11,-1.51,width+.08,.166,.86,gilt)
  box(x,1.823,-1.103,width,.076,.062,mint)
  for(let row=0;row<5;row++){
    const y=.31+.389*row,z=-7.248+1.228*row
    box(x,y/2,z,width,y,1.231,row%2?ivory:'#ccaa91')
    const seats=Math.floor(width/.775)
    for(let i=0;i<seats;i++){
      const u=x+(i-(seats-1)/2)*.757
      if(bays>1 && i%5===4)continue
      const cloth=(row+i)%4===2?coral:palm
      box(u,y+.25,z,.631,.147,.58,cloth)
      box(u,y+.48,z+.206,.64,.56,.13,cloth).rotation.x=.215
      box(u,y+.137,z,.13,.273,.23,navy)
      const ticket=row*17+i*5+bays
      if(ticket%13<4) spectator(v,u,y,z,ticket)
    }
  }
  const w=width/bays
  for(let bay=0;bay<bays;bay++) {
    const base=x-width/2+w*bay,mid=base+w/2
    // The fabric is a barrel vault with a contrasting gold scalloped edge.
    for(let i=0;i<8;i++) {
      const a=-PI*.5+i*PI/8,b=a+PI/8
      const x1=mid+w*.5*sin(a),x2=mid+w*.5*sin(b)
      const y1=5.35+1.02*cos(a),y2=5.35+1.02*cos(b)
      const angle=atan2(y2-y1,x2-x1),length=hypot(x2-x1,y2-y1)+.018
      box((x1+x2)/2,(y1+y2)/2,-4.61,length,.099,6.49,i%2?palm:jade).rotation.z=angle
      for(const z of [-1.32,-7.88]){
        box((x1+x2)/2,(y1+y2)/2-.087,z,length,.255,.14,gilt).rotation.z=angle
        box((x1+x2)/2,(y1+y2)/2-.098,z+(z< -4?-.085:.085),length,.075,.06,candle).rotation.z=angle
      }
    }
    for (const z of [-1.57,-7.693]) {
      for(const k of bay===bays-1?[0,1]:[0]){
        const u=base+k*w
        cyl(u,2.735,z,.075,.128,5.47,palm,8)
        beam([u,4.34,z],[u+(k?-.744:.744),5.69,z],.065,gilt,6)
      }
      v.ball(mid,5.451,z,.215,.26,.215,candle,8)
      beam([mid,5.6,z],[mid,6.309,z],.029,navy,5)
    }
  }
}

function grounds(v) {
  const seal=emblem()
  track(v,seal)
  entrance(v,seal)
  stand(v,-13.45,2.79,1)
  stand(v,17.527,10.885,3)
}
