import {proofPanel,enablePanel} from './proof-panel.js'
import {createElement,LockKeyhole,FileCheck2,ShieldCheck,Eye,ChevronDown,Download,Check,X,Upload} from 'lucide'
const icon=x=>createElement(x).outerHTML
const names=['Ruby Rush','Blue Comet','Gold Dust','Jade Moon']
const handle=h=>/^0x[a-f0-9]{64}$/i.test(h||'')
export function renderProof(host,{state:s,plain,service,busy,local,saveProof,tx}){
 const unlocked=s?.ticket?.settled&&plain?.verified&&Number.isInteger(plain.winner)
 const pending=s?.ticket&&!s.ticket.settled
 const poolCount=s?.pools?.filter(handle).length||0
 const race=s?.latest||s?.round
 const records=[
   ['Chip balance',s?.balance],['Horse',s?.ticket?.horse],['Stake',s?.ticket?.stake],
   ['Payout',s?.ticket?.payout],['Draw',s?.winner],['Poker rank',s?.poker?.card],
   ['Reel A',s?.spin?.a],['Table choice',s?.quick?.side],
   ...(s?.pools||[]).map((h,i)=>['Pool '+(i+1),h])
 ].filter(([,h])=>handle(h))
 const sample=!local&&!s?.ticket&&typeof __SEPOLIA_PROOF__!=='undefined'?__SEPOLIA_PROOF__:null
 const claim=unlocked?plain.winner:sample?.winnerIndex??0
 host.innerHTML=`<div class="vc-proof">
   <div class="vc-top"><strong>Proof Center</strong><span>${local?'Mock network':'Sepolia'}${race?' · #'+race:''}</span></div>
   <div class="vc-trust">
    <div>${icon(LockKeyhole)}<div><strong>${local?'Access control test':'Private to your wallet'}</strong><small>Horse, stake, payout, cards and balance</small></div></div>
    <div>${icon(ShieldCheck)}<div><strong>${poolCount?poolCount+' pool handles':'Pool totals'} · Contract only</strong><small>Only the contract can use the four sums.</small></div></div>
    <div>${icon(Eye)}<div><strong>Public after settlement</strong><small>The winning horse and its signed result</small></div></div>
   </div>
   ${local?'':proofPanel({state:s,plain,tx})}
   <div data-race>
   <section class="vc-verdict">
      <div class="vc-turn"><b>${icon(FileCheck2)} ${unlocked?(local?'Mock signatures checked':'KMS signatures checked') :sample?'Verify Sepolia race #'+sample.round:'Check a winner'}</b></div>
      <p class="vc-hint">${unlocked?`${names[claim]} won. Try another horse with the same proof to see if the contract accepts it.`:sample?'Check this race without a wallet. Try a different horse with the same signed proof.':pending?'The winner is sealed. Settle your Derby ticket after the clock runs out.':s?.ticket?.settled?'Reveal the winner to verify the signature against the stored draw.':'Enter Midnight Derby and settle your ticket to test a winning claim here.'}</p>
      ${unlocked||sample?`<div class="vc-verify"><select aria-label="Claimed winner" data-claim>${names.map((n,i)=>`<option value="${i}" ${i===claim?'selected':''}>#${i+1} ${n}</option>`).join('')}</select>
      <button class="vc-btn vc-bright" data-proof-action="verify" ${busy?'disabled':''}>Verify</button></div>
      <div role="status" class="vc-verification" hidden></div>
      ${local||sample?'':`<button class="vc-export" data-proof-action="download">${icon(Download)} Save public proof</button>`}`:
      s?.ticket?.settled?`<button class="vc-btn" data-fn="decrypt" ${busy?'disabled':''}>Verify and reveal</button>`:''}
   </section>
   ${local?'':`<button class="vc-export" data-proof-action="import" ${busy?'disabled':''}>${icon(Upload)} Check a saved Sepolia proof without signing in</button>
    <input type="file" accept=".json,application/json" data-proof-file hidden>
    <div role="status" class="vc-verification" data-import-report hidden></div>`}
   </div>
   ${records.length?`<details class="vc-handles"><summary>Inspect ${records.length} ciphertext handles ${icon(ChevronDown)}</summary>
      ${records.map(([k,h])=>`<div><b>${k}</b><code>${h}</code></div>`).join('')}
   </details>`:''}
   <p class="vc-foot" data-race-foot>${local?'Hardhat uses test keys. Local inputs are visible to the simulator.':'This read-only check ties the winner to this round’s handle. It does not verify replay motion or disclose other tickets.'}</p>
 </div>`
 if(!local){
   enablePanel(host)
   const input=host.querySelector('[data-proof-file]'),report=host.querySelector('[data-import-report]')
   const load=host.querySelector('[data-proof-action="import"]')
   load.onclick=()=>input.click()
   input.onchange=async()=>{
      const file=input.files?.[0]
      if(!file)return
      input.value=''
      report.hidden=false;report.className='vc-verification'
      load.disabled=true
      try{
        if(file.size>24000)throw Error('A public proof must be smaller than 24 KB.')
        const record=JSON.parse(await file.text())
        report.textContent='Checking contract code and signed result…'
        const path='/relay.js'
        const ok=await (await import(path)).verifyPublicRecord(record)
        report.classList.add(ok?'vc-good':'vc-bad')
        report.textContent=ok?'Verified · '+names[record.winnerIndex]+' won round '+record.round+'.':'Rejected · Claim does not match the signed draw.'
      }catch(e){
        report.classList.add('vc-bad')
        report.textContent=e instanceof SyntaxError?'Choose a Midnight Derby proof in JSON format.':String(e.message).slice(0,140)
      }finally{load.disabled=false}
   }
 }
 if(!unlocked&&!sample)return
 const picker=host.querySelector('[data-claim]'),verdict=host.querySelector('[data-race] .vc-verification')
 picker.onchange=()=>verdict.hidden=true
 const verify=host.querySelector('[data-proof-action="verify"]')
 verify.onclick=async e=>{
   e.stopPropagation()
   picker.disabled=verify.disabled=true
   verdict.hidden=false;verdict.textContent='Checking the signed draw…';verdict.className='vc-verification'
   const n=Number(picker.value)
   try{
     let valid
     if(sample){
       // Change the claim only. The signed proof and onchain handle stay fixed.
       const path='/relay.js'
       valid=await (await import(path)).verifyPublicRecord({...sample,winnerIndex:n,
          winnerName:names[n],abiEncodedClearValues:'0x'+n.toString(16).padStart(64,'0')})
     }else valid=await service.verify(race,n,plain.proof)
     verdict.classList.add(valid?'vc-good':'vc-bad')
     verdict.innerHTML=icon(valid?Check:X)+(valid?'Accepted · ':'Rejected · ')+names[n]+(valid?' matches the signed result.':' does not match the signed result.')
   }catch{
     verdict.textContent='The verification call failed. Try again.'
   }finally{picker.disabled=verify.disabled=false}
 }
 const download=host.querySelector('[data-proof-action="download"]')
 if(download)download.onclick=e=>{e.stopPropagation();saveProof()}
}
