import * as T from 'three'
import {surface,rand,texture} from './kit.js'
export function atmosphere({scene,ticks,camera,renderer,software}) {
  // Equirectangular evening sky. Thin, layered banks of clouds with warm bases.
  const rng=rand(835)
  const dome=surface(4096,1024,(c,w,h)=>{
    const gradient=c.createLinearGradient(0,0,0,h)
    for (const [k,color] of [[0,'#222364'],[.27,'#4648a3'],[.48,'#8161c4'],[.615,'#d781c5'],[.731,'#ff9d98'],[.8,'#ffc48b'],[.86,'#ffd186'],[.96,'#e796ac'],[1,'#b385b3']])gradient.addColorStop(k,color)
    c.fillStyle=gradient;c.fillRect(0,0,w,h)
    for(let i=0;i<1000;i++){
      c.fillStyle='rgba(255,247,225,'+(.12+rng()*.65)+')'
      const r=rng()**4*1.3+.65
      c.fillRect(rng()*w,rng()*620,r,r)
    }
    // Broken cloud silhouettes drawn at several scales.
    for(let j=0;j<44;j++){
      const x=rng()*w,y=450+rng()*386,k=rng()*136+28
      if(Math.abs(x-w/2)<200 && y>610) continue
      c.save()
      const grad=c.createLinearGradient(0,y-k*.27,0,y+k*.05)
      grad.addColorStop(0,'#c58aca');grad.addColorStop(.64,'#ec91b0');grad.addColorStop(.93,'#ffbbb0');grad.addColorStop(1,'#ffddae')
      c.fillStyle=grad;c.globalAlpha=.25+rng()*.45
      c.beginPath()
      for(let i=0;i<18;i++){
        const u=rng()*2-1,t=.06+rng()*.18*(1-Math.abs(u))
        c.moveTo(x+u*k,y)
        c.ellipse(x+u*k,y-t*k*.22,t*k*2,t*k*.75,0,0,Math.PI*2)
      }
      c.fill()
      for(let i=0;i<5;i++)c.fillRect(x-k*(1+rng()),y+rng()*k*.18,k*(.8+rng()*2),rng()*3)
      c.restore()
    }
    const a=w/2+5,b=718
    c.save();c.globalCompositeOperation='lighter'
    let light=c.createRadialGradient(a,b,3,a,b,340)
    light.addColorStop(0,'#ffdd9bcf');light.addColorStop(.245,'#ffb9547c');light.addColorStop(.5,'#ff825034');light.addColorStop(1,'#ff664000')
    c.fillStyle=light;c.fillRect(a-350,b-350,700,700);c.restore()
    c.beginPath();c.arc(a,b,41,0,Math.PI*2);c.fillStyle='#fffbc9';c.fill()
    for(let j=0;j<4;j++){
      c.fillStyle='rgba(255,189,104,'+(.28+j*.16)+')'
      c.fillRect(a-70,b+10+j*10,140,1+j)
    }
  })
  const shell=new T.Mesh(new T.SphereGeometry(350,72,48),new T.ShaderMaterial({
    side:T.BackSide,depthWrite:false,uniforms:{tex:{value:texture(dome)}},
    vertexShader:'varying vec3 v; void main(){v=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
    fragmentShader:`uniform sampler2D tex;varying vec3 v;
     void main(){
       vec3 q=normalize(v);
       vec2 p=vec2(atan(q.x,-q.z)/6.2831853+.5,clamp(.2+asin(q.y)*.63662,0.,1.));
       gl_FragColor=texture2D(tex,p);
       #include <colorspace_fragment>
     }`
  }))
  shell.frustumCulled=false;shell.renderOrder=-5;scene.add(shell)
  scene.fog=new T.FogExp2('#e396b3',.0065)
  const sun=new T.DirectionalLight('#ffd3af',2.15)
  sun.position.set(-48,53,-31)
  if(!software) {
    renderer.shadowMap.enabled=true;renderer.shadowMap.type=T.PCFShadowMap
    sun.castShadow=true
    Object.assign(sun.shadow.camera,{near:.4,far:170,left:-63,right:63,top:58,bottom:-58})
    sun.shadow.mapSize.set(2048,2048);sun.shadow.bias=-.00035;sun.shadow.normalBias=.048
    sun.shadow.autoUpdate=false;sun.shadow.needsUpdate=true
  }
  const key=new T.DirectionalLight('#ffe4f5',1.14)
  key.position.set(19,22,39)
  scene.add(sun,key,new T.HemisphereLight('#fff1ff','#e3a6ef',1.85))
  const water=new T.Mesh(new T.PlaneGeometry(620,620),new T.ShaderMaterial({
    uniforms:{clock:{value:0}},
    vertexShader:'varying vec3 v;void main(){vec4 p=modelMatrix*vec4(position,1.);v=p.xyz;gl_Position=projectionMatrix*viewMatrix*p;}',
    fragmentShader:`varying vec3 v;uniform float clock;
      void main(){
        float a=clock*1.1;
        float d=length(v.xz-cameraPosition.xz);
        float wave=sin(v.z*3.9+sin(v.x*1.6-a*.47)+a)+.55*cos(v.x*.84+v.z*6.2+sin(v.x*1.2+v.z*2.0+a*.8))+.25*cos(v.z*14.-a*1.3);
        vec3 c=mix(vec3(.016,.31,.39),vec3(.126,.19,.425),smoothstep(5.,70.,d));
        c+=vec3(.195,.46,.49)*smoothstep(1.26,1.5,wave);
        c+=vec3(.034,.11,.102)*smoothstep(-.65,.65,wave);
        float glint=1.-smoothstep(.04,.24,abs(normalize(v.xz-cameraPosition.xz).x));
        c=mix(c,vec3(1.,.56,.37),glint*smoothstep(.3,1.4,wave)*.88);
        gl_FragColor=vec4(mix(c,vec3(.8,.329,.45),smoothstep(45.,240.,d)),1.);
        #include <colorspace_fragment>
      }`
  }))
  water.rotation.x=-Math.PI/2;water.position.y=-.9;scene.add(water)
  ticks.push(t=>{shell.position.copy(camera.position);water.material.uniforms.clock.value=t})
}

