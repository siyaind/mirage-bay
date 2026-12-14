import {examples} from './examples.js'
import {receiptChecks} from './result-check.js'

export function proofPanel({state,plain,tx}){
 const checks=receiptChecks(state,plain)
 const current=/^0x[0-9a-f]{64}$/i.test(tx||'')
 return `<div class="vc-switch" role="group" aria-label="Proof options">
    <button data-proof-action="race" aria-pressed="true">Derby</button>
    <button data-proof-action="audit" aria-pressed="false">More games</button>
    <button data-proof-action="gas" aria-pressed="false">Gas receipt</button>
   </div>
   <section data-inspect class="vc-inspect" hidden>
    <div class="vc-turn"><b data-inspect-head></b></div>
    <p class="vc-hint" data-inspect-hint></p>
    <div class="vc-verify">
     <select aria-label="Game to check" data-inspect-game>${Object.keys(examples).map(name=>`<option>${name}</option>`).join('')}</select>
     <input aria-label="Sepolia transaction hash" data-inspect-hash placeholder="0x… transaction hash" value="${current?tx:''}" maxlength="66" autocomplete="off" spellcheck="false">
     <button class="vc-btn vc-bright" data-proof-action="check">Check</button>
    </div>
    <div role="status" class="vc-verification" data-inspect-result hidden></div>
    <a class="vc-export" data-explorer target="_blank" rel="noopener noreferrer" hidden>View transaction on Etherscan ↗</a>
    <p class="vc-foot" data-inspect-limit></p>
   </section>
   <div data-mine hidden>
    ${checks.length?`<h4>Your latest private checks</h4>${checks.map(c=>`<p class="${c.valid?'vc-good':'vc-bad'}">${c.name} · ${c.label} ${c.valid?'matches':'mismatch'}</p>`).join('')}
     <p class="vc-foot">Checked here after decryption. Poker checks your seat’s result and payout without reading your opponent’s card.</p>`:
      state?.balance&&!plain?`<button class="vc-btn" data-fn="decrypt">Reveal my receipts for a local check</button>`:''}
   </div>`
}

export function enablePanel(host){
 const find=s=>host.querySelector(s)
 const pages=[...host.querySelectorAll('.vc-switch button')]
 const game=find('[data-inspect-game]'),input=find('[data-inspect-hash]')
 const result=find('[data-inspect-result]'),link=find('[data-explorer]')
 const button=find('[data-proof-action="check"]')
 let gas=false,revision=0
 function clear(){
   revision++
   result.hidden=link.hidden=true
   button.disabled=false
   result.textContent=''
   link.removeAttribute('href')
 }
 function select(tab){
   clear()
   const race=tab==='race'
   gas=tab==='gas'
   for(const b of pages)b.setAttribute('aria-pressed',String(b.dataset.proofAction===tab))
   find('[data-race]').hidden=!race
   find('[data-race-foot]').hidden=!race
   find('[data-inspect]').hidden=race
   find('[data-mine]').hidden=gas||race
   game.hidden=gas
   input.hidden=!gas
   find('[data-inspect-head]').textContent=gas?'Who paid the network fee?':'Trace an encrypted result'
   find('[data-inspect-hint]').textContent=gas?'Paste a Mirage Bay transaction hash to trace the play and check its gas payment. Your latest play appears here automatically.':'Pick a real Sepolia example. Check the game code, Zama draws and encrypted result without signing in.'
   find('[data-inspect-limit]').textContent=gas?'A paymaster confirms sponsorship. Direct transactions use the sender’s gas. This check is free.':'Confidential results stay sealed. For outputs already made public, we also check the Zama signature.'
 }
 for(const page of pages)page.onclick=()=>select(page.dataset.proofAction)
 game.onchange=input.oninput=clear
 button.onclick=async()=>{
   clear()
   const request=revision
   const expected=gas?null:game.value
   const hash=gas?input.value.trim():examples[expected]
   button.disabled=true
   result.hidden=false
   result.className='vc-verification'
   result.textContent='Reading the Sepolia block and checking the game call…'
   try{
     const path='/relay.js'
     const r=await (await import(path)).inspectPlay(hash,expected)
     if(request!==revision)return
     result.classList.add(gas&&!r.paymaster?'vc-paid':'vc-good')
     result.textContent=r.name+' · '+(gas?(r.paymaster?'Paymaster confirmed':'Direct transaction · sender paid gas'):'Encrypted execution verified')+' · Block '+r.block+'. '+r.description
     if(r.signed)result.textContent+=' Signed result · '+r.signed+'.'
     link.href='https://sepolia.etherscan.io/tx/'+r.hash
     link.hidden=false
   }catch(e){
     if(request!==revision)return
     result.classList.add('vc-bad')
     result.textContent=e.code?'Could not check the Sepolia receipt. Try again.':String(e.message).slice(0,145)
   }finally{if(request===revision)button.disabled=false}
 }
 select('race')
}
