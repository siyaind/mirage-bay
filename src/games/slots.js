const names=['Cherries','Clover','Star','Bell','Diamond','Seven']
const triples=[5,8,10,12,20,60]
const stakes=[10,25,50,100,250,500]
const art=[
  '<path fill="none" d="M29 66Q34 32 60 15Q79 32 74 66" stroke="#9ee553" stroke-width="6"/><path fill="#3ae5b1" stroke="#cdffc1" stroke-width="3" d="M58 17Q28 4 17 33Q45 34 58 17"/>'+[29,71].map((x,i)=>'<g transform="translate('+x+' '+(65+i*6)+')"><circle fill="#f72465" stroke="#ffb8a6" stroke-width="4" r="21"/><path fill="#bc1261" d="M-18 2Q-2 23 17 -8C24 18 -12 29 -18 2Z"/><path d="M-12 -3Q-9 -11 -3 -11" stroke="#fff8ca" fill="none" stroke-width="5"/></g>').join(''),
  '<path d="M44 50L30 89L54 89L54 50Z" fill="#31c880" stroke="#b4ffac" stroke-width="3"/><path fill="#1db686" stroke="#adffaf" stroke-width="4" d="M30 34C17 2 75 -3 70 34C107 25 95 87 58 66L50 56L42 66C2 85 -8 27 30 34Z"/><path fill="#73ec8a" d="M50 52L37 22L50 31L63 22ZM47 53L19 37L25 48L17 58ZM53 53L82 37L76 48L84 58Z"/>',
  '<path fill="#ffb527" stroke="#fff2aa" stroke-width="4" d="M50 5L64 34L95 39L72 61L78 92L50 77L22 92L28 61L5 39L36 34Z"/><path fill="#fff4a3" d="M50 11L50 51L13 41L37 37ZM50 51L25 86L31 62ZM50 51L69 61L87 41Z"/><path fill="#ed7729" d="M50 51L50 73L74 87Z"/>',
  '<circle cx="50" cy="78" r="12" fill="#ff7260" stroke="#ffde8c" stroke-width="4"/><path fill="#ffd340" stroke="#ffeea4" stroke-width="4" d="M44 21V12Q50 4 56 12V21Q76 24 76 54L87 71V77H13V71L24 54Q24 24 44 21Z"/><path fill="#ff8438" d="M59 25Q73 31 74 55L84 70H53Q71 54 59 25Z"/><path stroke="#fffad3" fill="none" stroke-width="6" d="M35 48Q36 35 44 32"/><path stroke="#fff5aa" stroke-width="4" d="M19 69H81"/>',
  '<path fill="#36e5fa" stroke="#cefffe" stroke-width="4" d="M6 37L25 14H75L94 37L50 88Z"/><path fill="#378ff1" d="M9 38H33L50 85ZM67 38H91L50 85Z"/><path fill="#94faff" d="M50 87L33 38H67Z"/><path fill="#fff" d="M32 37L50 16L67 37ZM10 37L26 16L32 37ZM68 37L74 16L90 37Z"/>',
  '<path fill="#eb2b67" stroke="#ffd984" stroke-width="5" d="M13 14H85V33Q61 55 59 88H27Q32 61 58 37H34V46H13Z"/><path fill="#ff808b" d="M17 19H81L73 26L17 29ZM70 37Q50 54 35 82H45Q52 55 70 37Z"/><path stroke="#fff7ba" stroke-width="3" d="M21 20H62"/>'
]
const symbol=i=>'<svg aria-hidden="true" viewBox="0 0 100 100" stroke-linejoin="round" stroke-linecap="round">'+art[i]+'</svg>'
const tile=i=>'<div>'+symbol(i)+'</div>'
const strip=n=>tile((n+5)%6)+tile(n)+tile((n+1)%6)

