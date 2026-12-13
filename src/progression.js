import {createElement,Trophy,Crown,Medal,Sparkles,LockKeyhole,Shirt,Spade,Flag,Flame,Gem,Clock3,Check,ArrowUpRight} from 'lucide'
import {costumes,venues} from '../engine/progression.js'

const icon=n=>createElement(n).outerHTML
const escape=text=>String(text).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;')
const date=ms=>new Date(ms).toLocaleTimeString([],{hour:'2-digit',minute:'2-digit'})
const clock=ms=>{
 const t=Math.max(0,Math.ceil(ms/1000))
 return Math.floor(t/60)+':'+String(t%60).padStart(2,'0')
}

function badgeList(p){
  const variety=Object.keys(p.games).length
  return [
    [Spade,'First hand','Finish a game',p.played>0],
    [Sparkles,'First win','Win a round',p.wins>0],
    [Flame,'Hot streak','Win 3 in a row',p.best>=3],
    [Gem,'All access','Try all 7 games',variety>=7],
    [Flag,'Contender','Qualify once',p.qualified>0],
    [Trophy,'Champion','Win the circuit',p.titles>0]
  ]
}

function panel(me,start){
  const p=me.progress,t=p.contest,next=costumes[p.level],base=costumes[p.level-1].xp
  const pct=next?Math.floor((p.xp-base)/(next.xp-base)*100):100
  const badges=badgeList(p),visited=Object.keys(t.counts).length
  const ranks=t.top.map(row=>`<div class="club-row ${row.you?'club-mine':''}"><span>${row.rank?'#'+row.rank:'—'}</span><strong>${escape(row.name)}${row.you?' · You':''}</strong><b>${row.score} pts</b></div>`).join('')
  return `
    <div class="club-card">
      <div class="club-level">${icon(Crown)}${p.level}</div>
      <div class="club-skills">
        <div><strong>${p.title}</strong><span>${p.xp.toLocaleString()}${next?' / '+next.xp:''} XP</span></div>
        <div class="club-track"><i style="width:${pct}%"></i></div>
        <small>${p.played} played · ${p.wins} win${p.wins===1?'':'s'} · ${p.titles} circuit title${p.titles===1?'':'s'}</small>
      </div>
    </div>
    <div class="club-circuit">
      <div class="club-row"><h3>${icon(Trophy)} Midnight Circuit</h3><span class="club-time">${icon(Clock3)} <span data-clock></span></span></div>
      ${t.joined?`<div class="club-row club-score"><b>${t.score} pts</b><strong>${t.rank?'Rank #'+t.rank:'Qualifying · '+visited+'/3 games'}</strong><span>${t.count} entered</span></div>
         <div class="club-games">${Object.entries(venues).map(([id,name])=>`<button type="button" data-game="${id}" ${start?'':'disabled'} class="${t.counts[id]===2?'club-done':''}">${name} <span>${t.counts[id]||0}/2</span>${start?icon(ArrowUpRight):''}</button>`).join('')}</div>`:
      `<p>Play three different games to qualify. The highest score wins a title and 30 XP every ten minutes.</p>
        <button type="button" class="solid" data-join>Enter for free · ${t.count} joined</button>`}
      <details data-section="rules">
        <summary>How scoring works</summary>
        <p>Start and finish games after entering, before the clock runs out. Only the first two results at each game count. A win scores 20, a tie 10 and a loss 5, at any stake.</p>
        <p>One result per hand, spin, roulette round, craps line or race. Poker requires a showdown or fold after the flop. Cancels, abandoned games and Zama Lounge plays are excluded. Ties share the title. Your display name and score appear on the board.</p>
      </details>
      ${ranks?`<div class="club-board"><small>LIVE STANDINGS</small>${ranks}</div>`:''}
      ${p.last?`<p class="club-summary">Last entry · ${p.last.score} pts · ${p.last.rank?'Rank #'+p.last.rank:'Unqualified'}</p>`:''}
      ${t.history.length?`<details data-section="winners"><summary>Recent champions</summary>${t.history.map(h=>`<div class="club-row"><span>${date(h.end)}</span><strong>${h.winners.map(w=>escape(w.name)).join(', ')}${h.count>3?' +'+(h.count-3):''}</strong><b>${h.winners[0].score} pts</b></div>`).join('')}</details>`:''}
    </div>
    <h3>${icon(Shirt)} Outfit colors <small>${p.level}/5</small></h3>
    <div class="club-outfits">${costumes.map(({name,xp,color},i)=>`<button type="button" data-outfit="${i}" aria-pressed="${Number(me.outfit||0)===i}" ${p.xp<xp?'disabled':''} style="--shade:${color}">
      <i>${icon(me.outfit===i?Check:p.xp<xp?LockKeyhole:Shirt)}</i><span>${name}</span><small>${p.xp<xp?xp+' XP':me.outfit===i?'Wearing':'Wear'}</small>
    </button>`).join('')}</div>
    <h3>${icon(Medal)} Achievements <small>${badges.filter(b=>b[3]).length}/6</small></h3>
    <div class="club-awards">${badges.map(([sym,name,hint,yes])=>`<div class="${yes?'club-earned':''}">${icon(sym)}<div>${name}<small>${hint}</small></div></div>`).join('')}</div>
    <p>Earn 8 XP per result and 4 more per win, up to 12 results per game every ten minutes. First visits earn 12 extra XP after your first completed round at each game.</p>`
}

export function progressPanel(host,who,net,toast,start){
  host.classList.add('midnight-club')
  let pending=false,last='',timer
  function refresh(){
    if(!host.isConnected){clearInterval(timer);return}
    const me=net.me||who,t=me.progress?.contest
    if(!t){
      host.textContent='Connecting to the club…'
      return
    }
    const key=JSON.stringify([me.outfit,me.progress])
    if(last!==key){
      const open=[...host.querySelectorAll('details[open]')].map(n=>n.dataset.section)
      host.innerHTML=panel(me,start)
      for(const section of open)host.querySelector('[data-section="'+section+'"]')?.setAttribute('open','')
      last=key
    }
    const output=host.querySelector('[data-clock]')
    const value=clock(t.end-net.now())
    if(output.textContent!==value)output.textContent=value
  }
  host.onclick=async e=>{
    const b=e.target.closest('button')
    if(!b||pending||!net.me?.progress?.contest)return
    if(b.dataset.game){start?.(b.dataset.game);return}
    const join=b.hasAttribute('data-join'), outfit=Number(b.dataset.outfit)
    if(!join&&net.me.outfit===outfit)return
    pending=true
    try{
      const ok=join?await net.request('tournament',{round:net.me.progress.contest.id}):await net.request('outfit',{outfit})
      if(ok){refresh();toast(join?'You’re in! Play three different games to qualify.':costumes[outfit].name+' outfit equipped')}
    }finally{pending=false}
  }
  refresh()
  timer=setInterval(refresh,350)
}
