// Loaded only on demand. Privy owns login, wallet creation and key management.
// No app secret or signing material enters this bridge.
import React, {useEffect} from 'react'
import {createRoot} from 'react-dom/client'
import {PrivyProvider, usePrivy, useWallets, useLogin, useCreateWallet, useModalStatus, useSendTransaction, useUser, useConnectWallet, useSignMessage, useSignTypedData} from '@privy-io/react-auth'
import {sepolia} from 'viem/chains'
import {decodeFunctionData,encodeFunctionData,hexToString} from 'viem/utils'

const appId=(typeof __PRIVY_APP_ID__!=='undefined'&&__PRIVY_APP_ID__) || 'cmxlobqwz000g0hjjm77o1pr7'
const game=typeof __PRIVY_GAME__==='undefined'?null:__PRIVY_GAME__
const sponsorship=Boolean(typeof __PRIVY_SPONSOR__!=='undefined'&&__PRIVY_SPONSOR__&&game)
const config={
  // Privy's dashboard chooses the active methods. Google appears as soon as
  // the app owner enables that provider, without a client rebuild.
  appearance:{
    theme:'#1b1735',accentColor:'#ffd788',landingHeader:'Enter Mirage Bay',
    loginMessage:'Sign in by email to create or recover your Sepolia wallet, or connect a wallet.',
    walletChainType:'ethereum-only',walletList:['detected_wallets','metamask','wallet_connect'],
    logo:<svg viewBox="0 0 96 96" aria-label="Mirage Bay"><defs>
      <linearGradient id="mbprivygold" x1="0" x2="0" y1="0" y2="1">
        <stop stopColor="#ffdf85"/><stop offset="1" stopColor="#ff7096"/>
      </linearGradient></defs>
      <circle fill="url(#mbprivygold)" cx="48" cy="48" r="42"/>
      <path d="M48 16 70 47 48 78 26 47zm0 9L34 47l14 21 14-21z" fill="#201a37" fillRule="evenodd"/>
      <path d="M8 57h80M9 65h78M13 74h70M22 82h52" stroke="#201a37" strokeWidth="3"/>
    </svg>
  },
  defaultChain:sepolia,supportedChains:[sepolia],
  // Keep the account session when the wallet service is slow. This bridge
  // checks linked accounts after authentication and calls createWallet once.
  embeddedWallets:{ethereum:{createOnLogin:'off'},solana:{createOnLogin:'off'},showWalletUIs:true}
}
const same=(a,b)=>!!a&&!!b&&a.toLowerCase()===b.toLowerCase()
const embedded=w=>w.walletClientType==='privy'||w.walletClientType==='privy-v2'
let current, pending, root, session=0, sending=false, pass

// Privy's native sponsorship sends from the player's embedded Ethereum
// address. A relayer EOA would invalidate the input proof bound to that player.
const sponsorWallet=address=>sponsorship&&current?.authenticated&&
  current.user?.linkedAccounts.find(w=>w.type==='wallet'&&w.chainType==='ethereum'&&
    same(w.address,address)&&embedded(w)&&w.id&&w.recoveryMethod==='privy-v2'&&w.userCanSign!==false)
const actions={enter:'Enter Midnight Derby',settle:'Settle your ticket',spin:'Spin the reels',
  topUp:'Refill private test chips',pokerJoin:'Join a poker hand',pokerMove:'Play your poker turn',
  pokerTimeout:'Close a poker hand',quick:'Play a private game'}
