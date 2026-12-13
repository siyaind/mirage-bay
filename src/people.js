// Island residents. All lengths are in metres. One shared geometry and fabric
// per outfit, one skeleton (and a single draw call) per individual.
import * as T from 'three'
import {costumes} from '../engine/progression.js'

const { PI, sin, cos, min, max, abs, sqrt } = Math
const tau = 2 * PI
const mix = (a, b, f) => a + (b - a) * f
const clamp = (a, lo = 0, hi = 1) => min(hi, max(lo, a))
const color = c => new T.Color(c)
const styles = [
  // height, complexion, hair, top, hem/trousers, cut, hair or hat
  [1,     0xdf935f, 0x302336, 0x04aaac, 0x172a49, 'aloha',  'wave'],
  [0.935, 0xf1af81, 0x6c3429, 0xfc6247, 0xb13638, 'dress',  'bun'],
  [1.02,  0x8c503a, 0x241b28, 0xffefd2, 0xb4434b, 'linen',  'straw'],
  [0.92,  0xc7764e, 0x352031, 0x04baae, 0xfff9e6, 'tank',   'bob'],
  [0.98,  0xeeba8d, 0xb8742b, 0x8261c4, 0xead5a9, 'polo',   'cap'],
  [0.963, 0x884436, 0x211c2d, 0xe03474, 0x912050, 'dress',  'wide'],
  [1.035, 0xbb6542, 0x2d242b, 0xe85b41, 0x146969, 'linen',  'crop'],
  [0.958, 0xf8cda4, 0xc18337, 0x3f75cc, 0x275499, 'dress',  'pony'],
  [1.03,  0x72382a, 0x231925, 0x242337, 0xe98036, 'tee',    'cap'],
]
const models = new Map()

// Two separate panels printed on a tropical shirt. UV wraps around the side
// seams. The lower border of the atlas is left white for unprinted surfaces.
function printFabric(tint) {
  if (typeof document === 'undefined') return null
  const tile = document.createElement('canvas')
  tile.width = 1024
  tile.height = 512
  const ctx = tile.getContext('2d')
  if (!ctx) return null
  const fill = (c, x, y, w, h) => { ctx.fillStyle = c; ctx.fillRect(x, y, w, h) }
  fill('#fff', 0, 0, 1024, 512)
  fill(tint || '#00a8ab', 0, 0, 1024, 474)
  function palm(x, y, angle, size, ink) {
    ctx.save()
    ctx.translate(x, y)
    ctx.rotate(angle)
    ctx.scale(size, size)
    ctx.fillStyle = ink
    ctx.strokeStyle = ink
    ctx.lineWidth = 3.3
    ctx.beginPath()
    ctx.moveTo(-31, 70)
    ctx.quadraticCurveTo(3, 4, -2, -63)
    ctx.stroke()
    for (let j = 0; j < 6; j++) {
      const width = [29, 44, 51, 48, 37, 27][j]
      for (const side of [-1, 1]) {
        ctx.save()
        ctx.translate(-21 * (1 - j/6) ** 2, 52 - j * 19 + (side > 0 ? 4 : 0))
        ctx.rotate(0.39 - j * .074)
        ctx.scale(side, 1)
        ctx.beginPath()
        ctx.moveTo(-1, 0)
        ctx.bezierCurveTo(7, -19, width * .72, -27, width, -39)
        ctx.quadraticCurveTo(width - 3, -18, width * .56, -13)
        ctx.lineTo(width * .75, -14)
        ctx.quadraticCurveTo(width * .53, -5, -1, 0)
        ctx.fill()
        ctx.restore()
      }
    }
    ctx.beginPath()
    ctx.moveTo(-2, -41)
    ctx.quadraticCurveTo(-17, -61, -9, -96)
    ctx.quadraticCurveTo(8, -71, -2, -41)
    ctx.fill()
    ctx.restore()
  }
  function flower(x,y,angle,s) {
    ctx.save()
    ctx.translate(x,y)
    ctx.rotate(angle)
    ctx.scale(s,s)
    for (let j=0; j<5; j++) {
      ctx.rotate(tau/5)
      ctx.fillStyle = j%2 ? '#ffefe1' : '#fff7ce'
      ctx.beginPath()
      ctx.moveTo(0,0)
      ctx.bezierCurveTo(-35,-23,-12,-51,-2,-44)
      ctx.bezierCurveTo(8,-53,28,-36,0,0)
      ctx.fill()
    }
    ctx.fillStyle = '#ffb337'
    ctx.beginPath(); ctx.arc(0,0,11,0,tau);ctx.fill()
    ctx.restore()
  }
  for(const off of [-1024,0,1024]){
    for(let j=0;j<8;j++)for(let i=0;i<4;i++)
      palm(off+j*129+(i%2)*70,i*122+33,1.34*(i+j),.94,
        tint ? ((i+j)%2?'#40174545':'#fff7cd40') : ((i+j)%2?'#008683':'#16bbb2'))
    for (const [x,y,angle,s] of [
      [76,84,.65,.87],[225,78,2.4,.78],[345,106,-2.4,1.14],[534,58,1.15,.86],
      [706,82,-.72,.99],[867,67,-2.44,.84],[983,152,2.48,.87],
      [90,276,2.77,1.02],[239,249,-.45,.95],[381,254,1.36,.79],
      [501,215,3.68,1.05],[651,271,.71,1.13],[813,207,2.78,.96],
      [134,442,-1.12,.97],[317,414,.86,1.17],[490,408,2.56,.94],
      [715,421,2.07,1.17],[901,365,-.38,1.14],
    ]) palm(off+x,y,angle,s,'#fff1c9')
    for(const [x,y,s] of [[156,167,.86],[438,131,1.05],[611,130,.71],[787,44,.74],
      [888,218,1.12],[784,320,.79],[207,358,.81],[590,380,.96],[1000,357,1.13]])flower(off+x,y,x,s)
  }
  fill('#fff',0,474,1024,38)
  const tex = new T.CanvasTexture(tile)
  tex.colorSpace = T.SRGBColorSpace
  tex.anisotropy=4
  return tex
}

