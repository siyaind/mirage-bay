import * as T from 'three'
import {sites} from './plaza.js'
import {rand,softTex,surface,texture} from './kit.js'

// All replay-only geometry lives under one disposable track-local root.
// The model, physics and skinning still come from the resort itself.
export function raceLights(game,weather){
  const {scene,camera}=game
  const [ox,oz,a]=sites.derby
  const root=new T.Group()
  root.position.set(ox,0,oz);root.rotation.y=a;scene.add(root)
  const originalFog=scene.fog,lights=[]
  const dusk=weather===0, rain=weather===1,wind=weather===2,mist=weather===3
  const color=['#9b5a81','#425988','#624079','#927c9f'][weather]
  scene.fog=new T.FogExp2(color,dusk?.007:mist?.022:rain?.016:.0105)
  const density=scene.fog.density
  const sky=scene.children.find(o=>o.renderOrder===-5&&o.material?.uniforms?.tex)
  const originalSky=sky?.material
  if(sky&&!dusk){
    // Tint the existing cloud layers and place a waning moon over the water.
    const night=originalSky.clone()
    night.uniforms.tex.value=originalSky.uniforms.tex.value
    night.fragmentShader=night.fragmentShader.replace('gl_FragColor=texture2D(tex,p);',`
       vec3 clouds=texture2D(tex,p).rgb;
       vec3 base=mix(vec3(.10,.054,.218),vec3(.005,.006,.073),smoothstep(-.13,.55,q.y));
       vec2 st=vec2(p.x*550.,p.y*133.);
       vec2 tile=floor(st);
       float star=fract(sin(dot(tile,vec2(12.98,78.23)))*1345.654);
       float dots=step(.945,star)*(1.-smoothstep(.03,.18,length(fract(st)-.5)));
       float md=distance(q,normalize(vec3(.23,.306,-1.)));
       float glow=.33*exp(-13.*md)+.89*(1.-smoothstep(.051,.052,md));
       vec3 skyColor=base+clouds*vec3(.20,.125,.37)+vec3(.79,.91,1.)*(glow+dots*.64*smoothstep(.03,.33,q.y));
       gl_FragColor=vec4(skyColor,1.);
    `)
    sky.material=night
  }
  // Save the original light objects so replays never change the roaming world.
  scene.children.filter(o=>o.isLight).forEach((l,i)=>{
    lights.push([l,l.intensity,l.color.clone()])
    l.intensity*=dusk?.84:l.isHemisphereLight?.66:i===0?.92:.86
    l.color.set(dusk?(i===0?'#ffc387':'#ffe3f3'):l.isHemisphereLight?'#bdd4ff':i===0?'#ffd2aa':'#b1deff')
  })
  const rng=rand(391+weather)
  const transparent={transparent:true,depthWrite:false,blending:T.AdditiveBlending}
  const place=(o,x,y,z)=>{root.add(o);o.position.set(x,y,z);return o}
  const glow=softTex()
  const bloom=new T.SpriteMaterial({...transparent,map:glow,color:'#ffecae',opacity:.79})
  const luminary=new T.MeshBasicMaterial({color:'#fffddb'})
  const housing=new T.MeshBasicMaterial({color:'#202043'})
  const box=new T.BoxGeometry(1,1,1)
  const block=(x,y,z,w,h,d,m)=>place(new T.Mesh(box,m),x,y,z).scale.set(w,h,d)
  const halo=new T.MeshBasicMaterial({...transparent,map:glow,color:'#ffbb68',opacity:.33})
  const flat=new T.PlaneGeometry(1,1)
  // Floodlights, with soft pools on the sand and rim lights along both rails.
  for(const [x,z] of [[-21,-32],[0,-35],[21,-32],[24,-12],[-24,-12]]){
    const face=new T.Group()
    place(face,x,7.75,z)
    face.rotation.y=Math.atan2(-x,-21-z);face.rotation.x=.19
    block(x,3.9,z,.12,7.8,.12,housing)
    const base=new T.Mesh(box,housing);base.scale.set(3.1,1.15,.24);face.add(base)
    for(const i of [-1,0,1]){
      const lamp=new T.Mesh(box,luminary)
      lamp.position.set(.99*i,0,.14);lamp.scale.set(.8,.87,.12);face.add(lamp)
    }
    const haze=new T.Sprite(bloom)
    haze.position.z=.49;haze.scale.set(8,5,1);face.add(haze)
    const pool=place(new T.Mesh(flat,halo),x*.82,.077,(z+21)*.70-21)
    pool.scale.set(26,17,1);pool.rotation.x=-Math.PI/2
  }
  const rim=[],inks=[]
  for(const r of [6.38,11.59])for(let i=0;i<170;i++){
    const half=25.3+Math.PI*r
    const d=i/85*half%half,s=i<85?1:-1,k=(d-25.3)/r
    rim.push(s*(d<25.3?d-12.65:12.65+r*Math.sin(k)),1.012,-21+s*r*(d<25.3?1:Math.cos(k)))
    inks.push(...(r>10?[1,.73,.24]:[.27,1,.86]))
  }
  const rails=new T.BufferGeometry()
  rails.setAttribute('position',new T.Float32BufferAttribute(rim,3))
  rails.setAttribute('color',new T.Float32BufferAttribute(inks,3))
  root.add(new T.Points(rails,new T.PointsMaterial({...transparent,map:glow,vertexColors:true,size:.75})))
  const lawnArt=texture(surface(1024,172,(ctx,w,h)=>{
    ctx.fillStyle='#fbe0a1';ctx.font='bold 83px Georgia, serif';ctx.textAlign='center';ctx.textBaseline='middle'
    ctx.fillText('M I D N I G H T   D E R B Y',w/2,h/2,w*.9)
    ctx.fillRect(w*.10,9,w*.80,3);ctx.fillRect(w*.10,h-12,w*.80,3)
  }))
  const paint=place(new T.Mesh(flat,new T.MeshBasicMaterial({map:lawnArt,transparent:true,depthWrite:false,opacity:.81})),0,.073,-17.64)
  paint.rotation.x=-Math.PI/2;paint.scale.set(17.5,2.94,1)
  // Running weather is local to the track, so a camera cut doesn't reset it.
  const count=rain?1920:wind?236:108
  const centers=Array.from({length:count},()=>[rng()*54-27,rng()*11,rng()*34-38,rng()])
  const stream=new T.BufferGeometry()
  const arr=new T.BufferAttribute(new Float32Array(count*(rain?6:3)),3)
  stream.setAttribute('position',arr)
  const specks=rain?new T.LineSegments(stream,new T.LineBasicMaterial({...transparent,opacity:.33,color:'#b4deff'})):
    new T.Points(stream,new T.PointsMaterial({...transparent,map:glow,color:wind?'#ffbb6e':'#ffeeaf',size:wind?.21:.135,opacity:.83}))
  specks.frustumCulled=false;root.add(specks)
  const haze=[]
  if(mist){
    const vapor=new T.SpriteMaterial({map:glow,transparent:true,depthWrite:false,color:'#d5cafa',opacity:.26})
    for(let i=0;i<26;i++){
      const m=place(new T.Sprite(vapor),rng()*46-23,1,rng()*31-36)
      m.scale.set(12+14*rng(),3+rng()*5,1)
      haze.push(m)
    }
  }
  // Twin bursts of foil from the finish posts, with a ballistic launch and drag.
  const foil=new T.InstancedMesh(new T.PlaneGeometry(.056,.112),new T.MeshBasicMaterial({side:T.DoubleSide}),220)
  foil.frustumCulled=false;root.add(foil)
  const pose=new T.Object3D(), confetti=[]
  for(let i=0;i<foil.count;i++){
    foil.setColorAt(i,new T.Color(['#ffd37a','#fff3b1','#ff789b','#71eed1'][i%4]))
    confetti.push([rng()*.65,rng()*7-1,7+rng()*4,1.2+4*rng(),rng()*6])
  }
  // Cut to a three-quarter portrait once the field clears the striped post.
  // Keep the broadcast projection so the shot respects the two HUD panels.
  function portrait(runner,age,marker){
    const {x,z}=runner
    const push=1-Math.exp(-age*.83)
    const back=camera.aspect<.9?1.13:1
    const local=(x,y,z)=>root.localToWorld(new T.Vector3(x,y,z))
    // Stay on the course side of the grandstand poles, even off lane four.
    const depth=Math.min(-8.5-z,(4.6-.87*push)*back)
    const distance=(6.23-1.17*push)*back
    camera.position.copy(local(x+Math.sqrt(distance**2-depth**2),3.8-push*.62,z+depth))
    camera.lookAt(local(x-.14,1.24,z))
    camera.updateMatrixWorld()
    const proj=local(x,2.63,z).project(camera)
    const px=(proj.x+1)*innerWidth/2, py=(1-proj.y)*innerHeight/2
    marker.hidden=py<85
    if(!marker.hidden)marker.style.transform=`translate3d(${Math.round(px)}px,${Math.round(py)}px,0) translate(-50%,-100%)`
  }
  function frame(sec,elapsed){
    // Keep atmospheric assets centered after the broadcast camera cut.
    if(sky)sky.position.copy(camera.position)
    scene.fog.density=Math.min(density,.49/Math.max(1,camera.position.y))
    specks.visible=camera.position.y<23
    if(specks.visible){
      for(let i=0;i<count;i++){
        const [x,y,z,q]=centers[i]
        const speed=rain?2:wind?8.5:.5
        const xx=(x+27+elapsed*speed*(.72+q*.62))%54-27
        const yy=(y+11-(rain?elapsed*(7+q*4):elapsed*.29)%11)%11
        if(rain){
          arr.setXYZ(i*2,xx,yy,z);arr.setXYZ(i*2+1,xx-.06,yy+.26+q*.16,z)
        }else arr.setXYZ(i,xx,yy*.68+.3*Math.sin(elapsed*3+q*9),z+.39*Math.cos(q*8+elapsed))
      }
      arr.needsUpdate=true
    }
    haze.forEach((m,i)=>{m.position.x=27-((i*37+elapsed*.77)%54)})
    foil.visible=sec>=21.3&&sec<24.4
    if(foil.visible){
      for(let i=0;i<foil.count;i++){
        const [start,vx,vy,vz,spin]=confetti[i]
        const t=sec-21.3-start, d=Math.max(t,0)
        const dist=1-Math.exp(-d*1.2)
        const h=.96+d*vy-5*d*d
        pose.position.set(5.87+dist*vx,h,-12+(i%2?1:-1)*(2.58-dist*vz))
        pose.rotation.set(d*spin*2,spin+d*7,d*12)
        pose.scale.setScalar(t>0&&h>=0?1:0)
        pose.updateMatrix();foil.setMatrixAt(i,pose.matrix)
      }
      foil.instanceMatrix.needsUpdate=true
    }
  }
  function destroy(){
    root.removeFromParent()
    const resources=new Set()
    root.traverse(o=>{
      if(o.geometry&&!o.isSprite)resources.add(o.geometry)
      if(o.material)resources.add(o.material)
    })
    foil.dispose()
    resources.forEach(r=>r.dispose());lawnArt.dispose()
    scene.fog=originalFog
    if(sky&&sky.material!==originalSky){sky.material.dispose();sky.material=originalSky}
    lights.forEach(([o,f,c])=>{o.intensity=f;o.color.copy(c)})
  }
  return {frame,portrait,destroy}
}