function gameAction(address,{to,data,...extra}){
  if(!game||typeof to!=='string'||!same(to,game.address)||Object.keys(extra).length||
    typeof data!=='string'||data.length>16384||!/^0x[0-9a-f]{8}(?:[0-9a-f]{64})*$/i.test(data)){
    throw Error('Only a Mirage Cup game action is allowed.')
  }
  const {abi}=game
  try{
    const {functionName,args}=decodeFunctionData({abi,data})
    if(!Object.hasOwn(actions,functionName)||
       encodeFunctionData({abi,functionName,args}).toLowerCase()!==data.toLowerCase())throw Error()
    if(functionName==='settle'&&!same(address,args[1]))throw Error()
    if(functionName==='quick'&&args[0]>3||functionName==='pokerMove'&&args[1]>3)throw Error()
    if(['enter','spin','quick'].includes(functionName)&&args.at(-1)==='0x')throw Error()
    return {name:actions[functionName],data}
  }catch{throw Error('This action is outside the Mirage Cup contract rules.')}
}
function gamePlay(address,provider,walletId){
  const issued=session,owner=current.user.id,sponsor=Boolean(walletId)
  const eligible=()=>issued===session&&current?.ready&&current.authenticated&&current.user?.id===owner&&
    (!sponsor||sponsorWallet(address)?.id===walletId)
  const requireOwner=()=>{
    if(!eligible())throw Error('Reconnect your embedded wallet on Sepolia before playing.')
  }
  // Only the lounge's explicit approval starts this in-memory session. No
  // delegation or key is persisted. Privy's gas policy remains authoritative.
  function end(){
    if(pass?.submit===submit)pass=undefined
  }
  function info(){
    if(pass?.submit===submit){
      if(eligible()&&Date.now()<pass.expires&&pass.remaining>0)
        return {active:true,remaining:pass.remaining,expires:pass.expires}
      end()
    }
    return {active:false,remaining:0,expires:0}
  }
  function begin(){
    if(sending)throw Error('Finish the current wallet request first.')
    requireOwner()
    if(!info().active)pass={submit,eligible,remaining:20,expires:Date.now()+30*60*1000}
    return info()
  }
  async function submit(request){
    if(sending)throw Error('Finish the current wallet request first.')
    sending=true
    try{
      requireOwner()
      const approval=pass
      if(sponsor&&!info().active)throw Error('Approve a sponsored play session before playing.')
      const {name,data}=gameAction(address,request||{})
      const [chain,accounts]=await Promise.all([
        provider.request({method:'eth_chainId'}),provider.request({method:'eth_accounts'})
      ])
      requireOwner()
      if(!same(accounts?.[0],address)||Number(chain)!==sepolia.id)
        throw Error('Reconnect your embedded wallet on Sepolia before playing.')
      if(sponsor){
        if(pass!==approval||!info().active)throw Error('Sponsored play session ended. Approve a new session.')
        approval.remaining--
      }
      let response
      try{
        response=await current.sendTransaction(
          {chainId:sepolia.id,from:address,to:game.address,data,value:0n},
          {address,sponsor,uiOptions:sponsor?{showWalletUIs:false}:{showWalletUIs:true,isCancellable:true,
            description:name+' using Sepolia test ETH for gas.',buttonText:'Confirm game action'}}
        )
      }catch(e){
        const reason=String(e?.message||'')
        if(e?.code===4001||e?.code==='ACTION_REJECTED'||/cancel|user.{0,25}(reject|denied)|(reject|denied).{0,25}user/i.test(reason))
          throw Object.assign(Error('Wallet request cancelled.'),{code:4001})
        // A failed response might still follow a successful broadcast. Never
        // send it a second time or silently try a user-paid transaction.
        if(!sponsor&&/insufficient funds|exceeds balance/i.test(reason))throw Error('You need Sepolia test ETH for transaction gas.')
        if(sponsor)throw Error('Sponsored action unconfirmed. Session closed. Check wallet activity and gas sponsorship before retrying.')
        throw Error('Game action unconfirmed. Check the game and wallet activity before retrying.')
      }
      if(!/^0x[0-9a-f]{64}$/i.test(response?.hash||''))throw Error('Missing transaction hash. Check wallet activity before retrying.')
      return response.hash
    }catch(e){
      end()
      throw e
    }finally{sending=false}
  }
  return sponsor?Object.assign(submit,{begin,end,info}):submit
}
function playPair(pair,isEmbedded){
  pair.requiresSponsor=sponsorship
  const wallet=isEmbedded&&sponsorWallet(pair.address)
  if(wallet)pair.sponsor=gamePlay(pair.address,pair.provider,wallet.id)
  else if(!sponsorship&&pair.native)pair.native.play=gamePlay(pair.address,pair.provider)
  return pair
}
// The embedded wallet can be linked before useWallets finishes discovering
// browser extensions. Privy's native hooks can request its signatures directly.
const ethereumOf=user=>(user?.linkedAccounts||[]).filter(a=>a.type==='wallet'&&a.chainType==='ethereum')
function nativePair(address){
  const issued=session,owner=current.user.id
  function requireOwner(){
    if(session!==issued||!current?.authenticated||current.user?.id!==owner||
       !ethereumOf(current.user).some(w=>embedded(w)&&w.userCanSign!==false&&same(w.address,address)))
      throw Error('Reconnect your Privy wallet.')
  }
  const options={address,uiOptions:{showWalletUIs:true,isCancellable:true}}
  const provider={async request({method,params=[]}){
    requireOwner()
    if(method==='eth_accounts')return [address]
    if(method==='eth_chainId')return '0x'+sepolia.id.toString(16)
    if(method!=='personal_sign'||!same(params[1],address))throw Error('Unsupported wallet request.')
    const message=hexToString(params[0])
    if(!message.startsWith('Sign in to Mirage Bay at '+location.origin+'\nThis connects your player profile. No transaction or token approval.\nNonce ')||
       !/\nNonce [a-f0-9]{36}$/.test(message))throw Error('The sign-in request does not match this site.')
    const {signature}=await current.signMessage({message},options)
    requireOwner()
    return signature
  }}
  const native={
    async signTypedData(domain,types,message){
      requireOwner()
      if(domain.name!=='Decryption'||Number(domain.chainId)!==sepolia.id||
         message.contractAddresses?.length!==1||!same(message.contractAddresses[0],game.address)||
         Number(message.durationDays)!==1||!types.UserDecryptRequestVerification)
        throw Error('Unexpected Zama viewing request.')
      const {signature}=await current.signTypedData({domain,types,primaryType:'UserDecryptRequestVerification',message},options)
      requireOwner()
      return signature
    }
  }
  return playPair({address,provider,native},true)
}
function cleanup(job){
  if(job!==pending)return false
  clearTimeout(job.timeout)
  clearTimeout(job.slow)
  clearTimeout(job.dismiss)
  clearTimeout(job.refresh)
  clearTimeout(job.connector)
  pending=undefined
  return true
}
function fail(job,reason,code){
  if(!job||!cleanup(job))return
  job.reject(Object.assign(new Error(reason),code?{code}:{}))
}
function deadline(job,ms,text){
  clearTimeout(job.timeout)
  job.timeout=setTimeout(()=>fail(job,text),ms)
}
// On a fresh or walletless account Privy 3.53.1 reports wallets.ready only
// after its secure frame has responded. The login modal itself can be ready
// much earlier. Never start an email flow bound to a missing wallet frame.
let frameReplied=false,policyBlocked=false,isolated=window.crossOriginIsolated===true
const frameUrl='https://auth.privy.io/apps/'+appId+'/embedded-wallets'
const walletWindow=()=>document.querySelector('iframe[src^="'+frameUrl+'"]')?.contentWindow
async function checkPagePolicy(){
  // A host can require cross-origin opt-in even without a matching opener
  // policy. Inspect only this page's policy, without any callback parameters.
  if(isolated||typeof fetch!=='function')return
  try{
    const page=await fetch('/',{method:'HEAD',cache:'no-store',redirect:'error',
      referrerPolicy:'no-referrer',signal:AbortSignal.timeout(4000)})
    if(page.ok&&/^(require-corp|credentialless)\b/i.test(page.headers.get('Cross-Origin-Embedder-Policy')||''))isolated=true
  }catch{/* Defer to Privy's readiness signal. */}
}
function walletIssue(job){
  if(!job||pending!==job)return
  if(policyBlocked)return fail(job,'This page blocked the secure Privy wallet window.','MB-POLICY')
  if(!current?.ready)return fail(job,'Privy did not finish loading.','MB-LOAD')
  if(frameReplied)return fail(job,'Privy responded, but wallet setup is still waiting.','MB-SDK')
  if(!walletWindow())return fail(job,'Privy’s wallet window is missing.','MB-WINDOW')
  if(isolated)return fail(job,'The wallet window did not respond on this isolated page.','MB-ISOLATED')
  if(job.unreachable)return fail(job,'This browser could not reach the Privy wallet service.','MB-REACH')
  return fail(job,'The secure Privy wallet window did not respond.','MB-FRAME')
}
async function slowFrame(job){
  if(pending!==job||!job.checking||current?.readyWallets)return
  if(policyBlocked||isolated)return walletIssue(job)
  job.status('Privy is taking longer to connect. Keep this tab open while the secure window retries…')
  if(frameReplied||typeof fetch!=='function')return
  // A credentialless HEAD to the public frame endpoint can identify a
  // network failure. An opaque response is never accepted as wallet readiness.
  try{
    await fetch(frameUrl,{method:'HEAD',credentials:'omit',mode:'no-cors',
      referrerPolicy:'no-referrer',cache:'no-store',signal:AbortSignal.timeout(8000)})
  }catch{
    if(pending!==job||!job.checking||current?.readyWallets||frameReplied)return
    job.unreachable=true
    job.status('The connection check to auth.privy.io failed. Privy is still retrying. Check your network or try a mobile hotspot.')
  }
}
function waitForWalletFrame(job){
  if(current.readyWallets){
    clearTimeout(job.slow)
    job.checking=false
    return false
  }
  if(!job.checking){
    job.checking=true
    job.status('Checking the secure Privy wallet connection…')
    clearTimeout(job.timeout)
    // Privy 3.53 retries its handshake for ~40 seconds after the frame
    // loads. A slow script download precedes that window on a new profile.
    job.slow=setTimeout(()=>slowFrame(job),10000)
    job.timeout=setTimeout(()=>walletIssue(job),55000)
  }
  return true
}
function authError(code,fallback){
  if(/exited|closed|cancel/i.test(String(code)))return 'Sign-in cancelled.'
  return ({
    session_storage_unavailable:'Allow site storage or open Mirage Bay in your regular browser.',
    allowlist_rejected:'Privy has restricted sign-in for this account.',
    too_many_requests:'Too many sign-in attempts. Please wait before trying again.',
    invalid_credentials:'Use the newest code from Privy and try again.',
    embedded_wallet_create_error:'Privy could not set up your wallet. Open this link in a regular browser and reconnect.',
    unknown_embedded_wallet_error:'Privy could not open your wallet. Allow site storage and reconnect.',
    client_request_timeout:'Privy timed out. Check your connection and retry.',
    disallowed_login_method:'This login method is disabled in Privy.'
  })[code]||fallback
}
function enterWalletStage(job,address){
  if(!job||job!==pending)return
  job.preferred=address
  job.stage='wallet'
  clearTimeout(job.dismiss)
  deadline(job,15000,'Privy could not open your wallet. Try signing in again in a regular browser.')
  job.status('Opening your Sepolia wallet…')
  proceed()
}
function useLinkedAccount(job,address){
  if(pending!==job)return
  const matching=ethereumOf(current.user).find(w=>embedded(w)&&w.userCanSign!==false&&same(w.address,address))
  if(!matching||!current.authenticated||current.user.id!==job.owner)
    return fail(job,'Your Privy account changed. Please reconnect.')
  const pair=nativePair(address)
  if(cleanup(job))job.resolve(pair)
}
async function refreshAccount(job){
  if(pending!==job||job.stage!=='wallet')return
  job.stage='refreshing'
  job.status('Checking your linked wallet with Privy…')
  try{
    const user=await current.refreshUser()
    if(job!==pending)return
    if(!user||user.id!==current.user?.id)return fail(job,'Your Privy account changed. Please reconnect.')
    job.refreshed=true
    job.stage='wallet'
    // Wait for the matching React state before using a newly linked wallet.
    if(ethereumOf(user).length)job.hasLinked=true
    proceed()
  }catch{fail(job,'Privy could not refresh this session. Please sign in again.')}
}
async function proceed(){
  const job=pending
  if(!job||!current?.ready)return
  const {login,authenticated,user,wallets,createWallet,isOpen,connectWallet}=current
  try {
    if(job.stage==='starting'){
      if((job.checkOnly||!authenticated||!ethereumOf(user).length)&&waitForWalletFrame(job))return
      job.checking=false
      if(job.checkOnly){
        if(cleanup(job))job.resolve()
        return
      }
      if(!authenticated){
        job.stage='login'
        deadline(job,300000,'Sign-in timed out. Try again.')
        job.status('Finish signing in with Privy…')
        login()
      }else enterWalletStage(job)
      return
    }
    if(job.stage==='login'){
      if(isOpen||authenticated){
        if(isOpen)job.shown=true
        clearTimeout(job.dismiss)
        job.dismiss=undefined
        if(authenticated)job.status('Privy is finishing wallet setup…')
      }else if(job.shown&&!job.dismiss){
        job.dismiss=setTimeout(()=>{
          if(job===pending&&job.stage==='login'&&!current.authenticated&&!current.isOpen)
            fail(job,'Sign-in cancelled.')
        },2400)
      }
      return
    }
    if(job.stage!=='wallet'||!authenticated||!user||isOpen)return
    if(job.owner&&job.owner!==user.id)return fail(job,'Your Privy account changed. Please reconnect.')
    job.owner=user.id
    const ethereum=ethereumOf(user)
    const linked=wallets.filter(w=>ethereum.some(a=>same(a.address,w.address)))
    const selected=job.preferred?ethereum.find(a=>same(a.address,job.preferred)):
      ethereum.find(a=>embedded(a)&&a.userCanSign!==false)
    const wallet=selected?linked.find(w=>same(w.address,selected.address)):
      !job.preferred&&linked.find(w=>!embedded(w))
    const direct=game&&selected&&embedded(selected)&&selected.userCanSign!==false
    if(selected&&embedded(selected)&&selected.userCanSign===false)
      return fail(job,'No signable wallet is available for this Privy account.')
    if(wallet){
      job.stage='provider'
      // Only wallet discovery can time out into the native SDK. Never retry
      // a user signature or a payment through a second path.
      if(direct)job.connector=setTimeout(()=>useLinkedAccount(job,selected.address),3500)
      if(wallet.chainId!=='eip155:'+sepolia.id)await wallet.switchChain(sepolia.id)
      if(job!==pending)return
      const provider=await wallet.getEthereumProvider()
      if(job!==pending)return
      if(!current?.authenticated||current.user?.id!==job.owner||
          !ethereumOf(current.user).some(a=>same(a.address,wallet.address)))
        return fail(job,'Your Privy account changed. Please reconnect.')
      if(cleanup(job)){
        job.resolve(playPair({address:wallet.address,provider},embedded(wallet)))
      }
      return
    }
    if(direct)return useLinkedAccount(job,selected.address)
    if(!job.refreshed){
      // Give an in-flight connector a moment to populate, then refresh the
      // existing account before ever asking Privy to make a wallet.
      if(!job.refresh)job.refresh=setTimeout(()=>refreshAccount(job),800)
      return
    }
    if(!ethereum.length){
      if(job.hasLinked||job.created||job.preferred)return
      // The session may have changed since the anonymous readiness check.
      if(waitForWalletFrame(job))return
      job.created=true
      job.stage='creating'
      job.status('Setting up your first Ethereum wallet…')
      clearTimeout(job.timeout)
      job.timeout=setTimeout(()=>fail(job,'Wallet setup is taking longer than expected.','MB-CREATE'),60000)
      try{
        const made=await createWallet()
        job.refreshed=false
        job.refresh=undefined
        enterWalletStage(job,made.address)
      }catch(e){
        if(job!==pending) return
        if((e?.privyErrorCode||e?.code)==='embedded_wallet_already_exists'){
          job.hasLinked=true
          job.stage='wallet'
          return refreshAccount(job)
        }
        throw e
      }
      return
    }
    if(job.preferred&&!selected)return
    if(!ethereum.some(a=>!embedded(a)))return fail(job,'No signable wallet is available for this Privy account.')
    if(job.reconnected)return
    job.stage='external'
    deadline(job,120000,'Reconnect the wallet linked to this account.')
    job.status('Reconnect your existing Ethereum wallet in Privy…')
    connectWallet({walletChainType:'ethereum-only'})
  }catch(e){
    const code=e?.privyErrorCode||e?.code
    const creation=job.stage==='creating'
    fail(job,authError(code,creation?'Privy could not finish wallet setup.':
      'Could not open your Ethereum wallet on Sepolia. Reconnect and try again.'),
      creation&&!/exited|closed|cancel|denied|4001/i.test(String(code))?'MB-CREATE':undefined)
  }
}
function Bridge(){
  const {ready,authenticated,user,logout}=usePrivy()
  const {wallets,ready:readyWallets}=useWallets()
  const {isOpen}=useModalStatus()
  const {createWallet}=useCreateWallet()
  const {refreshUser}=useUser()
  const {signMessage}=useSignMessage()
  const {signTypedData}=useSignTypedData()
  const {connectWallet}=useConnectWallet({
    onSuccess({wallet}){
      const job=pending
      if(job?.stage!=='external')return
      if(!ethereumOf(current.user).some(a=>same(a.address,wallet.address))||
         (job.preferred&&!same(job.preferred,wallet.address)))return fail(job,'Choose the wallet linked to this account.')
      job.reconnected=true
      enterWalletStage(job,wallet.address)
    },
    onError(code){
      if(pending?.stage==='external')fail(pending,authError(code,'Reconnect your linked Ethereum wallet.'))
    }
  })
  const {sendTransaction}=useSendTransaction()
  const {login}=useLogin({
    onComplete({loginAccount}){
      if(pending?.stage==='login')enterWalletStage(pending,loginAccount?.type==='wallet'?loginAccount.address:null)
    },
    onError(code){
      if(pending?.stage==='login')fail(pending,authError(code,'Privy sign-in failed. Please try again.'))
    }
  })
  useEffect(()=>{
    current={ready,authenticated,user,logout,wallets,readyWallets,isOpen,createWallet,login,sendTransaction,signMessage,signTypedData,refreshUser,connectWallet}
    if(pass&&!pass.eligible())pass=undefined
    proceed()
  })
  return <style>{`
    #privy-modal-content svg[aria-label="Mirage Bay"]{width:58px;height:58px}
    #protected-by-privy svg{width:150px;height:13px}
    #privy-modal-content input{user-select:text}
  `}</style>
}
function setup(){
  if(root)return
  // Restoring a cached tab must not restore the player's approval.
  window.addEventListener?.('pagehide',()=>{pass=undefined})
  // Only categorize a timeout. The public SDK remains the sole readiness
  // gate. Never store messages, account data, identifiers or callback URLs.
  window.addEventListener?.('message',e=>{
    if(e.origin==='https://auth.privy.io'&&e.data?.event==='privy:iframe:ready'&&
       e.source&&e.source===walletWindow())
      frameReplied=true
  })
  document.addEventListener?.('securitypolicyviolation',e=>{
    if(e.disposition==='enforce'&&e.effectiveDirective==='frame-src'&&/^https:\/\/auth\.privy\.io(\/|$)/.test(e.blockedURI)){
      policyBlocked=true
      if(pending?.checking)walletIssue(pending)
    }
  })
  const container=document.createElement('div')
  container.id='bay-privy'
  document.body.append(container)
  root=createRoot(container,{onUncaughtError(){fail(pending,'Unable to start Privy. Please refresh.') }})
  root.render(<PrivyProvider appId={appId} config={config}><Bridge/></PrivyProvider>)
}
function start(status,checkOnly){
  if(pending)return pending.checkOnly===checkOnly?pending.promise:Promise.reject(Error('A wallet request is already open.'))
  const job={stage:'starting',status,checkOnly}
  job.promise=new Promise((resolve,reject)=>Object.assign(job,{resolve,reject}))
  pending=job
  checkPagePolicy()
  job.timeout=setTimeout(()=>walletIssue(job),45000)
  try{setup();proceed()}catch{fail(job,'Privy is unavailable. Please refresh.')}
  return job.promise
}
const connect=(status=()=>{})=>start(status,false)
const check=(status=()=>{})=>start(status,true)
function cancelWait(){
  if(pending?.stage!=='starting')return false
  fail(pending,'Wallet connection cancelled.')
  return true
}
async function logout(){
  session++
  pass=undefined
  fail(pending,'Signed out.')
  if(current?.ready)await current.logout()
}
window.bayAuth={connect,check,cancelWait,logout,isLoggedIn:()=>Boolean(current?.authenticated)}
