// Exercise the browser bridge with isolated SDK and provider state.
// Nothing is signed or sent over the network.
import test from 'node:test'
import assert from 'node:assert/strict'
import vm from 'node:vm'
import {build} from 'esbuild'
import {parseAbi} from 'viem'
import * as utils from 'viem/utils'

const code=(await build({
  entryPoints:['client.jsx'],bundle:true,write:false,platform:'node',format:'cjs',packages:'external'
})).outputFiles[0].text
const wait=()=>new Promise(resolve=>setTimeout(resolve,10))

const cup='0x'+'1'.repeat(40)
const hash='0x'+'a'.repeat(64)
const abi=parseAbi([
  'function enter(uint256 round,bytes32 horse,bytes32 stake,bytes proof)',
  'function settle(uint256 round,address player)',
  'function spin(bytes32 stake,bytes proof)',
  'function topUp()',
  'function pokerJoin()',
  'function pokerMove(uint256 hand,uint8 move)',
  'function pokerTimeout(uint256 hand)',
  'function quick(uint8 game,bytes32 pick,bytes32 stake,bytes proof)'
])
function request(functionName,args=[]){
  return {to:cup,data:utils.encodeFunctionData({abi,functionName,args})}
}
function scenario({ready=true,present=true,linked=true,sponsored=false,tee=true,external=false,onCreate,
                   isolated=false,missingFrame=false,fetch,
                   send=async()=>({hash})}={}){
  const events=[]
  const transactions=[]
  const clock={now:1800000000000}
  const address='0x'+'f'.repeat(40)
  const chain={id:'0xaa36a7',accounts:[address]}
  const provider={request:async({method})=>{
    if(method==='eth_accounts')return chain.accounts
    if(method==='eth_chainId')return chain.id
    throw Error('Unexpected wallet method '+method)
  }}
  const wallet={
    type:'wallet',chainType:'ethereum',address,chainId:'eip155:1',walletClientType:external?'metamask':'privy',
    ...(tee?{id:'wallet-abc',recoveryMethod:'privy-v2'}:{}),
    switchChain:async id=>events.push('switch '+id),
    getEthereumProvider:async()=>{events.push('provider');return provider}
  }
  const auth={
    ready,authenticated:present,user:{id:'player-a',linkedAccounts:linked?[wallet]:[]},
    logout:async()=>{events.push('logout');auth.authenticated=false}
  }
  let bridge,loginHandlers,connectHandlers
  const modal={isOpen:false}
  const wallets={ready:true,wallets:[{...wallet,address:'0x'+'e'.repeat(40)},wallet]}
  const mods={
    'react':{
      createElement:(type,props,...children)=>({type,props,children}),
      useEffect:fn=>fn()
    },
    'react-dom/client':{
      createRoot:()=>({render(tree){
        assert.equal(tree.props.config.defaultChain.id,11155111)
        assert.equal(tree.props.config.embeddedWallets.ethereum.createOnLogin,'off')
        assert.equal(tree.props.config.embeddedWallets.solana.createOnLogin,'off')
        assert.equal(tree.props.config.embeddedWallets.showWalletUIs,true)
        bridge=tree.children[0].type
        bridge()
      }})
    },
    '@privy-io/react-auth':{
      PrivyProvider(){},
      useLogin:handlers=>{loginHandlers=handlers;return {login:()=>events.push('login')}},
      usePrivy:()=>auth,useWallets:()=>wallets,useModalStatus:()=>modal,
      useUser:()=>({refreshUser:async()=>{events.push('refresh');return auth.user}}),
      useSignMessage:()=>({signMessage:async({message},options)=>{
         assert.equal(options.address,address)
         assert.equal(options.uiOptions.showWalletUIs,true)
         events.push('message '+message.slice(0,21))
         return {signature:'signed message'}
      }}),
      useSignTypedData:()=>({signTypedData:async(data,options)=>{
         assert.equal(options.address,address)
         assert.equal(options.uiOptions.showWalletUIs,true)
         assert.equal(data.primaryType,'UserDecryptRequestVerification')
         return {signature:'signed permit'}
      }}),
      useConnectWallet:handlers=>{connectHandlers=handlers;return {connectWallet:()=>events.push('reconnect')}},
      useSendTransaction:()=>({sendTransaction:async(tx,options)=>{
        transactions.push({tx,options})
        return send(tx,options)
      }}),
      useCreateWallet:()=>({createWallet:async()=>{
        events.push('create')
        if(onCreate)await onCreate(auth.user,wallet)
        auth.user.linkedAccounts.push(wallet)
        return wallet
      }})
    },
    'viem/chains':{sepolia:{id:11155111}},'viem/utils':utils
  }
  const listeners={},frame={}
  const addEventListener=(type,handler)=>{listeners[type]=handler}
  const app={window:{addEventListener,crossOriginIsolated:isolated},require:id=>mods[id],setTimeout,clearTimeout,
    Date:{now:()=>clock.now},fetch,AbortSignal,
    location:{origin:'https://example.test'},__PRIVY_GAME__:{address:cup,abi},__PRIVY_SPONSOR__:sponsored,
    document:{addEventListener,querySelector:()=>missingFrame?null:{contentWindow:frame},createElement:()=>({}),body:{append(){}}}}
  vm.runInNewContext(code,app)
  return {
    auth,events,provider,address,transactions,clock,chain,wallet,wallets,modal,client:app.window.bayAuth,listeners,frame,
    reconnect:wallet=>connectHandlers.onSuccess({wallet}),
    refresh:()=>bridge(),cancel:()=>loginHandlers.onError('exited_auth_flow'),
    success:loginAccount=>{auth.authenticated=true;bridge();loginHandlers.onComplete({loginAccount})}
  }
}

