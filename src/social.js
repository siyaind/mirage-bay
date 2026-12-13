import * as T from 'three'
import {person} from './people.js'
import {spot} from './kit.js'
import {local, sites} from './plaza.js'

const tables = {
  blackjack:[-6.47,-7.27], roulette:[6.47,-7.27],
  poker:[-6.47,-15.71], baccarat:[6.47,-15.71]
}
const emotes = ['', '👋', '👏', '🔥', '💎']
const [cx,cz,angle] = sites.casino
const cs=Math.cos(angle), sn=Math.sin(angle)
const clamp=(x,lo,hi)=>Math.min(hi,Math.max(lo,x))

// A shared destination has multiple stools. Assign seats deterministically
// including the viewer, so different cameras show the same arrangement.
function placement(guest,occupied){
  const [x,y,z,heading]=guest.pos
  const table=tables[guest.game]
  if(Array.isArray(table)){
    const [u,w]=local(x,z,'casino')
    if(Math.hypot(u-table[0],w-table[1])<3.7){
      const i=occupied[guest.game]||0
      occupied[guest.game]=i+1
      if(i<4){
        const side=i%2?1:-1, end=i===1||i===2?-1:1
        const a=table[0]+side*.99,b=table[1]+end*1.61
        return [cx+cs*a+sn*b,0,cz+cs*b-sn*a,angle+Math.atan2(-side*.24,-end),true]
      }
    }
  }
  // Spawn and quick-entry destinations can be exactly coincident. Leave
  // sight of the local character clear while several arrivals are idle.
  if(!guest.game&&Math.hypot(x,z-21.5)<.04){
    const i=occupied.spawn||0
    occupied.spawn=i+1
    const offset=(i%2?1:-1)*(1+(i>>1)%4*.92)
    return [x+offset,y,z-.65-Math.floor(i/8)*.85,heading,false]
  }
  if(guest.game){
    const key='standing-'+guest.game+'-'+Math.round(x)+'-'+Math.round(z)
    const i=occupied[key]||0
    occupied[key]=i+1
    const slot=guest.game==='slots', race=guest.game==='derby'
    const columns=race?11:5
    const side=(i%columns<1?0:(i%columns%2?1:-1)*Math.ceil(i%columns/2))*(slot?1.18:.88)
    const depth=Math.floor(i/columns)*.89
    // Line up parallel to the machine bank or rail. Moving straight back
    // in world space could otherwise position a guest in the race lanes.
    const r=race?sites.derby[2]:angle
    const across=slot?-Math.sign(local(x,z,'casino')[0])*depth:side
    const along=slot?side:depth
    return [x+Math.cos(r)*across+Math.sin(r)*along,y,z+Math.cos(r)*along-Math.sin(r)*across,heading,false]
  }
  return [x,y,z,heading,false]
}

function nameplate(name,emote){
  const buffer=document.createElement('canvas')
  const ctx=buffer.getContext('2d')
  const icon=emotes[emote]||''
  const font='600 34px Outfit, sans-serif'
  ctx.font=font
  const width=Math.ceil(ctx.measureText(name).width)+72+(icon?53:0)
  buffer.width=width;buffer.height=64
  ctx.beginPath();ctx.roundRect(2,2,width-4,60,30)
  ctx.fillStyle='rgba(21,19,46,.91)';ctx.fill()
  ctx.strokeStyle='rgba(255,251,231,.52)';ctx.lineWidth=2.5;ctx.stroke()
  ctx.beginPath();ctx.arc(27,32,8,0,Math.PI*2)
  ctx.fillStyle='#6afad0';ctx.fill()
  ctx.fillStyle='#fffbe9';ctx.textBaseline='middle';ctx.font=font
  ctx.fillText(name,48,34)
  if(icon){
    ctx.font='38px sans-serif'
    ctx.fillText(icon,width-65,34)
  }
  const tex=new T.CanvasTexture(buffer)
  tex.colorSpace=T.SRGBColorSpace
  return tex
}

function release(model){
  model.root.getObjectByName('Character').skeleton.dispose()
  model.root.removeFromParent()
  // Outfit material and geometry belong to the shared model cache.
}

// Render actual character models, not a second avatar system. Isolated render
// targets preserve the visible framebuffer while the profile panel is open.
function portraitSheet(renderer){
  const n=176
  const canvas=document.createElement('canvas')
  canvas.width=canvas.height=n
  const c=canvas.getContext('2d')
  const pixels=new Uint8Array(n*n*4)
  const image=c.createImageData(n,n)
  const portraits=[]
  const stage=new T.Scene()
  const lens=new T.OrthographicCamera(-.375,.375,.375,-.375,.1,6)
  lens.position.set(0,1.58,3)
  const key=new T.DirectionalLight(0xffeadd,2.48)
  key.position.set(-2.5,4,5)
  const rim=new T.DirectionalLight(0xffc57d,3)
  rim.position.set(3,2,-3)
  stage.add(key,rim,new T.HemisphereLight(0xfff8ff,0xf2c7e9,1.88))
  const prev=renderer.getRenderTarget(),alpha=renderer.getClearAlpha()
  const face=renderer.getActiveCubeFace(),level=renderer.getActiveMipmapLevel()
  const target=new T.WebGLRenderTarget(n,n,{colorSpace:T.SRGBColorSpace,samples:0})
  try{
    renderer.setClearAlpha(0)
    renderer.setRenderTarget(target)
    for(let index=0;index<9;index++){
      const model=person(index)
      const scale=model.root.getObjectByName('Character').scale.x
      model.root.scale.setScalar(1/scale)
      model.root.rotation.y=index%2?-.245:.235
      stage.add(model.root)
      renderer.render(stage,lens)
      renderer.readRenderTargetPixels(target,0,0,n,n,pixels)
      for(let y=0;y<n;y++){
        image.data.set(pixels.subarray(y*n*4,(y+1)*n*4),(n-1-y)*n*4)
      }
      c.putImageData(image,0,0)
      portraits.push(canvas.toDataURL())
      release(model)
    }
  }finally{
    renderer.setRenderTarget(prev,face,level)
    renderer.setClearAlpha(alpha)
    target.dispose()
  }
  return portraits
}

