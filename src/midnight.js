import {createElement, Sun, Wind, CloudRain, CloudFog, Ticket, Clock3, ChevronDown} from 'lucide'

const icon=g=>createElement(g).outerHTML
const skies = [
  ['Sun',Sun,'#733895','#ff915d','#fff6ae'],
  ['Rain',CloudRain,'#152868','#785db8','#71cafa'],
  ['Wind',Wind,'#303175','#de678e','#ffd1a7'],
  ['Mist',CloudFog,'#3a416d','#8e86a8','#e4f9ef']
]
const weight=[6,5,3,2]
export const winChance=(horse,round)=>100*weight[(horse+4-round%4)%4]/16
const series=(n,f)=>Array.from({length:n},(_,i)=>f(i)).join('')

function panorama(){
  const rays=series(16,i=>`<g transform="rotate(${i*22.5})">
    <path d="M0 0V-42" stroke="${i%2?'#ffe8c7':'#fa85be'}" stroke-width=".6"/>
    <rect x="-2.2" y="-46" width="4.4" height="5" fill="${i%2?'#ffc46e':'#ffeaba'}" rx="1"/>
  </g>`)
  const city=series(22,i=>{
    const h=11+(i*33+i*i)%40
    return `<g transform="translate(${i*25} ${84-h})">
      <rect width="22" height="${h}" fill="${i%2?'#392957':'#532b5a'}"/>
      <rect x="2" y="4" width="18" height="${h-5}" fill="url(#mc-windows)"/>
      <path d="M4 0v-3h15v3M11 -3v-${i%4+1}" fill="#3f305e" stroke="#40365b" stroke-width=".8"/>
      <path d="M0 .5h22" stroke="${i%3?'#f28b98':'#ffe8a5'}"/>
    </g>`
  })
  const lights=series(4,i=>`<g transform="translate(${[130,232,378,467][i]} ${[42,27,34,21][i]})">
    <path d="M-1 0v62M1 0v62M-12 1 0 10 12 1" fill="none" stroke="#251b46" stroke-width="1.5"/>
    <rect x="-13" y="-3" width="26" height="6" fill="#ffb16a" rx="1"/>
    <rect x="-12" y="-2" width="24" height="4" fill="url(#mc-lamps)"/>
    <ellipse cx="0" cy="0" rx="39" ry="27" fill="url(#mc-glare)" class="mc-glare" style="animation-delay:-${i}s"/>
  </g>`)
  return `<svg aria-hidden="true" viewBox="0 0 540 110" preserveAspectRatio="xMidYMid slice" class="mc-panorama">
   <defs>
    <linearGradient id="mc-sky" x2="0" y2="1"><stop stop-color="var(--mc-sky)"/><stop offset=".73" stop-color="var(--mc-horizon)"/></linearGradient>
    <linearGradient id="mc-shading"><stop stop-color="#16122f" stop-opacity=".92"/><stop offset=".38" stop-color="#16122f" stop-opacity=".63"/><stop offset=".53" stop-color="#16122f" stop-opacity=".08"/><stop offset=".68" stop-color="#16122f" stop-opacity=".05"/><stop offset="1" stop-color="#16122f" stop-opacity=".68"/></linearGradient>
    <radialGradient id="mc-glare"><stop stop-color="#fffcb2" stop-opacity=".8"/><stop offset=".35" stop-color="#ffeabc" stop-opacity=".39"/><stop offset="1" stop-color="#ff9d82" stop-opacity="0"/></radialGradient>
    <pattern id="mc-windows" width="7" height="10" patternUnits="userSpaceOnUse"><path d="M1 2h2M5 7h2" stroke="#ffcd77" stroke-width="1.8"/><path d="M5 2h2" stroke="#a6c5f9" stroke-width="1.8"/></pattern>
    <pattern id="mc-lamps" width="4" height="4" patternUnits="userSpaceOnUse"><circle cx="2" cy="2" r="1.7" fill="#fffbe5"/></pattern>
    <pattern id="mc-stands" width="22" height="7" patternUnits="userSpaceOnUse"><path d="M1 2h3m5 0h5m3 0h2M3 5h4m8 0h3" stroke="#ff91ae" stroke-width="1.3"/><path d="M7 3h1m3 2h3m5 -3h2" stroke="#ffdda8" stroke-width="1.7"/></pattern>
   </defs>
   <path fill="url(#mc-sky)" d="M0 0h540v110H0z"/>
   <ellipse fill="url(#mc-glare)" cx="267" cy="44" rx="64" ry="46"/>
   <circle fill="var(--mc-disc)" cx="267" cy="44" r="17" opacity=".89"/>
   <path d="M204 38h82m29 0h56M249 52h47m20-33h40" stroke="var(--mc-disc)" opacity=".43" stroke-width="1.3"/>
   ${city}
   <g transform="translate(315 55)">
     <g class="mc-wheel"><circle r="43" fill="#55306233" stroke="#ffda96" stroke-width="2"/><circle r="37" stroke="#f67499" fill="none" stroke-width="1"/>${rays}</g>
     <path fill="none" stroke="#382343" stroke-width="4" d="M-15 41L0 0 15 41"/><circle r="5.5" fill="#ff6292" stroke="#ffe788" stroke-width="2"/>
   </g>
   ${lights}
   <path d="M0 37Q260 89 540 40V88H0Z" fill="#302143"/>
   <path d="M0 42Q260 94 540 45V88H0Z" fill="url(#mc-stands)"/>
   <path d="M0 37Q260 89 540 40M0 80Q260 86 540 80" fill="none" stroke="#fff3bf" stroke-width="1.8"/>
   <path d="M0 86H540V110H0Z" fill="#65335a"/>
   <path d="M0 88Q260 103 540 88M0 92Q260 115 540 92" stroke="#f69474" stroke-width="2" fill="none"/>
   <path d="M0 86H540M0 94H540" stroke="#56dfce" stroke-width="1.5"/>
   <path d="M0 89H540" stroke="#427788" stroke-dasharray="2 18" stroke-width="8"/>
   <g class="mc-rain">
    ${series(65,i=>`<path d="M${(i*47)%532} ${(i*13)%162-50}l-2 7" stroke="#caf5ff" stroke-width=".7" opacity=".59"/>`)}
   </g>
   <path d="M190 28h80m-12 7h55m57 8h27m-61-13h92m-259 9h29m76 7h37" class="mc-wind" stroke="#fff1c2" stroke-width="1.2" stroke-linecap="round"/>
   <g class="mc-mist"><ellipse fill="#dae6f4" cx="400" cy="60" rx="156" ry="25"/><ellipse fill="#eee3f9" cx="190" cy="43" rx="159" ry="14"/></g>
   <path fill="url(#mc-shading)" d="M0 0h540v110H0z"/>
  </svg>`
}