test('a wallet check waits for SDK readiness without logging in or touching a wallet',async t=>{
  t.mock.timers.enable({apis:['setTimeout']})
  for(const options of [{present:false,linked:false},{linked:false},{}]){
    const s=scenario(options)
    s.wallets.ready=false
    const check=s.client.check()
    assert.equal(check,s.client.check())
    await assert.rejects(s.client.connect(),/already open/)
    t.mock.timers.tick(5000)
    s.wallets.ready=true
    s.refresh()
    assert.equal(await check,undefined)
    assert.deepEqual(s.events,[])
    assert.deepEqual(s.transactions,[])
  }
})
test('wallet check diagnostics distinguish loading, blocked frames and slow connectors',async t=>{
  t.mock.timers.enable({apis:['setTimeout']})
  const reply={origin:'https://auth.privy.io',data:{event:'privy:iframe:ready'}}
  const policy={disposition:'enforce',effectiveDirective:'frame-src',blockedURI:'https://auth.privy.io'}
  for(const code of ['MB-LOAD','MB-FRAME','MB-POLICY','MB-SDK','MB-ISOLATED','MB-WINDOW']){
    const s=scenario({present:false,linked:false,ready:code!=='MB-LOAD',
      isolated:code==='MB-ISOLATED',missingFrame:code==='MB-WINDOW'})
    s.wallets.ready=false
    const check=s.client.check()
    // A different frame, a lookalike origin and report-only rules are irrelevant.
    s.listeners.message({...reply,source:{}})
    s.listeners.message({...reply,source:s.frame,origin:'https://auth.privy.io.example.test'})
    s.listeners.securitypolicyviolation({...policy,disposition:'report'})
    if(code==='MB-SDK')s.listeners.message({...reply,source:s.frame})
    if(code==='MB-POLICY')s.listeners.securitypolicyviolation(policy)
    t.mock.timers.tick(60000)
    await assert.rejects(check,e=>e.code===code)
    assert.deepEqual(s.events,[])
  }
})
test('a late secure frame can finish during Privy retries without an early login or reload',async t=>{
  t.mock.timers.enable({apis:['setTimeout']})
  const s=scenario({present:false,linked:false}),progress=[]
  s.wallets.ready=false
  const check=s.client.check(text=>progress.push(text))
  t.mock.timers.tick(42000)
  assert.match(progress.at(-1),/retries/)
  assert.deepEqual(s.events,[])
  s.wallets.ready=true
  s.refresh()
  await check
  assert.deepEqual(s.events,[])
  assert.equal(s.client.cancelWait(),false)
})
test('the optional public connectivity check sends no credentials and never authorizes login',async t=>{
  t.mock.timers.enable({apis:['setTimeout']})
  for(const reachable of [true,false]){
    const requests=[]
    const s=scenario({present:false,linked:false,fetch:async(url,options)=>{
      if(url==='/')return {ok:false}
      requests.push({url,options})
      if(!reachable)throw Error('network')
      return {type:'opaque',status:0}
    }})
    s.wallets.ready=false
    const job=s.client.check()
    t.mock.timers.tick(11000)
    await new Promise(setImmediate)
    assert.equal(requests.length,1)
    const [{url,options}]=requests
    assert.match(url,/^https:\/\/auth\.privy\.io\/apps\/[a-z0-9]+\/embedded-wallets$/)
    assert.equal(options.method,'HEAD')
    assert.equal(options.credentials,'omit')
    assert.equal(options.referrerPolicy,'no-referrer')
    t.mock.timers.tick(45000)
    await assert.rejects(job,e=>e.code===(reachable?'MB-FRAME':'MB-REACH'))
    assert.deepEqual(s.events,[])
  }
})
test('cancelling a slow wallet window never starts a delayed login',async t=>{
  t.mock.timers.enable({apis:['setTimeout']})
  const s=scenario({present:false,linked:false})
  s.wallets.ready=false
  const job=s.client.connect()
  t.mock.timers.tick(14000)
  assert.equal(s.client.cancelWait(),true)
  await assert.rejects(job,/cancelled/)
  s.wallets.ready=true
  s.refresh()
  t.mock.timers.tick(60000)
  assert.deepEqual(s.events,[])
})
test('a missing frame blocks the email prompt and a walletless session, then allows retry',async t=>{
  t.mock.timers.enable({apis:['setTimeout']})
  for(const present of [false,true]){
    const s=scenario({present,linked:false})
    s.wallets.ready=false
    const first=s.client.connect()
    s.refresh()
    t.mock.timers.tick(56000)
    await assert.rejects(first,e=>e.code==='MB-FRAME')
    const retry=s.client.connect()
    assert.deepEqual(s.events,[])
    s.wallets.ready=true
    s.refresh()
    s.refresh()
    if(!present)s.success()
    t.mock.timers.tick(1000)
    assert.equal((await retry).provider,s.provider)
    assert.deepEqual(s.events,[...(present?[]:['login']),'refresh','create','switch 11155111','provider'])
  }
})
test('new login rechecks wallet readiness after authentication and creates exactly once',async t=>{
  t.mock.timers.enable({apis:['setTimeout']})
  const creating=Promise.withResolvers()
  const s=scenario({present:false,linked:false,onCreate:()=>creating.promise})
  const job=s.client.connect()
  s.wallets.ready=false
  s.success()
  t.mock.timers.tick(1000)
  await new Promise(setImmediate)
  assert.deepEqual(s.events,['login','refresh'])
  s.wallets.ready=true
  s.refresh()
  s.refresh()
  assert.equal(s.client.connect(),job)
  assert.deepEqual(s.events,['login','refresh','create'])
  creating.resolve()
  assert.equal((await job).address,s.address)
  assert.deepEqual(s.events,['login','refresh','create','switch 11155111','provider'])
})
test('a concurrent wallet creation is recovered by refreshing the account without a second create',async t=>{
  t.mock.timers.enable({apis:['setTimeout']})
  const s=scenario({present:false,linked:false,onCreate(user,wallet){
    user.linkedAccounts.push(wallet)
    throw Object.assign(Error('Already linked'),{privyErrorCode:'embedded_wallet_already_exists'})
  }})
  const job=s.client.connect()
  s.success()
  t.mock.timers.tick(1000)
  assert.equal((await job).address,s.address)
  assert.deepEqual(s.events,['login','refresh','create','refresh','switch 11155111','provider'])
})