function makeModel(index,outfit) {
  const [scale, tan, hair, shirt, bottom, cut, style] = styles[index]
  const tint=outfit?costumes[outfit].color:null
  const fabric=tint||shirt
  const dress = cut==='dress', slim=dress||cut==='tank', hero=index===0
  const glasses = [0,2,5,6,8].includes(index)
  const textile = hero ? printFabric(tint) : null
  const data = {position:[],color:[],uv:[],skinIndex:[],skinWeight:[]},faces=[]
  const names = ['hips','chest','head','thigh0','shin0','shoe0','arm0','fore0','thigh1','shin1','shoe1','arm1','fore1']
  let bone = 0
  const palette = new Map()
  function vertex(x,y,z,tint,shade=1,blend=0,uv,other=bone-1) {
    const id=data.position.length/3
    data.position.push(x,y,z)
    if (!palette.has(tint)) palette.set(tint,color(tint))
    const c=palette.get(tint)
    data.color.push(c.r*shade,c.g*shade,c.b*shade)
    data.uv.push(...(uv||[.5,.025]))
    data.skinIndex.push(bone,blend?other:bone,0,0)
    data.skinWeight.push(1-blend,blend,0,0)
    return id
  }
  function strips(rings,n) {
    for(let j=1;j<rings.length;j++){
      const a=rings[j-1],b=rings[j]
      for(let i=0;i<n;i++)faces.push(a[i],a[i+1],b[i], b[i],a[i+1],b[i+1])
    }
    const first=rings[0],last=rings.at(-1)
    for(let i=1;i<n-1;i++)faces.push(first[0],first[i+1],first[i],last[0],last[i],last[i+1])
  }
  // A contour is [height,half-width,half-depth,center-z,center-x,light,blend].
  function loft(tint,contours,n=12,pattern=false,other=bone-1) {
    const start=contours[0][0],h=contours.at(-1)[0]-start
    const rings=contours.map(([y,w,d,z=0,x=0,shade=1,blend=0])=>{
      const ids=[]
      for(let j=0;j<=n;j++){
        const a=tau*j/n-PI/2
        let uv
        if(pattern&&textile)uv=[j/n,1-(.015+.898*(1-(y-start)/h))]
        ids.push(vertex(x+w*sin(a),y,z+d*cos(a),uv?0xffffff:tint,shade,blend,uv,other))
      }
      return ids
    })
    strips(rings,n)
  }

  // Along an arbitrary centre line, loft an oval through each control.
  function stroke(tint,pts,n=6) {
    const line=pts.map(p=>new T.Vector3(...p.slice(0,3)))
    const rings=[]
    let side
    for(let i=0;i<line.length;i++){
      const t=line[min(i+1,line.length-1)].clone().sub(line[max(0,i-1)]).normalize()
      if(!side)side=abs(t.x)<.86?new T.Vector3(1,0,0):new T.Vector3(0,1,0)
      const f=side.clone().cross(t).normalize()
      side=t.clone().cross(f).normalize()
      const p=line[i], ids=[]
      for(let j=0;j<=n;j++){
        const w=pts[i][3],d=pts[i][4]??w,a=tau*j/n
        const v=p.clone().addScaledVector(side,w*sin(a)).addScaledVector(f,d*cos(a))
        ids.push(vertex(v.x,v.y,v.z,tint,pts[i][5]??1))
      }
      rings.push(ids)
    }
    strips(rings,n)
  }
  function ball(tint,x,y,z,w,h,d,n=8,m=5,shade=1) {
    const rings=[]
    for(let i=0;i<=m;i++) {
      const a=(i/m-.5)*PI
      rings.push([y+h*sin(a),w*cos(a),d*cos(a),z,x,shade])
    }
    loft(tint,rings,n)
  }
  function line(tint,a,b,r){stroke(tint,[[...a,r],[...b,r]])}
  function patch(tint,...pts) {
    const k=pts.map(([x,y,z])=>vertex(x,y,z,tint))
    for(let j=1;j<k.length-1;j++) faces.push(k[0],k[j],k[j+1])
  }
  function attachToWaist(start,weightAtHeight){
    for(let k=start;k<data.position.length/3;k++){
      const weight=weightAtHeight(data.position[k*3+1])
      data.skinIndex[k*4+1]=0
      data.skinWeight[k*4]=1-weight
      data.skinWeight[k*4+1]=weight
    }
  }
  // Pelvis, front creases and waist.
  const hip=slim?.092:.101
  const shoulder=slim?.176:.203
  const arms=slim?.93:1
  const belt=slim?.147:.173
  if(!dress) {
    loft(bottom,[[.89,.162,.099,0,0,.83],[.95,.185,.134],[1.01,.17,.129],[1.07,belt,.105]])
  }
  bone=1
  const t=slim?.86:1
  loft(tan,[[1.39,.076,.079,0,0,.7],[1.5,.065,.067,.007,0,.76],[1.6,.078,.07,.015,0,.98]])
  if(dress){
    // The two sides of the skirt follow the corresponding thighs. The middle
    // vertices share both weights, keeping the front and back panels closed.
    const start=data.position.length/3
    const lo=index===5?.605:.671
    loft(fabric,[[lo,.26,.214,.008,0,.88,1],[lo+.073,.235,.19,.008,0,.95,1],[.94,.193,.147,0,0,1,.95],[1.055,.147,.118,0,0,1,.55],[1.12,.146,.11,0,0,1,.32],[1.20,.15,.115,.006],[1.30,.177,.132,.01],[1.405,.163,.109],[1.458,.081,.068]],16)
    loft(bottom,[[1.058,.15,.12,0,0,1,.57],[1.116,.149,.114,0,0,1,.34]])
    loft(0xffcf72,[[lo+.012,.262,.216,.008,0,1,1],[lo+.034,.254,.211,.008,0,1,1]],16)
    for(let k=start;k<data.position.length/3;k++){
      const x=data.position[k*3],y=data.position[k*3+1]
      if(y>.945)continue
      const weight=clamp((.975-y)*3,0,.9)
      const side=clamp(.5+5*x)
      data.skinIndex.splice(k*4,4,0,3,8,0)
      data.skinWeight.splice(k*4,4,1-weight,weight*(1-side),weight*side,0)
    }
  } else {
    loft(fabric,[
      [hero?.934:1.014,.216*t,.155,0,0,.88,.97],
      [1.046,.196*t,.139,0,0,.97,.71],[1.116,.178*t,.126,0,0,.89,.5],
      [1.252,.211*t,.137,0,0,1,.13],
      [1.337,.232*t,.141,.012],[1.413,.227*t,.113,0],
      [1.447,.188*t,.096,0],[1.488,.078,.07,.003],
    ],16,hero)
    if(index===4){
      for (let i=0;i<3;i++)loft(i===2?0x704a98:0xe8cbf5,[[1.242+i*.044,.216,.144,.006],[1.274+i*.044,.224,.145,.007]],16)
    }
  }
  const gold=0xffba54, cuff=hero?(outfit?0x221940:0x007979):fabric
  if(cut==='aloha'||cut==='linen'||cut==='polo') {
    loft(cuff,[[1.447,.12,.095,.008],[1.505,.085,.083,.002]],12)
    // V-neck and folded collar, including two back panels.
    patch(tan,[-.08,1.478,.091],[0,1.317,.162],[.08,1.478,.091])
    for(const s of [-1,1]) {
      const folded = hero?(outfit?0x362952:0x008888):fabric
      patch(folded,[s*.071,1.505,.04],[s*.131,1.448,.093],[s*.09,1.346,.158],[s*.026,1.403,.139])
      line(hero?0xffefcb:fabric,[s*.13,1.447,.094],[s*.092,1.348,.159],.004)
      patch(folded,[s*.075,1.50,-.026],[s*.124,1.442,-.086],[0,1.419,-.123],[0,1.509,-.078])
      line(hero?0xffefcb:fabric,[0,1.419,-.124],[s*.124,1.442,-.086],.004)
    }
    if(hero) {
      const seams=[[.936,.157,.97],[1.046,.141,.71],[1.116,.128,.5],[1.252,.139,.13],[1.328,.155,0]]
      let prev
      for (const [y,z,blend] of seams){
        const a=vertex(-.009,y,z,cuff,1,blend),b=vertex(.009,y,z,cuff,1,blend)
        if(prev)faces.push(prev[0],prev[1],a,a,prev[1],b)
        prev=[a,b]
      }
      for(const [y,z,blend] of [[1.046,.142,.71],[1.116,.129,.5],[1.184,.135,.32],[1.254,.141,.13]]){
        const start=data.position.length/3
        ball(0xffefcb,0,y,z,.008,.008,.006,6,3)
        attachToWaist(start,()=>blend)
      }
    }
  } else {
    loft(index===8?0xec8652:gold,[[1.445,.11,.089],[1.475,.093,.076]],12)
  }

  for(let i=0;i<2;i++){
    const s=i?1:-1
    bone=3+5*i
    const x=hip*s, cal=slim?.93:1
    const trousers=index===3||index===4
    const knee=trousers?bottom:tan
    loft(knee,[
      [.460,.065*cal,.064,0,x,.85],[.504,.07*cal,.073,.006,x,.98],
      [.555,.068*cal,.073,0,x],[.69,.089*cal,.099,-.003,x,1],
      [.794,.085,.084,-.003,x,.77]
    ],10)
    if(!dress){
      const hem=trousers?.49:hero?.624:.65
      loft(bottom,[
        [hem,.093,.108,0,x,.84],[hem+.032,.098,.114,0,x,.97],
        [.77,.098,.12,0,x],[.87,.101,.132,-.009,x,1,.19],[.931,.098,.125,-.003,x,.96,.78],[.983,.072,.095,0,x,.92,.94]
      ],12,false,0)
      if(hero) {
        loft(0x384e72,[[hem+.014,.098,.113,0,x],[hem+.03,.101,.116,0,x]])
        const start=data.position.length/3
        stroke(0x28a9ac,[[x+s*.097,hem+.03,0,.007],[x+s*.099,.77,0,.007],[x+s*.102,.87,-.009,.007],[x+s*.099,.931,-.003,.007]])
        stroke(0x4c6282,[[x-s*.037,.854,-.126,.005],[x,.854,-.14,.005],[x+s*.052,.855,-.12,.005]])
        attachToWaist(start,y=>y>.87?.19+.59*ease(y,.87,.931):.19*ease(y,.77,.87))
      }
    }
    bone++
    loft(knee,[
      [.101,.041,.052,-.005,x,.88],[.179,.046,.052,-.01,x,.92],
      [.31,.064*cal,.072,-.024,x,1],[.387,.072*cal,.076,-.014,x,1],
      [.452,.062,.064,.003,x,.9,.1],[.502,.067,.07,.009,x,.98,.36],[.552,.064,.063,.005,x,.9,.9]
    ],10)
    if(hero){
      loft(0xfffbeb,[[.102,.051,.058,-.006,x],[.226,.054,.061,-.012,x]],10)
      loft(0x006b71,[[.192,.054,.061,-.011,x],[.202,.056,.062,-.011,x]],10)
    }
    bone++
    const sandal = dress||index===2
    const heel=sandal?0x884725:0x203a54
    const white=0xfffcf1
    loft(heel,[[.001,.063,.128,.037,x],[.02,.072,.139,.04,x],[.03,.071,.136,.04,x]])
    if(sandal){
      loft(tan,[[.024,.068,.134,.043,x],[.066,.067,.128,.042,x],[.13,.052,.068,-.002,x]])
      for(const z of [.068,.119])stroke(0xe69b5b,[[x-.053,.034,z,.017],[x,.107,z,.02],[x+.053,.034,z,.017]])
    }else {
      loft(white,[[.014,.074,.14,.041,x,.82],[.049,.075,.139,.04,x],[.082,.071,.123,.031,x],[.126,.063,.082,-.004,x],[.151,.063,.074,-.006,x]])
      loft(hero?0x11a79f:bottom,[[.117,.067,.066,-.028,x],[.151,.064,.067,-.023,x]])
      if(hero){
        line(0x03a6ad,[x+s*.071,.048,.035],[x+s*.061,.111,-.053],.012)
        for(let j=0;j<3;j++)line(0xdfddd5,[x-.035,.101+j*.011,.115-.023*j],[x+.035,.101+j*.011,.115-.023*j],.006)
      }
    }
    const ax=shoulder*s,el=ax+.055*s,wr=el+.018*s
    bone++
    loft(tan,[[1.077,.052*arms,.052,-.014,el,.86],[1.15,.057*arms,.063,-.015,el],[1.248,.071*arms,.077,0,ax+.036*s],[1.354,.067*arms,.071,0,ax+.017*s]])
    if(!slim){
      loft(fabric,[[1.194,.083,.094,-.008,el,.95],[1.235,.089,.099,-.005,el-.006*s,1],[1.337,.088,.109,0,ax+.024*s],[1.417,.078,.094,0,ax],[1.45,.046,.063,0,ax-.019*s],[1.457,.015,.026,0,ax-.032*s]],12,hero)
      loft(cuff,[[1.189,.084,.095,-.008,el],[1.21,.087,.098,-.008,el]])
    } else {
      loft(fabric,[[1.313,.076,.081,0,ax+.018*s],[1.392,.079,.086,0,ax],[1.45,.058,.065,0,ax-.009*s]])
    }
    bone++
    loft(tan,[[.841,.034,.037,.021,wr,.89],[.929,.041,.044,.008,wr,1],[1.044,.059,.062,-.008,el,1],[1.111,.055,.053,-.015,el,.93,.43],[1.156,.048,.055,-.014,el,.85,.95]],10)
    ball(tan,wr,.818,.033,.048,.074,.054,8,5)
    ball(tan,wr-s*.034,.828,.076,.022,.038,.022,6,4,.92)
    if(hero||slim)loft(i===0?0x293452:gold,[[.888,.041,.046,.014,wr],[i===0?.923:.903,.045,.049,.012,wr]],10)
    if(hero&&i===0)ball(0x9be5cf,wr+s*.039,.906,.018,.013,.026,.026,8,4)
  }

  bone=2
  loft(tan,[
    [1.511,.037,.044,.065,0,.85],[1.53,.076,.089,.036,0,.91],[1.57,.106,.108,.022],
    [1.635,.129,.122,.011],[1.704,.129,.122,.009],[1.766,.103,.109],[1.79,.058,.071]
  ],14)
  const lips=slim?0xa5363f:0x7a3a37
  const night=0x241f32
  for(const s of [-1,1]){
    ball(tan,s*.128,1.627,.007,.024,.04,.027,8,5,.96)
    ball(0xaf5d4a,s*.142,1.625,.017,.012,.025,.015,6,4,.92)
    if(slim)ball(gold,s*.135,1.593,.027,.011,.014,.012,7,4)
    if(glasses){
      const x=s*.06
      ball(night,x,1.65,.129,.066,.047,.021,12,7)
      ball(0x163950,x,1.647,.136,.057,.039,.019,12,6)
      line(night,[x+s*.041,1.666,.13],[s*.131,1.656,.009],.01)
      line(0x527791,[x-.024,1.659,.154],[x-.004,1.672,.152],.004)
    }else{
      ball(0xfffdee,s*.052,1.641,.121,.023,.021,.012)
      ball(night,s*.051,1.641,.133,.013,.018,.006)
      ball(0xffffff,s*.051-.004,1.65,.138,.004,.004,.003,5,4)
    }
    line(hair,[s*.034,1.692,.13],[s*.079,1.696,.111],.009)
  }
  if(glasses)line(night,[-.027,1.667,.141],[.027,1.667,.141],.007)
  ball(tan,0,1.608,.136,.024,.02,.021,7,5,.99)
  stroke(lips,[[-.038,1.579,.124,.004],[0,1.57,.131,.005],[.041,1.583,.124,.004]])
  loft(hair,[
    [1.567,.084,.061,-.046],[1.615,.128,.094,-.034],[1.687,.139,.123,-.016],
    [1.736,.144,.146,.006],[1.783,.118,.131,.002],[1.819,.06,.079,.001],[1.827,.015,.018]
  ],14)
  for(const s of [-1,1]){
    ball(hair,s*.121,1.693,.04,.016,.063,.044,7,5)
    if(slim) {
      stroke(hair,[[s*.118,1.720,.055,.033],[s*.122,1.619,.061,.016],[s*.109,1.572,.084,.003]])
    }
  }
  if(style==='wave'||style==='crop'){
    // Swept, tapered locks. Give the back silhouette as much detail as the quiff.
    const locks=hero?9:6
    for(let j=0;j<locks;j++){
      const a=(j/(locks-1)-.5)*2.95
      const x=.126*sin(a),z=-.13*cos(a)
      const f = j%2*.019
      stroke(hair,[
        [x*.56,1.787,z*.5,.042,.046,1.45],
        [x,1.732+f,z,.038,.033,1.2],
        [x*.97+.026,1.657+f,z*.95,.024,.02,.95],
        [x*.92+.033,1.632+f*1.8,z,.002,.002,.84]
      ],7)
    }
    for(let j=-2;j<=2;j++){
      const x=.051*j,d=.009*abs(j)
      stroke(hair,[
        [x-.021,1.707,.103-d,.042,.041,1.15],
        [x,1.772,.13-d,.049,.042,1.48],
        [x+.023,1.816-d,.097-d,.041,.042,1.69],
        [x+.053,1.828-d*.66,.022,.032,.034,1.53],
        [x+.069,1.833+(.005*(j%2)),.002,.002,.002,1.3]
      ],8)
    }
    stroke(hair,[[-.015,1.768,.116,.056],[-.09,1.734,.109,.042],[-.103,1.673,.1,.003]])
  }else if(style==='cap'){
    loft(fabric,[[1.701,.152,.158],[1.759,.151,.153],[1.817,.12,.114],[1.851,.037,.035]],14)
    ball(fabric,0,1.709,.134,.148,.014,.12,12,4)
    ball(0xfff6e4,0,1.768,.152,.03,.029,.007,8,4)
  }else if(style==='bun'){
    ball(hair,0,1.806,-.096,.097,.091,.105,10,8)
    loft(gold,[[1.788,.082,.086,-.069],[1.799,.08,.091,-.067]])
  }else if(style==='pony'){
    ball(hair,0,1.707,-.125,.09,.087,.057,9,5)
    stroke(hair,[[0,1.746,-.157,.049],[.021,1.642,-.184,.074],[.042,1.503,-.201,.056],[.006,1.429,-.215,.015]],10)
  }else if(style==='bob'){
    ball(hair,0,1.612,-.074,.147,.169,.101,12,7)
    for(const s of [-1,1]){
      ball(hair,s*.125,1.607,.01,.039,.129,.072)
    }
  }else{
    const brim=style==='wide'?.29:.202
    loft(0xffd692,[[1.692,brim*.99,brim],[1.711,brim,brim],[1.732,.171,.17],[1.83,.134,.142],[1.84,.104,.121]],16)
    loft(style==='wide'?fabric:night,[[1.728,.176,.176],[1.758,.165,.165]],16)
  }

  const geometry=new T.BufferGeometry()
  for(const key in data){
    const n=key==='uv'?2:key.startsWith('skin')?4:3
    geometry.setAttribute(key,key==='skinIndex'?new T.Uint16BufferAttribute(data[key],n):new T.Float32BufferAttribute(data[key],n))
  }
  geometry.setIndex(faces)
  geometry.computeVertexNormals()
  geometry.computeBoundingSphere()
  geometry.boundingSphere.radius+=.32
  const mat=new T.MeshPhongMaterial({map:textile,vertexColors:true,shininess:9,specular:0x111111,flatShading:true,side:T.DoubleSide})
  return {scale,geometry,mat,names,hip,shoulder}
}