export default function mount(root,api){
  root.innerHTML=`<section class="ss-machine">
    <div class="ss-marquee"><i></i><strong>Sunset <em>Sevens</em></strong><i></i></div>
    <div class="ss-frame"><div class="ss-grid">
      <div class="ss-reel"></div><div class="ss-reel"></div><div class="ss-reel"></div>
    </div></div>
    <div class="ss-status" role="status" aria-live="polite"></div>
    <div class="ss-controls">
      <div class="ss-stakes" role="group" aria-label="Stake in chips">${stakes.map(n=>'<button type="button" data-chip="'+n+'">'+n+'</button>').join('')}</div>
      <button type="button" class="ss-spin"><svg viewBox="0 0 24 24" stroke="currentColor" fill="none" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 11A9 9 0 0 1 19 6L21 9H15M21 9V3M21 13A9 9 0 0 1 5 18L3 15H9M3 15V21"/></svg><span>Spin</span></button>
    </div>
    <div class="ss-pays">${triples.map((val,i)=>'<div aria-label="Three '+names[i]+' returns '+val+' times stake">'+symbol(i)+val+'×</div>').join('')}</div>
    <p>Center line only · Any pair returns your stake · Three matching symbols pay the listed total.</p>
  </section>`
  const $=sel=>root.querySelector(sel)
  const machine=$('.ss-machine'),reels=[...root.querySelectorAll('.ss-reel')],spin=$('.ss-spin'),message=$('.ss-status')
  const chips=[...root.querySelectorAll('[data-chip]')]
  let rev,chosen=25,spinning=false,pending=false,stopped=false
  let timers=[],previous=[0,5,4]
  const wait=(f,ms)=>timers.push(setTimeout(f,ms))
  const fmt=n=>n.toLocaleString('en-US')
  function controls(){
    const wallet=api.me().chips
    for(const chip of chips){
      const n=Number(chip.dataset.chip)
      chip.disabled=spinning||pending||n>wallet
      chip.setAttribute('aria-pressed',String(n===chosen))
    }
    spin.disabled=pending||spinning||chosen>wallet
    spin.lastElementChild.textContent=spinning?'Spinning…':pending?'Starting…':chosen>wallet?'Low chips':'Spin · '+chosen
  }
  function finish(last){
    const {symbols,stake,multiplier,payout}=last
    const win=multiplier>1
    if(spinning && win)api.sound('bell')
    machine.classList.toggle('ss-win',win)
    for(const [i,reel] of reels.entries()){
      const n=symbols[i]
      reel.innerHTML=strip(n)
      reel.classList.toggle('ss-match',multiplier>0&&symbols.filter(v=>v===n).length>1)
    }
    const text=win?'Triple '+names[symbols[0]]+' · '+multiplier+'× · +'+fmt(payout-stake)+' chips':multiplier===1?'Pair · '+fmt(stake)+' chips returned':'No match · −'+fmt(stake)+' chips'
    message.textContent=text
    message.setAttribute('aria-label',symbols.map(n=>names[n]).join(', ')+'. '+text)
    previous=symbols
    spinning=false
    controls()
  }
  for(const chip of chips)chip.onclick=()=>{
    chosen=Number(chip.dataset.chip)
    api.sound('step')
    controls()
  }
  spin.onclick=async()=>{
    if(pending||spinning||stopped)return
    pending=true
    controls()
    try {await api.send({type:'spin',rev,stake:chosen})}
    finally {pending=false;if(!stopped)controls()}
  }
  function update(view){
    const first=rev===undefined
    if(rev===view.rev){controls();return}
    rev=view.rev
    const {last}=view
    if(first){
      if(last)chosen=last.stake
      if(api.me().chips<chosen)chosen=10
      if(last)finish(last)
      else{
        reels.forEach((r,i)=>r.innerHTML=strip(previous[i]))
        message.textContent='Choose your stake and spin'
        controls()
      }
      return
    }
    timers.forEach(clearTimeout);timers=[]
    spinning=true
    controls()
    machine.classList.remove('ss-win')
    message.textContent='Reels in motion'
    message.removeAttribute('aria-label')
    api.sound('jump')
    const quick=matchMedia('(prefers-reduced-motion: reduce)').matches
    reels.forEach((r,i)=>{
      r.classList.remove('ss-match')
      const turns=7+3*i
      const filler=Array.from({length:turns-3},(_,k)=>tile((i+k*5)%6)).join('')
      r.innerHTML='<section>'+strip(last.symbols[i])+filler+strip(previous[i])+'</section>'
      const duration=(quick?140:850)+i*(quick?45:260)
      if(!quick)r.firstElementChild.animate([
        {transform:'translateY(-'+(100*turns/(turns+3))+'%)'},
        {transform:'translateY(0)'}
      ],{duration,easing:'cubic-bezier(.24,.02,.17,1)'})
      wait(()=>{r.innerHTML=strip(last.symbols[i]);api.sound('step')},duration)
    })
    wait(()=>finish(last),quick?245:1390)
  }
  return {update,destroy(){stopped=true;timers.forEach(clearTimeout);root.replaceChildren()}}
}