test('restores only a linked account and switches network before providing access',async()=>{
  const {client,provider,address,events}=scenario()
  const res=await client.connect()
  assert.equal(res.address,address)
  assert.equal(res.provider,provider)
  assert.deepEqual(events,['switch 11155111','provider'])
  await client.logout()
  assert.equal(events.at(-1),'logout')
})
test('opens login once after SDK readiness and resolves only after completion',async()=>{
  const {client,auth,refresh,events,success,provider}=scenario({ready:false,present:false})
  const p=client.connect()
  assert.equal(p,client.connect())
  assert.deepEqual(events,[])
  auth.ready=true;refresh()
  assert.deepEqual(events,['login'])
  success()
  assert.equal((await p).provider,provider)
  assert.deepEqual(events,['login','switch 11155111','provider'])
})
test('dismissal may be retried',async()=>{
  const {client,cancel,success,events}=scenario({present:false})
  const p=client.connect()
  cancel()
  await assert.rejects(p,/cancelled/)
  const q=client.connect()
  success()
  await q
  assert.deepEqual(events,['login','login','switch 11155111','provider'])
})
test('restores a walletless account by explicitly requesting creation once',async()=>{
  const {client,events,refresh,provider}=scenario({linked:false})
  const p=client.connect()
  refresh();refresh();await wait()
  assert.equal((await p).provider,provider)
  assert.deepEqual(events,['refresh','create','switch 11155111','provider'])
})