export function social(game){
  const {scene,position,camera}=game
  const capacity=game.software?9:20
  const actors=new Map()
  const projected=new T.Vector3()
  let portraits
  function drop(actor){
    release(actor.model)
    actor.shadow.material.dispose()
    actor.shadow.removeFromParent()
    actor.label.material.map?.dispose()
    actor.label.material.dispose()
    actor.label.removeFromParent()
  }
  function update(people,ownId){
    const occupied=Object.create(null)
    const arrivals=[]
    for(const p of [...people].sort((a,b)=>a.id===b.id?0:a.id<b.id?-1:1)){
      if(!Array.isArray(p.pos)||p.pos.length!==4||!p.pos.every(Number.isFinite))continue
      const [x,y,z,h,seated]=placement(p,occupied)
      if(p.id===ownId)continue
      const distance=Math.hypot(x-position.x,z-position.z)
      if(distance<(game.software?34:55))arrivals.push({p,x,y,z,h,seated,distance})
    }
    const nearest=arrivals.sort((a,b)=>a.distance-b.distance).slice(0,capacity)
    const ids=new Set(nearest.map(a=>a.p.id))
    for(const [id,actor] of actors){
      if(!ids.has(id)){drop(actor);actors.delete(id)}
    }
    for(const {p,x,y,z,h,seated} of nearest){
      const skin=Number.isInteger(p.avatar)?clamp(p.avatar,0,8):0
      let a=actors.get(p.id)
      if(!a){
        const shadow=spot(x,.079,z,1.44,.98,'#311934',.56)
        const label=new T.Sprite(new T.SpriteMaterial({
          transparent:true,depthTest:true,depthWrite:false,toneMapped:false,fog:false
        }))
        scene.add(shadow,label)
        a={shadow,label,goal:new T.Vector3()}
        actors.set(p.id,a)
      }
      const changed=a.skin!==skin||a.outfit!==(p.outfit||0)
      if(changed){
        if(a.model)release(a.model)
        a.skin=skin;a.outfit=p.outfit||0;a.model=person(skin,a.outfit)
        scene.add(a.model.root)
      }
      if(a.name!==p.name||a.emote!==p.emote){
        a.name=p.name;a.emote=p.emote
        const material=a.label.material
        material.map?.dispose()
        material.map=nameplate(p.name,p.emote)
        material.needsUpdate=true
        a.aspect=material.map.image.width/material.map.image.height
      }
      a.goal.set(x,y+.055,z)
      a.heading=h
      const root=a.model.root
      if(changed||a.seated!==seated||root.position.distanceToSquared(a.goal)>20){
        root.position.copy(a.goal)
        root.rotation.y=h
      }
      a.seated=seated
    }
  }
  function tick(t,dt){
    if(!actors.size)return
    const blend=1-Math.exp(-13*dt)
    const fov=2*Math.tan(camera.fov*Math.PI/360)
    const unit=fov/Math.max(320,game.renderer.domElement.clientHeight||innerHeight)
    const occupied=[]
    for(const a of actors.values()){
      const {model,goal,shadow,label,seated}=a
      const root=model.root,p=root.position,oldX=p.x,oldZ=p.z
      p.lerp(goal,blend)
      const diff=a.heading-root.rotation.y
      root.rotation.y+=Math.atan2(Math.sin(diff),Math.cos(diff))*blend
      const distance=p.distanceTo(position)
      const depth=p.distanceTo(camera.position)
      const show=distance>.55&&depth>.88&&distance<(game.software?31:52)
      root.visible=shadow.visible=show
      label.visible=show&&depth<22
      if(!show)continue
      shadow.position.set(p.x,.079,p.z)
      shadow.material.opacity=clamp(.62-p.y*.35,.1,.62)
      const speed=Math.hypot(oldX-p.x,oldZ-p.z)/Math.max(dt,.002)
      model.update(t,speed,p.y>.15,seated)
      if(!label.visible)continue
      const height=clamp(depth*unit*24,.108,.49)
      label.position.set(p.x,p.y+model.root.children[0].scale.x*1.97+height*.6,p.z)
      label.scale.set(height*a.aspect,height,1)
      label.material.opacity=clamp((22-depth)*.22,0,1)
      // Stagger only the name badges that overlap in the current camera.
      projected.copy(label.position).project(camera)
      if(projected.z<0||projected.z>1)continue
      const h=height/(depth*fov),w=h*a.aspect/camera.aspect
      let stack=0
      const x=projected.x
      let y=projected.y
      while(occupied.some(b=>Math.abs(b.x-x)<w+b.w&&Math.abs(b.y-y)<h+b.h)){
        if(++stack>2){label.visible=false;break}
        y+=2.22*h
        label.position.y+=1.11*height
      }
      if(label.visible)occupied.push({x,y,h,w})
    }
  }
  return {update,tick,portraits:()=>portraits??=portraitSheet(game.renderer)}
}
