import * as T from 'three'

export function marina(v) {
  const {g,box,cyl,ball,beam,mat,glow,animate}=v
  const porcelain='#fcf8ed', pearl='#d9e6ec', glass='#153148', ink='#102538'
  const chrome='#b0c9d4', gold='#dba355', teak='#b97446', coffee='#633f35'
  const warm='!#ffd579', lamp='!#fff2bc', water=-.9
  const up = new T.Vector3(0,1,0)

  // Sections run from transom to bow. Each level is a polyline of [x,y,half-beam].
  // Hard chines catch the light independently from the continuous side glazing.
  function skin(rows, paint, top=false) {
    const vertices=[]
    const point=([x,y,z],sign=1)=>[x,y,sign*z]
    const quad=(a,b,c,d)=>vertices.push(...a,...b,...c,...a,...c,...d)
    const n=rows[0].length
    for (let h=1; h<rows.length; h++) {
      const a=rows[h-1], b=rows[h]
      for(let i=0;i<n-1;i++){
        quad(point(a[i]),point(a[i+1]),point(b[i+1]),point(b[i]))
        quad(point(a[i+1],-1),point(a[i],-1),point(b[i],-1),point(b[i+1],-1))
      }
      quad(point(a[0],-1),point(a[0]),point(b[0]),point(b[0],-1))
      quad(point(a[n-1]),point(a[n-1],-1),point(b[n-1],-1),point(b[n-1]))
    }
    if(top){
      const a=rows.at(-1)
      for(let i=0;i<n-1;i++) quad(point(a[i]),point(a[i+1]),point(a[i+1],-1),point(a[i],-1))
    }
    const geo=new T.BufferGeometry()
    geo.setAttribute('position',new T.Float32BufferAttribute(vertices,3))
    geo.setAttribute('uv',new T.Float32BufferAttribute(new Float32Array(vertices.length/3*2),2))
    geo.computeVertexNormals()
    const mesh=new T.Mesh(geo,mat(paint))
    g.add(mesh)
    return mesh
  }
  const rise=(row,y,w=0)=>row.map(([x,h,z])=>[x,h+y,z+w])
  const edge=(a,b,r,c)=>beam(a,b,r,c,5)
  function rope(a,b,r,color) {
    const m=[(a[0]+b[0])/2,(a[1]+b[1])/2-.13,(a[2]+b[2])/2]
    edge(a,m,r,color);edge(m,b,r,color)
  }
  function yacht(x,z,yaw,s,accent,fly) {
    const first=g.children.length
    const deck=[[-8,1.12,1.47],[-7.74,1.12,1.87],[-5.8,1.12,2.06],[-2,1.2,2.19],
      [1.6,1.33,2.18],[3.9,1.45,1.99],[5.7,1.56,1.58],[7,1.68,.99],[8.1,1.84,.29],[8.46,1.92,.025]]
    const line=deck.map(([x,y,w])=>[x*.95,.13,w*.89])
    const chine=deck.map(([x,y,w])=>[x*.977,y*.48,w*.976])
    const trim=rise(line,.115,.055)
    skin([line.map(([x,y,w])=>[x*.92,-.64,w*.73]),line],ink)
    skin([line,trim],accent)
    skin([trim,chine,deck],pearl)
    skin([deck,rise(deck,.09)],porcelain,true)
    skin([rise(deck,.1,.006),rise(deck,.146,.006)],accent)
    // Two inset runs of portlights separated by a wide white pillar.
    for (const part of [[1,3],[4,7]]) {
      const windows=deck.slice(part[0],part[1]+1).map(([x,y,w])=>[x,y*.7,w])
      skin([windows,rise(windows,.215,.004)],glass)
    }
    const base=[[-5.43,1.34,1.42],[-4.85,1.34,1.81],[-1.25,1.48,1.88],[2.32,1.58,1.67],[3.66,1.65,1.16],[4.1,1.68,.38]]
    const sill=rise(base,.26)
    const roof=[[-5.03,2.81,1.38],[-4.67,2.88,1.59],[-1.25,3,1.62],[.88,2.97,1.47],[1.67,2.94,.94],[1.85,2.9,.35]]
    skin([rise(base,-.22),sill],porcelain)
    skin([sill,roof],glass)
    const brim=roof.map(([x,y,w])=>[x< -4?x-.68:x+.22,y,w+.16])
    skin([rise(brim,-.06),rise(brim,.095)],porcelain,true)
    skin([rise(brim,-.078,.002),rise(brim,-.038,.002)],warm)
    for(const side of [-1,1]){
      for(const i of [1,2,3]){
        const a=sill[i], b=roof[i]
        edge([a[0],a[1],side*a[2]],[b[0],b[1],side*b[2]],i===2?.048:.077,chrome)
      }
      // Raised bow rail and polished deck stanchions.
      for(let i=2;i<deck.length;i++){
        const [x,y,w]=deck[i], [u,h,d]=deck[i-1]
        edge([x,y+.12,w*side],[x,y+.6,w*side],.023,chrome)
        edge([u,h+.6,d*side],[x,y+.6,w*side],.03,chrome)
      }
      box(-6.54,1.53,side*1.51,1.7,.49,.37,porcelain)
      box(-6.54,1.8,side*1.51,1.7,.09,.38,accent)
      for(const [a,d,h] of [[-4.6,2.15,1.28],[.15,2.26,1.36],[4,2.04,1.57]]){
        edge([a,h+.12,side*(d-.13)],[a,h-.27,d*side],.029,coffee)
        cyl(a,h-.59,d*side,.13,.13,.68,porcelain,7)
        cyl(a,h-.32,d*side,.137,.137,.12,ink,7)
      }
      box(.86,3.11,side*1.53,.37,.12,.14,side<0?'!#ff6545':'!#42f2bd')
    }

    // Slatted bathing platform, aft seating and a pair of bow loungers.
    box(-8.39,.44,0,1.23,.22,3.1,porcelain)
    for(let i=0;i<6;i++)box(-8.88+i*.195,.57,0,.176,.04,2.98,teak)
    for(let i=0;i<3;i++){
      box(-8.02+i*.15,.66+i*.2,0,.52,.19,1.7,porcelain)
      box(-8.02+i*.15,.768+i*.2,0,.53,.04,1.72,teak)
    }
    box(-6.56,1.26,0,2.8,.09,3.02,teak)
    box(-7.37,1.53,0,.59,.45,2.75,porcelain)
    box(-7.48,1.81,0,.36,.13,2.74,accent)
    cyl(-6.26,1.56,0,.06,.07,.58,chrome,6)
    box(-6.26,1.85,0,.84,.09,1.1,teak)
    for(const side of [-1,1]){
      box(5.12,1.75,side*.61,2.06,.16,1.13,porcelain).rotation.z=.065
      box(4.46,1.92,side*.61,.53,.16,1.09,accent).rotation.z=-.19
      box(5.85,1.89,side*.61,.16,.046,1.12,teak).rotation.z=.065
    }
    const flyBase=[[-4.23,3.13,1.14],[-3.75,3.13,1.36],[-.42,3.13,1.27],[.73,3.13,.93],[1.08,3.13,.38]]
    const flyTop=flyBase.map(([x,h,w])=>[x>0?x-.55:x,h+(fly?.64:.31),w*.93])
    skin([flyBase,flyTop],glass,true)
    const flyDeck=rise(flyTop,.075,.05)
    skin([flyTop,flyDeck],porcelain,true)
    const y=flyDeck[0][1]
    box(-2.43,y+.045,0,2.09,.095,1.48,teak)
    for(const side of [-1,1]){
      box(-3.14,y+.16,side*.41,.47,.22,.75,porcelain)
      edge([-2.34,y,side*.98],[-3.34,y+1.04,side*.73],.092,porcelain)
      if(fly) edge([-.48,y,side*.98],[-.8,y+1.04,side*.8],.044,chrome)
    }
    if(fly) {
      const hood=[[-3.95,y+1.02,.88],[-3.67,y+1.02,1.19],[-.6,y+1.02,1.16],[-.22,y+1.02,.64]]
      skin([hood,rise(hood,.13)],porcelain,true)
      box(-2.08,y+1.16,0,2.4,.04,1.34,ink)
    }
    box(-3.33,y+1.05,0,.29,.14,1.68,porcelain)
    edge([-3.32,y+1.07,0],[-3.69,y+2.16,0],.069,chrome)
    ball(-3.69,y+2.16,0,.098,.098,.098,lamp,6)
    cyl(-3.52,y+1.63,0,.13,.13,.22,chrome,8)
    box(-3.5,y+1.78,0,1.2,.1,.21,porcelain)
    ball(-3.31,y+1.32,.5,.23,.27,.23,porcelain,8)
    edge([-3.37,y+1.12,-.55],[-3.83,y+2.36,-.55],.022,chrome)
    for(const obj of g.children.slice(first)){
      obj.position.multiplyScalar(s).applyAxisAngle(up,yaw).add(new T.Vector3(x,water,z))
      obj.rotateOnWorldAxis(up,yaw)
      obj.scale.multiplyScalar(s)
    }
    for(const a of [-7,5]){
      const p=new T.Vector3(a,1.37,Math.cos(yaw)>0?-1.73:1.73).multiplyScalar(s).applyAxisAngle(up,yaw)
      rope([x+p.x,water+p.y,z+p.z],[x+(a<0?-7:7)*Math.sign(Math.cos(yaw)),.03,44.71],.045,'#f5d9a3')
    }
  }

  function dock(x) {
    box(x,-.62,43.57,18.55,.37,2.34,coffee)
    for(let i=0;i<37;i++)box(x-9+i*.5,-.38,43.57,.465,.12,2.31,i%3===0?'#a9633a':teak)
    box(x,-.45,44.77,18.53,.18,.14,coffee)
    box(x,-.398,44.86,18.46,.045,.045,warm)
    const ramp=x+Math.sign(x)*2
    box(ramp,-.25,41.46,2.32,.19,2.48,coffee).rotation.x=.137
    for(let i=0;i<7;i++)box(ramp,-.03-i*.05,40.39+i*.335,2.27,.12,.31,teak).rotation.x=.137
    for(const a of [-9,-7,-3,3,7,9]) {
      cyl(x+a,-.39,44.71,.127,.145,1.2,coffee,8)
      cyl(x+a,.14,44.71,.15,.15,.12,gold,8)
      if(Math.abs(a)!==7){
        cyl(x+a,.36,44.71,.109,.109,.32,lamp,8)
        cyl(x+a,.56,44.71,.04,.185,.14,ink,8)
        glow(x+a,.36,44.71,1.32,'#ffbf62',.43)
      }
    }
    for(const a of [-8,-4,0,4,8]) {
      cyl(x+a,-.38,42.47,.136,.145,1.38,coffee,8)
      cyl(x+a,.28,42.47,.165,.165,.18,chrome,8)
    }
  }
  dock(-17.5)
  dock(16)
  yacht(-17.5,47.95,.086,1.04,'#447f91',true)
  yacht(16,47.77,Math.PI-.108,.91,'#c18145',false)

  for(const [x,z] of [[-30,48],[-8,53],[6,52],[29,47],[-36,58],[35,59]]){
    cyl(x,-.6,z,.24,.4,.84,'#f05b37',9)
    cyl(x,-.44,z,.28,.316,.18,porcelain,9)
    cyl(x,.035,z,.059,.06,.46,chrome,6)
    ball(x,.28,z,.085,.085,.085,warm,6)
  }

  // A distant sloop passes the east coast, clear of the playable shoreline.
  const first=g.children.length
  const sloop=new T.Group()
  const hull=[[-4.3,.62,.72],[-3.8,.62,1.03],[0,.66,1.28],[2.4,.72,.95],[4.4,.98,.02]]
  skin([hull.map(([x,y,w])=>[x*.84,-.52,w*.58]),hull],'#27647a')
  skin([hull,rise(hull,.17)],porcelain,true)
  edge([-.3,.72,0],[-.3,9.24,0],.083,chrome)
  edge([-.3,1.53,0],[-4.05,1.35,0],.062,chrome)
  edge([-.3,9.24,0],[4.35,.95,0],.025,chrome)
  const sail=(a,b,c,color)=>{
    const geo=new T.BufferGeometry()
    geo.setAttribute('position',new T.Float32BufferAttribute([...a,...b,...c,...a,...c,...b],3))
    geo.computeVertexNormals()
    g.add(new T.Mesh(geo,mat(color)))
  }
  sail([-.45,1.66,0],[-.45,9,0],[-4.04,1.49,0],porcelain)
  sail([-.13,1.66,0],[-.13,8.76,0],[4,1.27,0],'#f1c887')
  sail([-.3,9.18,0],[-.3,8.55,0],[-1.82,8.94,0],'#e55b44')
  sloop.add(...g.children.slice(first))
  g.add(sloop)
  sloop.position.set(76,water,11)
  sloop.rotation.y=-Math.PI/2
  animate(sloop,t=>{
    const a=t*.026, heading=Math.atan2(-18*Math.cos(a),-4*Math.sin(a))
    sloop.position.set(72+4*Math.cos(a),water+.09*Math.sin(t*1.42),11+18*Math.sin(a))
    sloop.rotation.set(.045*Math.sin(t*1.26),heading,.012*Math.sin(t*1.63),'YXZ')
  })
}
