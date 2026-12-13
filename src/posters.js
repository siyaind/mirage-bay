// Tiny, self-contained illustrations for the Mirage Bay venue selector.
let serial = 0
export function poster(id) {
  const prefix = 'mbPoster' + ++serial + '-'
  let defs = ''
  function paint(name, colors, angle=0) {
    const tag = angle===-1 ? 'radialGradient' : 'linearGradient'
    defs += `<${tag} id="${prefix+name}" ${angle===-1?'':`gradientTransform="rotate(${angle} .5 .5)"`}>${colors.map((s,i)=>`<stop offset="${i/(colors.length-1)}" stop-color="${s}"/>`).join('')}</${tag}>`
    return 'url(#' + prefix+name + ')'
  }
  const each=(n,f)=>Array.from({length:n},(_,i)=>f(i)).join('')
  const g=(x,y,t,children,attrs='')=>`<g transform="translate(${x} ${y}) ${t}" ${attrs}>${children}</g>`
  const attr=(fill,stroke,w)=>`fill="${fill}"`+(stroke?` stroke="${stroke}" stroke-width="${w}"`:'')
  const p=(d,fill,line,w=1)=>`<path d="${d}" ${attr(fill,line,w)}/>`
  const c=(x,y,r,f,l,w=1)=>`<circle cx="${x}" cy="${y}" r="${r}" ${attr(f,l,w)}/>`
  const rect=(x,y,width,height,rx,f,l,w=1)=>`<rect x="${x}" y="${y}" width="${width}" height="${height}" rx="${rx}" ${attr(f,l,w)}/>`
  const star=(x,y,r=1,col='#fff6c7')=>g(x,y,'scale('+r+')',p('M0 -7 Q.6 -.7 5 0 Q.6 .6 0 7 Q-.7 .6 -5 0 Q-.7 -.7 0 -7',col))
  const stripe=(h,y,a,col)=>g(100,y,'rotate('+a+')',rect(-150,0,300,h,0,col))
  const [dark,light,glint]=({
    blackjack:['#062538','#14897f','#5dfed9'],
    poker:['#261043','#964282','#ff8bba'],
    slots:['#441546','#de4165','#ffaf50'],
    roulette:['#0f133e','#3f5fb6','#71d7ff'],
    baccarat:['#340f35','#be3460','#ff9265'],
    craps:['#042b44','#157f98','#8af2dc'],
    derby:['#2e1551','#eb6664','#ffdc6a'],
    cup:['#0b0d18','#654112','#ffea61']
  })[id] || ['#27132b','#cb4061','#efcf66']
  const sky=paint('sky',[light,dark],90),halo=paint('halo',[light,light,dark],-1)
  const gold=paint('g',['#c27827','#fff0a4','#fbb950','#fff1bd','#c47620'],28)
  const side=paint('s',['#703132','#ca6c2c','#8d3c1d','#c47324','#632932'])
  const ivory=paint('i',['#fff','#fffae4','#e7ba91'],66)
  const ruby=paint('r',['#ff926b','#ff2d56','#b40849'],68)
  const mint=paint('m',['#a5ffdb','#24dcc9','#16769a'],65)
  const blue=paint('b',['#575aa5','#252342','#13132a'],78)
  const ink='#19142f',white='#fff8e4',rose='#dd214b'
  let bg=rect(0,0,200,100,0,sky)+rect(-14,-16,228,143,0,halo)
  const rays=each(18,i=>g(0,0,'rotate('+i*20+')',p('M0 0L-10 -146H10Z',glint)))
  bg+=g(98,61,'',rays,'opacity=".17"')
  if(id!=='cup'){
    bg+=g(0,0,'',stripe(2,32,-24,glint)+stripe(1,38,-24,glint)+stripe(5,88,-24,glint)+stripe(1,97,-24,glint),'opacity=".27"')
    bg+=p('M0 79L103 83L200 73V100H0Z','#090f29a8')
  }
  const sparkle=star(21,52,.73)+star(38,20,1)+star(170,39)+star(160,78,.6)+star(182,25,.42)+c(25,69,1.5,glint)+c(156,14,1.25,white)+c(47,78,1.5,glint)
  const spade='M0 -15C-2 -10 -16 -5 -14 4Q-12 13 -2 7L-6 15H6L2 7Q12 13 14 4C16 -5 2 -10 0 -15'
  const heart='M0 -8 C-4 -19 -22 -12 -12 1L0 14L12 1C22 -12 4 -19 0 -8'
  const diamond='M0 -15L12 0L0 15L-12 0Z'
  function card(x,y,a,suit,value,color,scale=1) {
    const label=g(-17,-23,'',`<text fill="${color}" text-anchor="middle" font-family="Georgia,serif" font-weight="900" font-size="14">${value}</text>` +g(0,6,'scale(.28)',p(suit,color)))
    return g(x,y,'rotate('+a+')scale('+scale+')',
      rect(-25,-34,50,73,5,'#1a0f28a8')+rect(-25,-36,50,72,5,'#ba7b78')+
      rect(-25,-38,50,72,5,ivory,white,.9)+g(0,-2,'',label+g(0,0,'rotate(180)',label)+p(suit,color)))
  }
  function chip(x,y,col,r=1,tilt=.6){
    const edge=col===ruby?'#870a3b':col===mint?'#075875':col===gold?'#a05529':ink
    return g(x,y,'scale('+r+')',
      g(0,4,'scale(1 '+tilt+')',c(0,0,23,edge,ink,1.4)+c(0,0,19,'none','#d9a57f',7).replace('/>',' stroke-dasharray="7 7.93"/>'))+
      g(0,0,'scale(1 '+tilt+')',c(0,0,23,col,ink,1)+c(0,0,19,'none',white,7).replace('/>',' stroke-dasharray="7 7.93"/>')+
      c(0,0,14,col===gold?ink:'none',white)+c(0,0,11,'none',col===gold?'#ffc76a':white,.7)+g(0,-.5,'scale(.53)',p(spade,col===gold?gold:white))))
  }
  const stack=(x,y,col,n)=>{
    const tone=col===ruby?'#bd1140':col===mint?'#148690':'#333055'
    const band=p('M-23 -3V2C-23 14 23 14 23 2V-3Z',tone,ink,.85)+
      p('M-17 1V8M-6 3V11M6 3V11M17 1V8','none','#ebc998',3.65)+p('M-23 2C-23 14 23 14 23 2','none',ink,.72)
    return g(x,y,'',each(n-1,i=>g(0,-5.1*i,'',band))+chip(0,-5.1*(n-1),col,1,.46))
  }
  let art=''
  if(id==='blackjack'){
    art=card(79,51,-18,spade,'A',ink)+card(115,47,12,heart,'K',rose)+stack(143,84,ruby,3)+star(89,21,.74)
  } else if(id==='poker'){
    art=card(83,44,-20,diamond,'A',rose,.88)+card(109,44,8,spade,'A',ink,.88)+
      stack(55,77,blue,4)+stack(141,78,mint,6)+stack(96,85,ruby,5)+g(121,70,'rotate(-35)',chip(0,0,gold,.89,.93))+star(152,41,.92)
  } else if(id==='baccarat'){
    const crown=p('M-24 -10 L-10 0 L0 -16 L10 0 L24 -10 L18 11 H-18Z',gold,'#fff098',1.4)+
      rect(-19,12,38,4,2,gold)+p('M0 -5L4 2L0 8L-4 2Z',ruby)+c(-24,-10,2.5,white)+c(0,-16,2.5,white)+c(24,-10,2.5,white)
    art=card(75,53,-20,heart,'9',rose)+card(126,53,20,spade,'9',ink)+
      g(100,59,'scale(2.12)',p(heart,'#751337',gold,2))+
      g(100,55,'scale(2.04)',p(heart,ruby,gold,1.6)+p('M-11 -4Q-10 -10 -5 -9','none','#ffb69e',2))+
      g(100,26,'',crown)+star(80,17,.78)
  } else if(id==='roulette'){
    const disc=(y,content)=>g(100,y,'rotate(-12) scale(1 .58)',content)
    const wheel=c(0,0,71,gold,white,1.4)+c(0,0,65,'#8d3d26')+c(0,0,60,ink,gold,2.3)+
      each(37,i=>g(0,0,'rotate('+(360/37*i)+')',p('M-5 -58H5L3.6 -40H-3.6Z',i===0?'#2cde94':i%2?'#ed2449':ink,'#ffc570',.65)+
        rect(-.9,-54,1.8,6,1,white)))+
      c(0,0,41,side,gold,2)+c(0,0,35,ink,gold,1.2)+
      each(14,i=>g(0,0,'rotate('+360/14*i+')',p('M-1 -31L0 -17L1 -31Z','#fff090')))+
      c(0,0,22,gold)+c(0,0,17,side)+c(0,0,11,gold)
    art=disc(61,c(0,0,71,side,ink,2))+disc(56,c(0,0,71,side,gold,2))+disc(49,wheel)+
      g(100,46,'',p('M-12 3Q-3 -8 -4 -22H4Q3 -8 12 3Q0 11 -12 3',gold)+
      g(0,-19,'rotate(-5)',p('M-25 8L25 -8M-15 -13L15 13','none',gold,4)+
        [[-25,8],[25,-8],[-15,-13],[15,13]].map(([x,y])=>c(x,y,4,gold)).join(''))+
      c(0,-25,7,gold)+c(-2,-27,2,white))+p('M43 61Q43 45 65 34','none','#ffffff90',2)+
      c(50,71,6,ivory,ink,.8)+c(48,69,2,'white')+star(129,7)
    art=g(100,50,'scale(.935) translate(-100 -50)',art)
  } else if(id==='slots'){
    const cherry=p('M-11 9Q-1 0 3 -12Q8 -4 9 9','none','#3d6850',2.4)+
      p('M3 -12Q-7 -18 -14 -10Q-6 -4 3 -12',mint)+
      c(-8,8,8,ruby)+c(8,9,8,ruby)+c(-10,5,2,white)+c(6,6,2,white)
    const seven=p('M-14 -15H14V-8Q3 0 3 15H-8Q-7 2 6 -7H-7V-3H-14Z',ruby,'#a50b34',1)
    art=rect(158,34,12,34,5,side)+rect(166,24,4,25,1,gold)+c(168,21,8,ruby,gold,1.3)+c(166,19,2,white)+
      rect(37,18,126,72,12,side)+rect(37,13,126,72,12,gold,white)+rect(40,16,120,66,9,'#871b46')+
      each(12,i=>c(48+i*9.5,21,2.1,white)+c(48+i*9.5,77,2.1,white))+
      rect(42,26,116,46,4,ink)+[cherry,seven,seven].map((s,i)=>g(63+i*37,49,'',rect(-17,-20,34,40,1.5,paint('reel'+i,['#ba7564','#fff1c5','#fff','#fff1c5','#ba7564'],90))+s)).join('')+
      star(47,17)+star(143,78,1.1)
  } else if(id==='craps'){
    const dots=[[],[[0,0]],[[-10,-10],[10,10]], [[-10,-10],[0,0],[10,10]],[[-10,-10],[10,10],[-10,10],[10,-10]]]
    dots.push([...dots[4],[0,0]],[...dots[4],[10,0],[-10,0]])
    function die(x,y,a,f,values){
      const face=(t,col,v)=>g(0,0,t,rect(-20,-20,40,40,3,col,'#fff9d1',.75)+dots[v].map(([u,b])=>c(u,b+1,3.85,ink)+c(u,b,3.4,white)).join(''))
      return g(x,y,'rotate('+a+')',
        face('matrix(.84 .42 -.84 .42 0 -17)',f,values[0])+
        face('matrix(.84 .42 0 1 -16.8 11.4)',f,values[1])+
        face('matrix(.84 -.42 0 1 16.8 11.4)',f,values[2])+
        p('M0 0L33.6 -17V23L0 40Z','#360b4259')+star(0,0,.6))
    }
    art=die(70,43,-17,ruby,[5,3,1])+die(129,49,15,mint,[2,6,4])+star(104,28,1.1)
  } else if(id==='derby'){
    const sun=paint('sun',['#fff4a8','#ff895b'],90)
    art=c(129,54,45,sun)+each(4,i=>rect(81,53+i*8,96,1.3+i,0,light))+
      g(4,0,'',p('M18 89Q32 71 65 65L39 62Q69 59 86 39L53 42Q82 29 97 24L85 20Q108 14 121 21L132 9L132 28L144 37L146 46L165 63L160 75L146 76L132 63L113 57L103 83L119 103H32L59 84Z','#231835',gold,1.4)+
      p('M44 94Q75 75 85 54Q103 21 124 27L129 17L130 29L116 39Q87 47 44 94Z','#ad3d55')+
      p('M52 101Q76 88 102 60L115 42L110 55L100 82L109 98L83 90L68 100Z','#663660')+
      p('M133 31L144 40L144 48L162 64L158 70L152 61L142 52Z',gold)+p('M133 40L141 44L134 45Z',white)+
      p('M118 32L138 65M156 57L145 75M153 64Q134 82 108 76','none',mint,2.8)+
      c(136,62,4,gold)+c(157,66,1.6,ink)+star(132,13,.7))
  } else {
    bg=rect(0,0,200,100,0,halo)+g(100,53,'',rays,'opacity=".075"')
    art=c(100,51,43,'none','#f3bf6c66')+c(100,51,39,'none','#ffdb6680')+
      [1,-1].map(s=>g(100,50,'scale('+s+' 1)',p('M42 0H76M36 -24H53L63 -14H88M36 24H53L63 14H88','none','#eabc4a89',1.3)+c(76,0,2,gold)+c(63,-14,2,gold)+c(63,14,2,gold))).join('')+
      g(100,52,'',p('M-26 -27L26 -27L42 -6L0 35L-42 -6Z',gold,white)+
      p('M-42 -6L-26 -27L-17 -7L0 -27L17 -7L26 -27L42 -6Z','#fff6bd')+
      p('M-42 -6H-17L0 35L-42 -6M17 -6L0 35L42 -6Z','#b65b15')+
      p('M-17 -6H17L0 35Z','#ffbd26')+
      p('M-42 -6H42M-26 -27L0 35L26 -27','none',white,1.2)+
      p('M-9 -8V-13A9 9 0 0 1 9 -13V-8','none',ink,4.5)+
      rect(-15,-9,30,23,4,ink,gold,1.2)+c(0,-.5,4,gold)+p('M0 1L-3 8H3Z',gold)+star(-26,-27,1.3)+star(42,-6))
  }
  return `<svg xmlns="http://www.w3.org/2000/svg" aria-hidden="true" width="100%" height="100%" style="display:block;width:100%;height:100%;stroke-width:1" viewBox="0 0 200 100" preserveAspectRatio="xMidYMid slice" stroke-linejoin="round" stroke-linecap="round"><defs>${defs}</defs>${bg}${sparkle}${art}</svg>`
}