test('sponsorship needs an opted-in app and a linked, signable embedded TEE wallet',async()=>{
  for(const options of [{},{sponsored:true,tee:false},{sponsored:true,external:true}]){
    const {client}=scenario(options)
    const pair=await client.connect()
    assert.equal(pair.requiresSponsor,!!options.sponsored)
    assert.equal(pair.sponsor,undefined)
  }
  const legacy=scenario({sponsored:true,tee:false})
  legacy.wallets.wallets=[]
  const native=await legacy.client.connect()
  assert.equal(native.requiresSponsor,true)
  assert.equal(native.sponsor,undefined)
  assert.equal(native.native.play,undefined)
  const locked=scenario({sponsored:true})
  locked.wallet.userCanSign=false
  await assert.rejects(locked.client.connect(),/No signable wallet/)
})
test('only approved gasless game actions suppress the embedded wallet UI',async()=>{
  const {client,address,transactions,clock}=scenario({sponsored:true})
  const {sponsor,requiresSponsor}=await client.connect()
  assert.equal(requiresSponsor,true)
  assert.deepEqual({...sponsor.info()},{active:false,remaining:0,expires:0})
  await assert.rejects(sponsor(request('pokerJoin')),/Approve/)
  assert.equal(transactions.length,0)
  const expires=clock.now+30*60*1000
  assert.deepEqual({...sponsor.begin()},{active:true,remaining:20,expires})
  const calls=[
    request('enter',[123n,hash,hash,'0xaaaa']), request('settle',[123n,address]),
    request('spin',[hash,'0xabcd']), request('topUp'), request('pokerJoin'),
    request('pokerMove',[3n,1]),request('pokerTimeout',[3n]),request('quick',[1,hash,hash,'0xff'])
  ]
  for(const call of calls){
    assert.equal(await sponsor(call),hash)
    const {tx,options}=transactions.at(-1)
    assert.deepEqual({...tx},{chainId:11155111,from:address,to:cup,data:call.data,value:0n})
    assert.equal(options.address,address)
    assert.equal(options.sponsor,true)
    assert.equal(options.uiOptions.showWalletUIs,false)
    assert.deepEqual({...sponsor.info()},{active:true,remaining:20-transactions.length,expires})
  }
  assert.equal(transactions.length,calls.length)
  sponsor.end()
  await assert.rejects(sponsor(calls[0]),/Approve/)
  assert.equal(transactions.length,calls.length)
})
test('approvals expire by time or quota and a repeated click cannot extend them',async()=>{
  const {client,clock,transactions}=scenario({sponsored:true})
  const {sponsor}=await client.connect()
  const call=request('pokerJoin')
  const issued=sponsor.begin()
  clock.now=issued.expires-1
  await sponsor(call)
  const snapshot=sponsor.info()
  snapshot.remaining=999
  assert.deepEqual({...sponsor.begin()},{active:true,remaining:19,expires:issued.expires})
  clock.now++
  await assert.rejects(sponsor(call),/Approve/)
  assert.deepEqual({...sponsor.info()},{active:false,remaining:0,expires:0})
  sponsor.begin()
  for(let i=0;i<20;i++)await sponsor(call)
  await assert.rejects(sponsor(call),/Approve/)
  assert.deepEqual({...sponsor.info()},{active:false,remaining:0,expires:0})
  assert.equal(transactions.length,21)
})
test('only one connected pair can use an approval and it ends on page exit',async()=>{
  const {client,transactions,listeners}=scenario({sponsored:true})
  const a=(await client.connect()).sponsor
  const b=(await client.connect()).sponsor
  a.begin()
  assert.equal(b.info().active,false)
  b.begin()
  await assert.rejects(a(request('pokerJoin')),/Approve/)
  a.end()
  assert.equal(await b(request('pokerJoin')),hash)
  listeners.pagehide({persisted:true})
  assert.equal(b.info().active,false)
  await assert.rejects(b(request('pokerJoin')),/Approve/)
  assert.equal(transactions.length,1)
})
test('rejects another target, value transfers, unknown calldata and third-party settlement',async()=>{
  const {client,transactions}=scenario({sponsored:true})
  const {sponsor}=await client.connect()
  const valid=request('pokerJoin')
  const invalid=[{...valid,to:hash.slice(0,42)}, {...valid,value:1n}, {to:cup,data:'0xdeadbeef'},
    {to:cup,data:valid.data+'0'.repeat(64)}, request('settle',[123n,cup]),{data:valid.data},
    request('quick',[4,hash,hash,'0xabcd']),request('pokerMove',[1n,4]),request('spin',[hash,'0x']),
    {...valid,chainId:1},{...valid,from:cup},{...valid,sponsor:false},null]
  for(const bad of invalid){
    sponsor.begin()
    await assert.rejects(sponsor(bad),/action/)
    assert.equal(sponsor.info().active,false)
  }
  assert.equal(transactions.length,0)
})
test('rechecks signer, chain, authorization and sign-out before sending',async()=>{
  const {client,chain,address,wallet,transactions}=scenario({sponsored:true})
  const {sponsor}=await client.connect()
  const call=request('topUp')
  sponsor.begin()
  chain.accounts=[cup]
  await assert.rejects(sponsor(call),/Reconnect/)
  assert.equal(sponsor.info().active,false)
  chain.accounts=[address]
  sponsor.begin()
  chain.id='0x1'
  await assert.rejects(sponsor(call),/Reconnect/)
  chain.id='0xaa36a7'
  sponsor.begin()
  wallet.userCanSign=false
  await assert.rejects(sponsor(call),/Reconnect/)
  wallet.userCanSign=true
  sponsor.begin()
  await client.logout()
  assert.equal(sponsor.info().active,false)
  assert.throws(()=>sponsor.begin(),/Reconnect/)
  await assert.rejects(sponsor(call),/Reconnect/)
  assert.equal(transactions.length,0)
})
test('a lost wallet or account invalidates approval even if the same wallet reappears',async()=>{
  for(const mutate of [
    s=>{s.auth.authenticated=false},s=>{s.auth.user.id='another-user'},
    s=>{s.auth.user.linkedAccounts=[]},s=>{s.wallet.id='another-wallet'},s=>{s.wallet.userCanSign=false}
  ]){
    const s=scenario({sponsored:true})
    const {sponsor}=await s.client.connect()
    sponsor.begin()
    mutate(s)
    s.refresh()
    Object.assign(s.wallet,{userCanSign:true,id:'wallet-abc'})
    s.auth.authenticated=true
    s.auth.user={id:'player-a',linkedAccounts:[s.wallet]}
    s.refresh()
    assert.equal(sponsor.info().active,false)
    await assert.rejects(sponsor(request('pokerJoin')),/Approve/)
    assert.equal(s.transactions.length,0)
  }
})
test('end, logout, provider failure and expiry while checking the wallet prevent a broadcast',async()=>{
  for(const stop of ['end','logout','failure','expiry']){
    const s=scenario({sponsored:true})
    const {sponsor}=await s.client.connect()
    const pending=Promise.withResolvers()
    const requestWallet=s.provider.request
    s.provider.request=opts=>opts.method==='eth_accounts'?pending.promise:requestWallet(opts)
    sponsor.begin()
    const send=sponsor(request('topUp'))
    assert.throws(()=>sponsor.begin(),/current wallet request/)
    if(stop==='end')sponsor.end()
    if(stop==='logout')await s.client.logout()
    if(stop==='expiry')s.clock.now+=30*60*1000
    if(stop==='failure')pending.reject(Error('wallet offline'))
    else pending.resolve([s.address])
    await assert.rejects(send,/session ended|Reconnect|wallet offline/)
    assert.equal(sponsor.info().active,false)
    assert.equal(s.transactions.length,0)
  }
})
test('a pending, cancelled or failed sponsorship never retries at the user’s expense',async()=>{
  let fail
  const {client,transactions}=scenario({sponsored:true,send:()=>new Promise((resolve,reject)=>{fail=reject})})
  const {sponsor}=await client.connect()
  const call=request('pokerJoin')
  sponsor.begin()
  const first=sponsor(call)
  await assert.rejects(sponsor(call),/current wallet request/)
  await wait()
  fail(Error('sponsor policy denied'))
  await assert.rejects(first,/unconfirmed.*gas sponsorship/)
  assert.equal(sponsor.info().active,false)
  assert.equal(transactions.length,1)
  sponsor.begin()
  const second=sponsor(call)
  await wait()
  fail(Object.assign(Error('User cancelled'),{code:4001}))
  await assert.rejects(second,e=>e.code===4001)
  assert.equal(sponsor.info().active,false)
  assert.equal(transactions.length,2)
  assert.ok(transactions.every(t=>t.options.sponsor))
  const uncertain=scenario({sponsored:true,send:async()=>({hash:'0x123'})})
  const malformed=(await uncertain.client.connect()).sponsor
  malformed.begin()
  await assert.rejects(malformed(call),/transaction hash/)
  assert.equal(malformed.info().active,false)
  assert.equal(uncertain.transactions.length,1)
})
test('a sponsored native connection keeps login and viewing permits explicit',async()=>{
  const s=scenario({sponsored:true})
  s.wallets.wallets=[]
  const pair=await s.client.connect()
  assert.equal(pair.requiresSponsor,true)
  assert.equal(pair.native.play,undefined)
  const msg='Sign in to Mirage Bay at https://example.test\nThis connects your player profile. No transaction or token approval.\nNonce '+'a'.repeat(36)
  const domain={name:'Decryption',chainId:11155111}
  const types={UserDecryptRequestVerification:[]}
  const permit={contractAddresses:[cup],durationDays:1}
  pair.sponsor.begin()
  assert.equal(await pair.provider.request({method:'personal_sign',params:[utils.stringToHex(msg),s.address]}),'signed message')
  assert.equal(await pair.native.signTypedData(domain,types,permit),'signed permit')
  assert.equal(pair.sponsor.info().remaining,20)
  assert.equal(await pair.sponsor(request('topUp')),hash)
  assert.equal(s.transactions[0].options.sponsor,true)
  assert.equal(s.transactions[0].options.uiOptions.showWalletUIs,false)
})

