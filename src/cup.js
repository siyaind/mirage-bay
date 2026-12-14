import {createElement, Flag, Diamond, LockKeyhole, Clock3, Wallet, Eye, EyeOff, RefreshCw, Trophy, ShieldCheck, Check, ExternalLink, ChevronDown, Ticket, Coins, KeyRound, LoaderCircle, ReceiptText, CirclePlay} from 'lucide'
import {Spade, Dices, FileCheck2, FlaskConical} from 'lucide'
import {raceHeader,tierGuide,daylight,winChance} from './midnight.js'
import {renderPoker} from './cipher.js'
import {renderProof} from './proof.js'
import {renderTables} from './tables.js'

const icon = glyph=>createElement(glyph).outerHTML
const field=[
  ['Ruby Rush', '#ff4c65','#bd4832','#702531','#412235','#f49353','#791638'],
  ['Blue Comet','#51baff','#fff0d8','#ac8e99','#64516a','#fff','#163482'],
  ['Gold Dust', '#ffae38','#66374b','#381b37','#24132c','#a56659','#a13e20'],
  ['Jade Moon', '#42e9bd','#d47935','#87412b','#482430','#f7af53','#086856']
]
// A separate miniature portrait in each horse's course colours.
function portrait([name,silk,coat,shadow,mane,light,trim]) {
  return `<svg class="mc-portrait" viewBox="0 0 200 100" aria-hidden="true">
    <circle cx="134" cy="56" r="40" fill="${silk}" opacity=".55"/>
    <circle cx="134" cy="56" r="46" stroke="${silk}" stroke-width=".8" fill="none"/>
    <path d="M67 40h56m46 0h23M48 47h103m20 0h29M33 55h58m85 0h20M70 68h126" opacity=".5" stroke="#ffe6a6" stroke-width="1"/>
    <g class="mc-profile">
     <path fill="${mane}" d="M157 33Q151 22 144 19L141 5 132 19C111 15 101 39 72 26Q77 33 92 36Q74 42 59 38Q64 50 91 48Q75 58 48 51Q60 70 81 65Q64 77 50 81L62 103H142Z"/>
     <path d="M138 22Q111 20 93 40L101 38L77 58Q95 55 111 45L95 48L111 35Z" fill="${light}" opacity=".32"/>
     <path d="M66 100C83 73 108 39 126 30L131 24L128 7Q135 9 140 22L151 22L157 29L163 38L184 55L185 64L178 71L167 69L158 59L145 57Q143 76 155 102Z" fill="${coat}"/>
     <path fill="${shadow}" d="M95 100Q116 80 124 49Q124 66 141 59L118 94L145 56L154 61L171 71L165 64L146 48L141 46L148 42L133 34L127 34Q102 73 86 86L65 101Z"/>
     <path d="M131 26L130 13L136 21L134 27ZM156 29L163 38L181 54L170 52L151 34L140 28ZM69 98Q108 42 125 33L95 76ZM106 100L137 67L129 88Z" fill="${light}"/>
     <path fill="#ffe7bb" d="M155 29L163 38L181 53L176 56L158 40Z"/>
     <path d="M133 22Q143 16 163 26L150 26L157 34L143 28Z" fill="${mane}"/>
     <path fill="#241833" d="M185 55L185 65L178 71L166 68L176 67L179 63L168 64L171 55ZM146 35L156 36Q152 44 147 38Z"/>
     <path fill="${shadow}" d="M179 55L184 57L181 61L176 60Z"/>
     <circle cx="151" cy="37" r="1.1" fill="#fff7df"/>
     <path d="M126 29L140 55L164 62M123 77Q146 85 171 65M165 59L175 48" fill="none" stroke="${mane}" stroke-width="4"/>
     <path d="M126 29L140 55L164 62M165 59L175 48" fill="none" stroke="${silk}" stroke-width="2.6"/>
     <path fill="${silk}" d="M64 98L93 69Q119 88 147 87L153 103Z"/>
     <path fill="${trim}" d="M75 98L91 81L147 99ZM100 75L122 100L138 95Z"/>
     <g fill="#ffcd70" stroke="#ffeeb3" stroke-width="1.2"><circle cx="140" cy="55" r="3"/><circle cx="165" cy="62" r="3.6"/><circle cx="127" cy="29" r="2.2"/></g>
    </g></svg>`
}
const marks=[
  '<path fill="#39e3ec" stroke="#ddffff" d="M7 34 27 12H73L93 34 50 89Z"/><path fill="#3c75da" d="M9 35 50 86 31 35H69L50 86 91 35Z"/><path fill="#efffff" d="M10 33 28 14 32 33ZM32 33 50 14 68 33ZM50 86 44 42 33 36Z"/>',
  '<path fill="#ffd338" stroke="#ffedac" d="M50 5 64 33 95 38 73 60 78 92 50 77 22 92 27 60 5 38 36 33Z"/><path fill="#ef7926" d="M50 49 93 39 72 59 76 88 50 75 24 88Z"/><path fill="#fffbd4" d="M50 11 50 51 10 40 38 36ZM51 51 75 86 57 72Z"/>',
  '<path fill="#e62d74" stroke="#ffbc8b" d="M50 90C43 78 7 56 7 34C7 10 31 1 50 23 69 1 93 10 93 34 93 56 57 78 50 90Z"/><path fill="#ff8671" d="M50 32Q19 -1 14 35Q13 47 28 59Q19 32 50 32M50 32Q68 8 81 23L66 22Z"/><path fill="#9c225c" d="M50 86Q58 64 88 40Q79 60 50 86Z"/>',
  '<path fill="#71e4bc" stroke="#effffd" d="M50 6Q62 27 80 41Q104 59 78 73Q64 80 54 66L63 90H37L46 66Q36 80 22 73Q-4 59 20 41Q38 27 50 6Z"/><path fill="#008981" d="M54 23 55 58Q76 84 86 56L78 61 63 44 55 34ZM43 87 49 74 60 87Z"/><path fill="white" d="M20 57Q16 47 43 28L34 43Z"/>'
]
const symbol=n=>`<svg viewBox="0 0 100 100" aria-hidden="true" stroke-width="2" stroke-linejoin="round">${marks[n]}</svg>`
const trim=s=>s.slice(0,6)+'…'+s.slice(-4)
const money=n=>Number(n).toLocaleString('en-US')
const liveHandle=h=>typeof h==='string'&&!!h&&!/^0x0+$/i.test(h)
const stakes=[10,25,50,100,250,500]
// Leave time to generate the FHE input proof and include the wallet transaction.
const entryBuffer=45
const explorer='https://sepolia.etherscan.io/'
const shortLink=(href,txt)=>`<a href="${explorer}${href}" target="_blank" rel="noopener noreferrer">${txt}${icon(ExternalLink)}</a>`
const txLink=(h,title='Transaction')=>/^0x[0-9a-f]{64}$/i.test(h)?shortLink('tx/'+h,title):''
const contractLink=a=>/^0x[0-9a-f]{40}$/i.test(a)?shortLink('address/'+a,'Contract '+trim(a)):''
const unpad=s=>String(s).padStart(2,'0')
const extras={poker:renderPoker,proof:renderProof,tables:renderTables}
const sections=[
  ['derby',Flag,'Midnight Derby','Derby'],
  ['slots',Diamond,'Slots','Slots'],
  ['poker',Spade,'Cipher Poker','Poker'],
  ['tables',Dices,'Tables','Tables'],
  ['proof',FileCheck2,'Proof Center','Proof']
]
export default function mount(root,api){
  let tab=['roulette','blackjack','craps','baccarat'].includes(api.initial)?'tables':
    sections.some(([id])=>id===api.initial)?api.initial:'derby'
  let horse=0,stake=50
  let service=null, state=null, plain=null, busy='', note='', error='', tx='', destroyed=false
  let reviewed=false, prevReveal='', animationId=0, clockOffset=0, timer, lastClock=-1, lastTried=0, readId=0
  const local=()=>service?.practice===true||busy==='practice'
  const buffer=()=>local()?1:entryBuffer
  const reduced=matchMedia('(prefers-reduced-motion: reduce)').matches
  root.innerHTML=`<section class="mc">
   <div class="mc-menu">
    <div role="group" aria-label="Private games">
      ${sections.map(([id,symbol,label,short])=>`<button data-tab="${id}" aria-label="${label}">${icon(symbol)}<span>${label}</span><small>${short}</small></button>`).join('')}
    </div>
    <span>${icon(ShieldCheck)}Zama <em>FHE</em></span>
   </div>
   <div class="mc-local-note" hidden><strong>Local simulation · Hardhat mock</strong><span>Test moves are visible to the local server. No encryption or fees.</span></div>
   <div class="mc-play">
    <div class="mc-stage">
      <div class="mc-derby">
        ${raceHeader()}
        <div class="mc-track" role="group" aria-label="Choose a runner">${field.map((f,i)=>`<button data-horse="${i}" style="--silk:${f[1]};--trim:${f[6]}">${portrait(f)}<span class="mc-number">${i+1}</span><i>${icon(Check)}</i><strong>${f[0]}</strong><span class="mc-attribute"><span class="mc-fraction"></span><span class="mc-trait"></span></span></button>`).join('')}</div>
        <div class="mc-track-foot"><span>Win chance · Best weather</span>${tierGuide()}</div>
      </div>
      <div class="mc-slots">
       <div class="mc-heading"><strong>Midnight gems</strong><span>${icon(LockKeyhole)}Private spin</span></div>
       <div class="mc-cabinet"><div class="mc-reels">${[0,1,2].map(()=>'<div class="mc-reel"></div>').join('')}</div></div>
       <div class="mc-odds"><span>Center line</span><span>Pair pays 1×</span><span>Triple pays 6×</span></div>
      </div>
      ${Object.keys(extras).map(id=>`<div class="mc-${id}-host" hidden></div>`).join('')}
    </div>
    <div class="mc-controls">
      <div class="mc-account"><div><span>${icon(Coins)}Private chips</span><strong class="mc-balance"></strong></div>
       <button class="mc-open" data-fn="decrypt"></button>
      </div>
      <div class="mc-msg" role="status" aria-live="polite"></div>
      <button class="mc-replay mc-watch-first" data-fn="watch" hidden>
        ${icon(CirclePlay)}<span>Watch the race<small>Reveal the winner at the finish</small></span>
      </button>
      <button class="mc-replay" data-fn="replay" aria-label="Watch 3D replay" hidden>
        ${icon(CirclePlay)}<span>Watch 3D replay<small>Contract winner · Illustrative motion</small></span>
      </button>
      <div class="mc-actions">
        <button class="mc-next" hidden></button>
        <div class="mc-choices" role="group" aria-label="Test chip stake">${stakes.map(n=>`<button data-mc-stake="${n}">${n}</button>`).join('')}</div>
        <button class="mc-primary"></button>
        <button class="mc-local" data-fn="signOut" hidden>Sign out of Privy</button>
        <button class="mc-local" data-fn="practice" hidden>${icon(FlaskConical)}Try local simulation</button>
        <button class="mc-local" data-fn="advance" hidden>${icon(Clock3)}Advance round</button>
      </div>
    </div>
   </div>
   <div class="mc-info">
    <div class="mc-receipt">
      <span class="mc-chain">Ethereum Sepolia</span>
      <button class="mc-session" data-fn="endSession" hidden></button>
      <span class="mc-links"></span>
      <button data-fn="read" title="Refresh on-chain data" aria-label="Refresh on-chain data">${icon(RefreshCw)}</button>
    </div>
    <details><summary>${icon(KeyRound)}What stays private?${icon(ChevronDown)}</summary>
      <div class="mc-privacy">On Sepolia, Zama encrypts Derby picks and stakes on this device. The contract checks balances and computes payouts using ciphertext. Addresses, participation, rounds and transaction timing are public. The Derby winner can be publicly decrypted after settlement. Other players can’t inspect your chip balance or reels.
       <div class="mc-handle"></div>
       <button class="mc-proof" data-fn="proof" hidden>${icon(ReceiptText)}Save public winner proof</button>
      </div>
    </details>
   </div>
   <div class="mc-disclaimer">Seven games share one encrypted balance. Test chips have no cash value. Eligible Privy wallets play with sponsored gas on Sepolia.</div>
   <div class="mc-notice">This project is not audited, endorsed or operated by Zama. Use at your own risk.</div>
   <dialog class="mc-consent" aria-labelledby="mc-consent-title">
     <span>${icon(ShieldCheck)} PRIVY · ETHEREUM SEPOLIA</span>
     <h2 id="mc-consent-title">Enable gasless play?</h2>
     <p>For the next <strong>30 minutes or 20 moves</strong>, Privy can send the moves you choose in all seven games without a wallet prompt. Each wager uses up to 500 test chips.</p>
     <p>Mirage Bay sponsors gas. If sponsorship fails, play stops. Your first move may upgrade this wallet to a smart account on Sepolia (EIP-7702).</p>
     <p>Viewing private results requires a separate Zama signature. End the session here at any time or reload this tab.</p>
     <div><button data-fn="cancelSession">Cancel</button><button data-fn="begin">${icon(Check)} Enable play</button></div>
   </dialog>
  </section>`
  const $=s=>root.querySelector(s)
  const buttons=sel=>Array.from(root.querySelectorAll(sel))
  const reels=buttons('.mc-reel')
  const main=$('.mc-primary')
  const reveal=$('.mc-open')
  const display=$('.mc-msg')
  const consent=$('.mc-consent')
  const sessionButton=$('.mc-session')
  const readOnly=()=>service?.requiresSponsor&&!service.sponsored
  const needsApproval=()=>service?.sponsored&&!service.sessionInfo()?.active
  const canPlay=()=>!readOnly()&&!needsApproval()
  let lastSession=''
  const disclaimer=$('.mc-disclaimer').textContent
  const now=()=>Date.now()+clockOffset
  const ended=()=>!!state?.ticket&&state.latest<state.round
  const sealed=()=>state?.ticket&&!state.ticket.settled
  const sameRound=()=>state?.ticket&&state.round===state.latest
  const canView=()=>liveHandle(state?.balance)
  const completed=()=>state?.ticket?.settled&&plain?.ticket
  const revealed=()=>state?.ticket?.settled===true&&Number.isInteger(plain?.winner)&&plain.winner>=0&&plain.winner<field.length
  const canReplay=()=>tab==='derby'&&typeof api.replay==='function'&&revealed()
  const selected=()=>tab==='derby'&&sealed()
  const full=()=>state?.entrants>=20
  const currentRound=()=>state?.round??Math.floor(now()/180000)
  const practiceAvailable=()=>typeof api.practice==='function'&&!service&&!local()
  const spinPending=()=>tab==='slots'&&state?.spin&&!plain?.spin&&prevReveal!==state.spin.a
  function setStatus(s){
    if(destroyed||!busy)return
    display.textContent=String(s)
    display.className='mc-msg mc-working'
  }
  function setClock(){
    const left=state?.round?Math.max(0,Math.ceil((state.round+1)*180-now()/1000)):-1
    $('.mc-clock').textContent=left<0?'3 min rounds':left===0?'Closing…':(ended()&&sealed()?'Closed':unpad(Math.floor(left/60))+':'+unpad(left%60))
    $('.mc-clock').parentElement.classList.toggle('mc-time',left>=0&&left<=buffer())
    return left
  }
  function showReels(animate=false){
    const result=plain?.spin
    const visible=result?[result.a,result.b,result.c]:state?.spin?null:[0,2,1]
    const label=['Diamond','Star','Heart','Spade']
    const triple=result && result.payout>result.stake
    const key=++animationId
    $('.mc-reels').setAttribute('aria-label',result?visible.map(i=>label[i]).join(' · '):state?.spin?local()?'Hidden result':'Encrypted result':'Idle reels')
    for(const [i,el] of reels.entries()){
      const n=visible?.[i]
      el.classList.toggle('mc-locked',!visible)
      el.classList.toggle('mc-hit',!!result&&result.payout>0&&visible.filter(k=>n===k).length>1)
      el.innerHTML=visible?symbol(n):icon(LockKeyhole)
      if(visible&&animate&&result&&!reduced){
        const count=8+4*i, superseded=el.innerHTML
        el.innerHTML='<div>'+Array.from({length:count},(_,j)=>symbol((j+i)%4)).join('')+superseded+'</div>'
        const roll=el.firstElementChild.animate([{transform:'translateY(0)'},{transform:'translateY(-'+count*100+'%)'}],{
          duration:730+i*296,easing:'cubic-bezier(.17,.5,.32,1)',fill:'forwards'
        })
        roll.onfinish=()=>{
          if(key!==animationId||destroyed)return
          el.innerHTML=superseded
          api.sound?.(i===2&&triple?'bell':'step')
        }
      }
    }
  }
  function receipt(){
    const mock=local()
    api.mode?.(mock)
    $('.mc-local-note').hidden=!mock
    $('.mc-menu>span').hidden=mock
    $('.mc-menu>div').setAttribute('aria-label',mock?'Local games':'Private games')
    $('.mc-slots .mc-heading>span').hidden=mock
    $('.mc-chain').textContent=mock?'Hardhat test chips':service?'Sepolia · '+trim(service.account)+(readOnly()?' · Read only':''):'Ethereum Sepolia'
    const info=service?.sessionInfo?.()
    lastSession=sessionText(info)
    sessionButton.hidden=!info?.active
    sessionButton.disabled=!!busy
    sessionButton.textContent=lastSession
    const last=service?.lastReceipt?.()
    const title=last?.hash===tx?(last.paymaster?'Sponsored tx':'Direct tx'):'Transaction'
    $('.mc-links').innerHTML=mock?'':[txLink(tx,title),contractLink(service?.address)].filter(Boolean).join('')
    $('.mc-receipt [data-fn="read"]').hidden=!service?.address
    $('.mc-info .mc-handle').textContent=!mock&&canView()?'Encrypted balance handle '+state.balance:''
    $('.mc-info .mc-proof').hidden=mock||!plain?.proof
    $('.mc-info details').hidden=mock
    $('.mc-disclaimer').textContent=mock?'Test chips have no cash value. Leave and reopen the lounge to return to wallet play.':service&&!service.requiresSponsor&&!service.sponsored?'Developer mode uses your Sepolia test ETH for gas. Test chips have no cash value.':disclaimer
  }
  function sessionText(info){
    if(!info?.active)return ''
    const minutes=Math.max(1,Math.ceil((info.expires-Date.now())/60000))
    return 'Gasless · '+info.remaining+' left · '+minutes+' min · End session'
  }
  function saveProof(){
    if(local()||!plain?.proof||!state?.winner)return
    // Publish only the threshold-signed result, never the wallet, stake or payout.
    const record={chainId:11155111,contract:service.address,round:state.latest,handle:state.winner,
      winnerIndex:plain.winner,winnerName:field[plain.winner][0],abiEncodedClearValues:plain.encodedWinner,
      decryptionProof:plain.proof}
    const url=URL.createObjectURL(new Blob([JSON.stringify(record,null,2)],{type:'application/json'}))
    const a=document.createElement('a')
    a.href=url;a.download='Mirage-Cup-'+state.latest+'.json';a.click()
    setTimeout(()=>URL.revokeObjectURL(url),1000)
  }
  function message(action){
    if(error)return error
    if(note)return note
    if(busy==='practice')return 'Starting the local simulation…'
    if(!service)return {
      derby:'Pick a horse and a stake. Weather shifts the odds. Winners earn 2× to 8× based on how many chips backed their horse.',
      slots:'Your spin runs on Zama. Only you can reveal the reels and payout.',
      poker:'Challenge another player. Keep your card private and choose your move before the clock expires.',
      tables:'Choose a table, a stake and a side. Reveal each result in your wallet.',
      proof:'Check a winner, trace encrypted results or verify who paid gas. No wallet needed.'
    }[tab]
    if(!service.address)return reviewed?'Deploy a new game contract on Sepolia? You will pay test gas. Review the transaction in your wallet.':'No game contract is configured. Deploy your own copy on the Sepolia testnet to play.'
    if(readOnly())return 'Read-only wallet. Sign in by email with an eligible Privy embedded wallet to play with sponsored gas.'
    if(!state)return local()?'Refresh to load your local balance.':'Read your encrypted wallet to play.'
    if(tab==='proof')return local()?'Review local contract records. Simulation data has no network signatures.':'Verify a result or inspect your gas receipt. Only you can reveal your private chips here.'
    if(action==='enable')return 'Play all seven games without confirming each move. Approve up to 20 moves for 30 minutes. No ETH needed.'
    if(tab==='tables'){
      if(state.quick&&!plain?.quick)return 'Your result is ready. Reveal it to check the payout.'
      return 'Choose a table, a stake and a side.'
    }
    if(tab==='poker'){
      const phase=state.poker?.phase||0
      if(phase===1)return 'Waiting for an opponent. You can refresh your balance or watch the countdown.'
      if(phase>=6)return plain?.poker?'Hand complete. Check your result or start another game.':'Hand complete. Reveal the result to see your payout.'
      if(phase>=2)return plain?.poker?'Your card is visible on this screen. Hide it before sharing your screen.':'Your hand is ready. Reveal your card before choosing your move.'
      return 'Join a heads-up game to play your first hand.'
    }
    if(tab==='derby'&&sealed()){
      const detail=plain?.ticket?field[plain.ticket.horse]?.[0]+' · '+money(plain.ticket.stake)+' chips':local()?'Local ticket':'Encrypted ticket'
      if(local()&&!ended())return detail+' · Advance the round to settle your ticket now, or wait for the timer.'
      return detail+' · '+(ended()?'Round '+state.latest+' closed. Settle your ticket to release the winner.':'Round '+state.latest+' closes when the timer ends.')
    }
    if(tab==='derby'&&state.ticket?.settled){
      if(!completed())return 'Round '+state.latest+' settled. Watch the race or reveal your receipt immediately.'
      const {horse:p,payout,stake:bet}=plain.ticket
      const winner=field[plain.winner]?.[0]
      if(!bet)return 'Your last stake was zero. Check your available chips before playing again.'
      return 'Round '+state.latest+' · '+(winner?winner+' won. ':'')+'Your pick was '+field[p][0]+'. '+(payout?money(payout)+' chips returned ('+(payout/bet)+'×).':'You lost '+money(bet)+' chips.')
    }
    if(tab==='slots'&&state.spin){
      const last=plain?.spin
      if(!last)return local()?'Your spin is complete. Reveal your symbols and payout.':'Last spin sealed. Decrypt to reveal your symbols and payout.'
      if(!last.stake)return 'No chips were staked. Check your available balance before spinning again.'
      if(!last.payout)return 'No match · You lost '+money(last.stake)+' chips.'
      return (last.payout>last.stake?'Triple · 6×':'Pair · 1×')+' · '+money(last.payout)+' chips returned.'
    }
    if(tab==='derby'&&full())return 'All 20 tickets are taken. A fresh field opens after this round.'
    if(!local()&&tab==='derby'&&setClock()<entryBuffer)return 'Entries pause for the final 45 seconds so encrypted tickets have time to reach Sepolia. Choose your next horse.'
    if(tab==='derby')return field[horse][0]+' has a '+winChance(horse,state.round)+'% chance to win. A winning ticket returns '+money(2*stake)+'–'+money(8*stake)+' chips. Lower backing pays more.'
    if(local())return 'Choose a stake and spin the three reels. Reveal your result to check the payout.'
    return 'Your stake and reels stay encrypted. A signed decryption request reveals your result here.'
  }
  function intent(left){
    if(!service)return ['connect','Connect wallet',Wallet]
    if(!service.address)return reviewed?['deploy','Confirm deployment',Check]:['review','Review deployment',ReceiptText]
    if(!state)return ['read','Read balance',RefreshCw]
    if(tab==='proof')return ['read','Refresh records',RefreshCw]
    if(!canPlay()){
      if(tab==='poker'&&state.poker?.phase>=2&&!plain?.poker)return ['decrypt',state.poker.phase>=6?'Reveal result':'Reveal hand',Eye]
      if(tab==='tables'&&state.quick&&!plain?.quick||spinPending()||tab==='derby'&&state.ticket?.settled&&!plain?.ticket&&prevTicket!==state.ticket.payout)return ['decrypt','Reveal result',Eye]
      if(readOnly())return ['read','Refresh records',RefreshCw]
      return ['enable','Enable gasless play',ShieldCheck]
    }
    if(tab==='poker'){
      if(state.poker?.phase>=2&&!plain?.poker)return ['decrypt',state.poker.phase>=6?'Reveal result':'Reveal hand',Eye]
      if(plain&&plain.balance<10)return ['topUp',local()?'Refill test chips':'Refill private chips',Coins]
      return ['read','Refresh game',RefreshCw]
    }
    if(tab==='tables'&&state.quick&&!plain?.quick)return ['decrypt','Reveal result',Eye]
    if(selected())return ended()?['settle','Settle ticket',Trophy]:local()?['','Ticket entered',Ticket]:['','Ticket sealed',LockKeyhole]
    if(spinPending()||tab==='derby'&&state.ticket?.settled&&!plain?.ticket&&prevTicket!==state.ticket.payout)return ['decrypt','Reveal result',Eye]
    if(plain&&plain.balance<10)return ['topUp',local()?'Refill test chips':'Refill private chips',Coins]
    if(plain&&plain.balance<stake)return ['','Choose a lower stake',Coins]
    if(tab==='tables')return ['','',Coins]
    if(tab==='slots')return ['spin',(local()?'Spin · ':'Encrypt & spin · ')+stake,Diamond]
    if(full())return ['','Sold out',Ticket]
    if(sameRound())return ['','Ticket sealed',LockKeyhole]
    return left<buffer()?['','Next round soon',Clock3]:['enter',(local()?'Enter ticket · ':'Encrypt ticket · ')+stake,Ticket]
  }
  let prevTicket='',pokerSecond=-1
  function renderExtra(id){
    const host=$('.mc-'+id+'-host')
    host.hidden=id!==tab
    if(host.hidden){
      if(host.childNodes.length)host.replaceChildren()
      delete host.dataset.render
      return
    }
    const time=now()
    if(id==='poker')pokerSecond=Math.floor(time/1000)
    extras[id](host,{state,plain,busy,service,run,local:local(),now:time,tx:tx||service?.lastReceipt?.()?.hash,saveProof,stake,initial:api.initial,
      canPlay:canPlay(),onTable:id=>api.tab?.(id)})
  }
  function update(animate=false){
    if(destroyed)return
    const derby=tab==='derby',slots=tab==='slots',table=tab==='tables'
    const section=$('.mc')
    section.dataset.active=tab
    if(!table)api.tab?.(tab)
    section.classList.toggle('mc-can-try',practiceAvailable())
    $('.mc-derby').hidden=!derby
    $('.mc-slots').hidden=!slots
    const left=setClock()
    const [action,label,mark]=intent(left)
    $('[data-fn="replay"]').hidden=!canReplay()
    $('[data-fn="replay"]').disabled=!!busy
    $('.mc-watch-first').hidden=!(derby&&state?.ticket?.settled&&!plain&&prevTicket!==state.ticket.payout&&api.replay)
    $('.mc-watch-first').disabled=!!busy
    if(derby){
      const past=!!(sealed()&&ended())
      daylight($('.mc-derby'),past?state.latest:currentRound(),past?state?.ticketCount:state?.entrants,past,!state)
    }
    for(const b of buttons('.mc-menu [data-tab]')){
      b.setAttribute('aria-pressed',String(b.dataset.tab===tab))
      b.disabled=!!busy
    }
    for(const b of buttons('.mc-track [data-horse]')){
      const i=Number(b.dataset.horse)
      b.disabled=!!busy||!!sealed()
      b.setAttribute('aria-pressed',String(i===(sealed()?plain?.ticket?.horse:horse)))
    }
    if(slots)showReels(animate)
    const ready=(derby||slots||table)&&(!service||!!service.address&&!!state&&!selected()&&!spinPending()&&(table||action!=='decrypt')&&action!=='topUp')
    $('.mc-choices').hidden=!ready
    const next=$('.mc-next')
    next.hidden=!!busy||!sealed()||!!(derby&&ended())||!(derby||slots)
    next.innerHTML=derby?icon(Diamond)+'Play slots while you wait':icon(Ticket)+(ended()?'Your Derby ticket is ready to settle':'View Derby ticket')
    for(const b of buttons('.mc-choices [data-mc-stake]')){
      const n=Number(b.dataset.mcStake)
      b.disabled=!!busy||!!plain&&n>plain.balance
      b.setAttribute('aria-pressed',String(n===stake))
    }
    const untouched=state&&!canView()
    if(service&&!local())api.balance?.(plain?.balance??(untouched?10000:null))
    $('.mc-balance').textContent=plain?money(plain.balance):untouched?'10,000':'••••••'
    reveal.hidden=!canView()
    reveal.innerHTML=plain?icon(EyeOff)+'Hide':icon(Eye)+(local()?'Show':'Decrypt')
    reveal.disabled=!!busy
    if(!service||untouched){
      $('.mc-account span').innerHTML=icon(Coins)+(untouched?'Opening chips':'10,000 starting chips')
      if(!service)$('.mc-balance').textContent='Private vault'
    }else $('.mc-account span').innerHTML=icon(Coins)+(local()?'Local chips':'Private chips')
    const practice=$('.mc-actions [data-fn="practice"]'), advance=$('.mc-actions [data-fn="advance"]')
    practice.hidden=!practiceAvailable()
    practice.disabled=!!busy
    $('.mc-actions [data-fn="signOut"]').hidden=!!busy||!api.canSignOut?.()||(!readOnly()&&(!!service||!error))
    advance.hidden=!local()||!state||!derby||!!(ended()&&sealed())
    advance.disabled=!!busy
    main.dataset.fn=action
    main.hidden=!label
    main.disabled=!action||!!busy
    main.innerHTML=busy?icon(LoaderCircle)+(busy==='connect'?'Connecting…':'Working…'):icon(mark)+label
    main.classList.toggle('mc-busy',!!busy)
    $('.mc-receipt [data-fn="read"]').disabled=!!busy
    display.className='mc-msg'+(error?' mc-error':'')
    display.textContent=message(action)
    receipt()
    for(const id of Object.keys(extras))renderExtra(id)
    lastClock=left
  }
  async function read(){
    const id=++readId
    const next=await service.read()
    if(destroyed||id!==readId)return
    const opening=!state
    if(state?.balance!==next.balance||state?.ticket?.settled!==next.ticket?.settled||
      state?.poker?.id!==next.poker?.id||state?.poker?.phase===1&&next.poker?.phase>=2||
      state?.poker?.phase<6&&next.poker?.phase>=6)plain=null
    state=next
    if(opening)plain=service.visibleView?.(next)??null
    clockOffset=next.timestamp&&(local()||Math.abs(next.timestamp*1000-Date.now())>30000)?next.timestamp*1000-Date.now():0
    if(!next.timestamp&&Math.floor(Date.now()/180000)!==next.round)clockOffset=next.round*180000-Date.now()
    lastTried=Date.now()
  }
  async function run(action){
    if(busy||!action||destroyed)return
    if(action==='replay'){
      if(!canReplay())return
      try{await api.replay({winner:plain.winner,round:state.latest,practice:local(),horse:plain.ticket?.horse})}
      catch{error='The replay could not start. Please try again.';update()}
      return
    }
    if(action==='proof'){saveProof();return}
    if(action==='enable'){
      if(needsApproval()&&!consent.open)consent.showModal()
      return
    }
    if(action==='cancelSession'){consent.close();return}
    if(action==='begin'){
      if(!consent.open||!needsApproval())return
      consent.close()
      try{service.beginSession();error='';note=''}
      catch(e){error=e.message}
      update()
      return
    }
    if(action==='endSession'){
      service.endSession()
      error='';note='';plain=null
      update()
      return
    }
    readId++
    error='';note=''
    if(action==='review'){reviewed=true;update();return}
    if(action==='decrypt'&&plain){service.hide?.();plain=null;update();return}
    busy=action
    update()
    let animate=false,confirmed=false
    try{
      switch(action){
        case 'practice':{
          if(typeof api.practice!=='function'||service)return
          setStatus('Starting the local simulation…')
          const connection=await api.practice(setStatus)
          if(destroyed)return
          if(!connection?.practice)throw Error('The local simulation could not start.')
          service=connection
          break
        }
        case 'advance':{
          if(!service?.practice)return
          setStatus('Advancing the local round…')
          await service.advance()
          break
        }
        case 'signOut':{
          if(service&&!readOnly()||!api.canSignOut?.())return
          setStatus('Signing out of Privy…')
          service=null;plain=null;state=null;tx=''
          await api.signOut()
          note='Signed out. Connect again to choose a login method.'
          return
        }
        case 'connect':{
          setStatus('Connect a wallet to play on Sepolia.')
          const session=await api.connect(setStatus)
          if(destroyed||!session)return
          setStatus('Checking your Sepolia wallet…')
          service=await api.chain(session,setStatus)
          if(!service?.address)return
          break
        }
        case 'deploy':{
          setStatus('Review the contract deployment in your wallet.')
          const result=await service.deploy()
          if(txLink(result))tx=result
          reviewed=false
          if(!service.address)throw Error('Connect again to load the new contract.')
          break
        }
        case 'watch':
        case 'decrypt':{
          setStatus(local()?'Showing local results…':'Decrypting your private records…')
          plain=await service.decrypt(state)
          if(destroyed)return
          if(action==='watch'&&canReplay()){
            await api.replay({winner:plain.winner,round:state.latest,practice:local(),horse:plain.ticket.horse})
            if(destroyed)return
          }
          if(plain?.spin){prevReveal=state.spin.a;animate=tab==='slots'}
          if(completed())prevTicket=state.ticket.payout
          if(plain?.balance<stake)stake=10
          if(tab==='derby'&&completed()&&plain.ticket.payout)api.sound?.('bell')
          return
        }
        case 'read':break
        default:{
          if(!state||!service?.address||!canPlay())return
          if(action==='enter'&&(full()||setClock()<buffer()))return
          tx=''
          setStatus(local()?'Running the local contract…':['spin','enter'].includes(action)||action.startsWith('quick')?'Encrypting on this device…':service.sponsored?'Submitting your play…':'Review the transaction in your wallet.')
          let hash
          if(action==='enter')hash=await service.enter(state.round,horse,stake)
          else if(action==='spin')hash=await service.spin(stake)
          else if(action==='settle')hash=await service.settle(state.latest)
          else if(action==='topUp')hash=await service.topUp()
          else if(action==='pokerJoin')hash=await service.pokerJoin()
          else if(/^pokerMove[0-3]$/.test(action))hash=await service.pokerMove(state.poker.id,Number(action.at(-1)))
          else if(action==='pokerTimeout')hash=await service.pokerTimeout(state.poker.id)
          else if(/^quick[0-3][01]$/.test(action))hash=await service.quick(Number(action[5]),Number(action[6]),stake)
          else return
          if(destroyed)return
          confirmed=true;tx=hash
          if(service.sponsored&&service.lastReceipt?.()?.paymaster===false){
            error='Direct transaction confirmed. No paymaster detected. Session stopped. Check Gas receipt before playing again.'
          }
          // A check or bet moves the clock without changing either card.
          // Keep a card the player chose to view until the receipt changes.
          if(!action.startsWith('pokerMove')){plain=null;state=null}
          api.sound?.('jump')
          if(action==='topUp')note=local()?'Refill complete. Show your new balance.':'Refill confirmed. Decrypt to check your balance.'
        }
      }
      if(!destroyed){setStatus(local()?'Reading local results…':'Reading your encrypted records…');await read()}
    }catch(e){
      if(txLink(e?.transactionHash))tx=e.transactionHash
      if(confirmed){plain=null;state=null}
      const raw=String(e?.shortMessage||e?.message||'Try again.').slice(0,185)
      error=confirmed?'Transaction confirmed. Refresh to load your records.':
        /user rejected|user denied|reject.*request|cancelled/i.test(raw)?'Request canceled.':raw
    }finally{
      busy=''
      update(animate)
    }
  }
  let reading=false
  function tick(){
    if(destroyed||document.hidden||busy||!state)return
    if(lastSession!==sessionText(service?.sessionInfo?.()))update()
    const prev=lastClock
    const left=setClock()
    if(prev>=buffer()&&left<buffer())update()
    lastClock=left
    const active=tab==='poker'&&state.poker?.phase>=1&&state.poker.phase<6
    if(active&&pokerSecond!==Math.floor(now()/1000))renderExtra('poker')
    const watch=active||tab==='derby'
    const rate=active&&local()?2000:left<=0?5000:8000
    if(!watch&&left>0||reading||Date.now()-lastTried<rate)return
    lastTried=Date.now();reading=true
    const old=state
    read().then(()=>{
      if(!busy&&state&&(active||old.round!==state.round||old.entrants!==state.entrants||
          old.balance!==state.balance||old.ticket?.settled!==state.ticket?.settled))update()
    }).catch(()=>{
      if(!busy&&left<=0){error=local()?'Waiting for a local block. Try refreshing.':'Waiting for the latest Sepolia block. Try refreshing.';update()}
    }).finally(()=>reading=false)
  }
  function click(e){
    const b=e.target.closest?.('button')
    if(!b||b.disabled||busy||b.closest('[data-proof-action]'))return
    if(b.dataset.fn){run(b.dataset.fn);return}
    if(!b.matches('.mc-next,.mc-menu [data-tab],.mc-track [data-horse],.mc-choices [data-mc-stake]'))return
    error='';note=''
    const previous=tab
    if(b=== $('.mc-next'))tab=tab==='slots'?'derby':'slots'
    else if(b.dataset.tab)tab=b.dataset.tab
    if(previous!==tab){root.scrollTop=0;$('.mc-tiers').open=false}
    if(b.dataset.horse)horse=Number(b.dataset.horse)
    if(b.dataset.mcStake)stake=Number(b.dataset.mcStake)
    api.sound?.('step')
    update()
  }
  root.addEventListener('click',click)
  update()
  if(api.resumeLogin)run('connect')
  timer=setInterval(tick,500)
  return {destroy(){destroyed=true;clearInterval(timer);root.removeEventListener('click',click);root.replaceChildren()}}
}