const hipY=.943,kneeY=.52,footY=.118
const upper=hipY-kneeY,lower=kneeY-footY
const ease=(x,lo,hi)=>clamp((x-lo)/(hi-lo))

export function person(index=0,outfit=0){
  const id=index>0?1+((index-1)%8):0
  if(!Number.isInteger(outfit)||!costumes[outfit])outfit=0
  const key=outfit*9+id
  if(!models.has(key))models.set(key,makeModel(id,outfit))
  const {scale,geometry,mat,names,hip,shoulder}=models.get(key)
  const root=new T.Group()
  root.name=id?'Island guest '+id:'Traveler'
  const mesh=new T.SkinnedMesh(geometry,mat)
  mesh.name='Character'
  root.add(mesh)
  mesh.castShadow=true;mesh.receiveShadow=true
  const bones=names.map(n=>{const b=new T.Bone();b.name=n;return b})
  const pivot=(i,parent,x,y,z)=>{
    bones[i].position.set(x,y,z)
    parent.add(bones[i])
    return bones[i]
  }
  const hips=pivot(0,mesh,0,hipY,0)
  const chest=pivot(1,hips,0,.167,0)
  const head=pivot(2,chest,0,.451,.015)
  const limbs=[]
  for(let i=0;i<2;i++){
    const s=i?1:-1,n=i*5+3
    const thigh=pivot(n,hips,s*hip,0,0)
    const shin=pivot(n+1,thigh,0,-upper,0)
    const shoe=pivot(n+2,shin,0,-lower,0)
    const arm=pivot(n+3,chest,s*shoulder,.29,0)
    const fore=pivot(n+4,arm,.055*s,-.287,-.015)
    limbs.push({s,thigh,shin,shoe,arm,fore})
  }
  mesh.updateMatrixWorld(true)
  mesh.bind(new T.Skeleton(bones))
  mesh.scale.setScalar(scale)
  // Prevent the running pose from clipping at the edge of the camera.
  mesh.boundingSphere=geometry.boundingSphere.clone()

  let last=-1,phase=(index*.281)%1,velocity=0,flight=0,sitting=0
  function update(t,speed=0,air=false,seated=false){
    const dt=last<0?1/30:clamp(t-last,0,.1)
    const snap=last<0
    last=t
    velocity=mix(velocity,min(8,abs(speed)),snap?1:1-Math.exp(-14*dt))
    flight=mix(flight,air?1:0,snap?1:1-Math.exp(-17*dt))
    sitting=mix(sitting,seated?1:0,snap?1:1-Math.exp(-12*dt))
    const step=ease(velocity,0,1.14)
    const run=ease(velocity,1.6,5.4)
    const rhythm=mix(1.17,2.11,run)+.15*ease(velocity,5.4,8)
    const cadence=sqrt(step)*rhythm
    phase=(phase+dt*cadence*(1-.8*flight))%1
    const breathing=sin(t*2.58+index*1.123)
    // The supporting leg travels backwards at ground speed. Subtract the
    // distance covered by the rolling sole and the pelvis turning forward.
    const stride=mix(.315,.41,run)*sqrt(step)
    const support=clamp((2*stride-.075*step)*cadence/max(.001,velocity),.207,.605)
    const gait=cos(tau*(phase+(0.5-support)*.5))
    const bounce=-cos(2*tau*(phase-support*.5))
    const idle=1-step
    const y=mix(hipY-.002,hipY-.049-.036*run+(.018+.033*run)*bounce,step)
    hips.position.y=mix(y,hipY-.021,flight)
    // The stool has a fixed height even when the guest is shorter.
    hips.position.y=mix(hips.position.y,.914/scale,sitting)
    hips.position.x=sin(tau*phase)*.019*step
    hips.rotation.y=-.12*step*gait
    hips.rotation.z=sin(tau*phase)*.039*step
    const lean=.037*step+.16*run+.10*flight+.105*sitting
    chest.position.y=.167+idle*breathing*.003
    chest.rotation.set(lean,.013*idle*sin(t*.9+index)+.257*step*gait,-hips.rotation.z*1.32)
    head.rotation.set(-lean*.75-.025*step*bounce+.017*breathing*idle,-.131*step*gait+.095*idle*sin(t*.76+index),.023*idle*sin(t*1.4+index))
    for(const {s,thigh,shin,shoe,arm,fore} of limbs){
      // Heel strike -> stance -> toe push -> recovery. Solve the knee from
      // the ankle target, keeping the sole level through ground contact.
      const p=(phase+(s===1?.5:0))%1
      const striding=p>support
      const u=striding?(p-support)/(1-support):p/support
      const curve=striding?sin(PI*u):0
      const dz=stride*(striding?-cos(PI*u)-.22*sin(tau*u):1-2*u)
      const pitch=step*(striding?mix(.41,-.2,u)+(.21+.4*run)*sin(tau*u):mix(-.2,.41,u))
      const rise=step*curve*mix(.139,.38,run)*(1+.48*cos(PI*u)) + abs(pitch)*(pitch>0?.153:.087)
      const dy=hips.position.y-footY-rise
      const bend=Math.acos(clamp((dy*dy+dz*dz-upper*upper-lower*lower)/(2*upper*lower),-1,1))
      const rot=-Math.atan2(dz,dy)-Math.atan2(lower*sin(bend),upper+lower*cos(bend))
      thigh.rotation.x=mix(rot,s===1?-1.16:.05,flight)
      shin.rotation.x=mix(bend,s===1?1.07:1.31,flight)
      shoe.rotation.x=mix(pitch,.5,flight)-thigh.rotation.x-shin.rotation.x
      const swing=-s*step*gait
      arm.rotation.order='ZXY'
      arm.rotation.x=mix(.074+.24*run+swing*(.43+.54*run),s===1?1.12:-1.28,flight)+.021*idle*breathing
      arm.rotation.z=s*(.057+.063*run+.012*idle*breathing+.45*flight)
      fore.rotation.x=mix(-.15-.24*step-.85*run+.16*swing,-.72,flight)
      if(sitting>.001){
        thigh.rotation.x=mix(thigh.rotation.x,-1.43,sitting)
        shin.rotation.x=mix(shin.rotation.x,1.57,sitting)
        shoe.rotation.x=mix(shoe.rotation.x,.14,sitting)
        arm.rotation.x=mix(arm.rotation.x,-.24,sitting)
        fore.rotation.x=mix(fore.rotation.x,-1.18+.055*sin(t*1.2+s),sitting)
      }
    }
  }
  update(0,0,false)
  last=-1
  return {root,update}
}