test('a linked wallet works while other connectors are still starting',async()=>{
  const s=scenario()
  s.wallets.ready=false
  assert.equal((await s.client.connect()).provider,s.provider)
  assert.deepEqual(s.events,['switch 11155111','provider'])
})
test('a restored Privy session can sign without waiting on a missing connector',async()=>{
  const s=scenario()
  s.wallets.ready=false
  s.wallets.wallets=[]
  const pair=await s.client.connect()
  assert.equal(pair.address,s.address)
  assert.equal(await pair.provider.request({method:'eth_chainId'}),'0xaa36a7')
  const msg='Sign in to Mirage Bay at https://example.test\nThis connects your player profile. No transaction or token approval.\nNonce '+'a'.repeat(36)
  const sign=message=>pair.provider.request({method:'personal_sign',params:[utils.stringToHex(message),s.address]})
  await assert.rejects(sign(msg.replace('example.test','unknown.test')),/match/)
  assert.equal(await sign(msg),'signed message')
  const typed={name:'Decryption',chainId:11155111}
  const types={UserDecryptRequestVerification:[]}
  const permit={contractAddresses:[cup],durationDays:1}
  assert.equal(await pair.native.signTypedData(typed,types,permit),'signed permit')
  await assert.rejects(pair.native.signTypedData(typed,types,{...permit,durationDays:10}),/viewing/)
  assert.equal(s.transactions.length,0)
  assert.equal(await pair.native.play(request('pokerJoin')),hash)
  assert.equal(s.transactions[0].options.sponsor,false)
  assert.equal(s.transactions[0].options.uiOptions.showWalletUIs,true)
  assert.equal(s.transactions[0].tx.value,0n)
  assert.equal(s.events.includes('create'),false)
  await s.client.logout()
  await assert.rejects(sign(msg),/Reconnect/)
})
test('an explicit wallet choice cannot silently switch to a different connected wallet',async()=>{
  const s=scenario({present:false})
  const other={...s.wallet,address:'0x'+'3'.repeat(40),walletClientType:'metamask'}
  s.auth.user.linkedAccounts.push(other)
  const job=s.client.connect()
  s.success(other)
  await wait()
  assert.equal(s.events.includes('provider'),false)
  s.wallets.wallets.push(other);s.refresh()
  assert.equal((await job).address,other.address)
})
test('a linked external account gets a reconnect prompt instead of a second wallet',async()=>{
  const s=scenario({external:true})
  s.wallets.wallets=[]
  const job=s.client.connect()
  await new Promise(resolve=>setTimeout(resolve,920))
  assert.deepEqual(s.events,['refresh','reconnect'])
  s.wallets.wallets=[s.wallet];s.reconnect(s.wallet);s.refresh()
  assert.equal((await job).address,s.address)
})
test('wallet creation waits for the signed-in account to refresh',async()=>{
  const s=scenario({linked:false})
  const job=s.client.connect()
  s.auth.user.linkedAccounts.push(s.wallet)
  assert.equal((await job).address,s.address)
  assert.equal(s.events.includes('create'),false)
})
test('closing the email modal while Privy finishes authentication does not cancel a valid login',async()=>{
  const s=scenario({present:false})
  const job=s.client.connect()
  const failure=job.catch(e=>e)
  s.modal.isOpen=true;s.refresh()
  s.modal.isOpen=false;s.refresh()
  s.auth.authenticated=true;s.refresh()
  await new Promise(resolve=>setTimeout(resolve,2500))
  s.success()
  assert.equal((await failure).address,s.address)
})

test('a stalled embedded provider can finish through Privy and a late provider cannot repeat the login',async()=>{
  const s=scenario()
  let resolveProvider
  s.wallet.getEthereumProvider=()=>new Promise(resolve=>{resolveProvider=resolve})
  const pair=await s.client.connect()
  assert.equal(pair.address,s.address)
  assert(pair.native)
  resolveProvider(s.provider)
  await wait()
  assert.equal(s.transactions.length,0)
  assert.deepEqual(s.events,['switch 11155111'])
})