export function raceHeader(){
  return `<div class="mc-park">
    ${panorama()}
    <div class="mc-venue">
      <small class="mc-series"></small>
      <strong>Midnight Derby</strong>
      <span class="mc-forecast"></span>
    </div>
    <span class="mc-watch">${icon(Clock3)}<span class="mc-clock"></span></span>
  </div>
  <div class="mc-activity">
    <span>${icon(Ticket)}<strong class="mc-seats"></strong></span>
    <div class="mc-gates" aria-hidden="true">${series(20,()=>'<i></i>')}</div>
  </div>`
}

export function tierGuide(){
  return `<details class="mc-tiers">
    <summary>How winners earn 2× to 8× ${icon(ChevronDown)}</summary>
    <div>The winner’s share of all accepted chips sets the return. Fewer chips backing it means a bigger multiplier.</div>
    <div class="mc-scale">
      <span>Up to ⅛<strong>8×</strong></span>
      <span>Over ⅛ to ⅙<strong>6×</strong></span>
      <span>Over ⅙ to ¼<strong>4×</strong></span>
      <span>Over ¼<strong>2×</strong></span>
    </div>
    <div>Returns include your stake. A solo win pays 2×. A losing ticket pays zero. Each runner’s win chance depends on weather, never the amount staked.</div>
  </details>`
}

export function daylight(section,round,entries,past,preview){
  const event=round%4
  const [name,mark,sky,edge,disc]=skies[event]
  const park=section.querySelector('.mc-park')
  const cap=Number.isInteger(entries)?Math.min(20,Math.max(0,entries)):null
  if(park.dataset.weather!==name){
    park.dataset.weather=name
    park.style.setProperty('--mc-sky',sky)
    park.style.setProperty('--mc-horizon',edge)
    park.style.setProperty('--mc-disc',disc)
    park.querySelector('.mc-forecast').innerHTML=icon(mark)+name+' · '+['Ruby Rush','Blue Comet','Gold Dust','Jade Moon'][event]+' favored'
    section.querySelectorAll('[data-horse]').forEach(button=>{
      const i=Number(button.dataset.horse)
      const best=i===event
      button.querySelector('.mc-fraction').textContent=winChance(i,round)+'%'
      button.querySelector('.mc-trait').innerHTML=icon(skies[i][1])+skies[i][0]
      button.classList.toggle('mc-best',best)
    })
  }
  park.querySelector('.mc-series').textContent=preview?'Weather preview':(past?'Closed · ':'Round ')+round
  section.querySelector('.mc-seats').textContent=past&&cap===null?'Tickets closed':preview||cap===null?'20 tickets per round':cap===20?'Sold out · 20 / 20':cap+' / 20 tickets'
  const gates=section.querySelector('.mc-gates')
  gates.hidden=past&&cap===null
  for(const [i,cell] of Array.from(gates.children).entries())cell.classList.toggle('mc-taken',cap!==null&&i<cap)
}
