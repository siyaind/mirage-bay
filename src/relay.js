// Spectator checks are read-only. Gameplay needs an explicit wallet connection.
// No pick, chip amount, clear result or re-encryption key goes to the game server.
import {inspectPlay as inspect} from './execution.js'
import records from './records.cjs'
import {verifySponsoredReceipt} from './sponsored-receipt.js'
import {BrowserProvider, JsonRpcProvider, Contract, ContractFactory, getAddress, hexlify,
  keccak256, verifyTypedData} from 'ethers'

const CHAIN = 11155111
const chainId = '0xaa36a7'
const rpc = 'https://ethereum-sepolia-rpc.publicnode.com'
const sdkUrl = '/relayer-sdk-js.js'
const blockWindow = 180
const delay = ms => new Promise(done => setTimeout(done,ms))
const hex = value => typeof value === 'string' ? value : hexlify(value)
const codes = {
  RoundFull:'All 20 tickets have been taken. Join the next race.',
  PokerBusy:'You already have a reservation.',
  PokerTurn:'Wait for your turn.',
  PokerAction:'Choose an available move.',
  PokerClosed:'This turn has closed. Refresh your table.',
  PokerEarly:'Wait for the current turn to end.',
  WrongRound:'A new race has started. Refresh and choose again.',
  PreviousUnsettled:'Settle your last ticket first.',
  DuplicateEntry:'You already have a ticket this round.',
  StillOpen:'Wait for this round to close on Sepolia.',
  AlreadyPaid:'Already settled. Refresh your encrypted balance.',
  NoTicket:'There is no ticket for this round.',
  MissingProof:'Zama did not return the input proof. Please retry.'
}
function issue(msg){throw new Error(msg)}
function report(e) {
  const code=e?.code, named=e?.revert?.name
  const detail=String(e?.shortMessage || e?.message || '')
  if(Object.hasOwn(codes,named))issue(codes[named])
  if(code===4001 || code==='ACTION_REJECTED' || /(?:user|wallet).{0,20}(?:denied|cancelled|rejected)|(?:denied|cancelled|rejected) by (?:the )?user/i.test(detail))issue('Wallet request declined.')
  if(code==='INSUFFICIENT_FUNDS' || /insufficient funds|exceeds balance/i.test(detail))issue('You need Sepolia test ETH for transaction gas.')
  if(code==='CALL_EXCEPTION')issue('Transaction declined by the contract. Refresh the latest round.')
  if(code==='TIMEOUT')issue('Confirmation is delayed. Refresh your ticket before trying again.')
  if(code==='NETWORK_ERROR'||code==='SERVER_ERROR'||code==='UNKNOWN_ERROR'||/failed to fetch/i.test(detail))issue('Check your wallet and Sepolia connection, then retry.')
  throw e
}

// A single WASM runtime and set of public parameters can be safely reused.
// Keep the wallet and the user's decryption permit out of this global cache.
let initialized
async function fhe(status) {
  if(!initialized){
    status('Loading Zama encryption keys…')
    initialized=(async()=>{
      const {initSDK, createInstance, SepoliaConfigV2}=await import(sdkUrl)
      await initSDK({thread:0})
      return createInstance({...SepoliaConfigV2, network:rpc, batchRpcCalls:false})
    })()
  }
  try{return await initialized}
  catch{initialized=undefined;issue('Zama keys are unavailable. Check your connection and try again.')}
}
async function sepolia(wallet,account,status){
  const request=(method,params=[])=>wallet.request({method,params})
  if(Number(await request('eth_chainId'))!==CHAIN){
    status('Switch to Ethereum Sepolia in your wallet.')
    try {await request('wallet_switchEthereumChain',[{chainId}])}
    catch(e){
      if(e?.code!==4902 && e?.data?.originalError?.code!==4902)report(e)
      await request('wallet_addEthereumChain',[{
        chainId, chainName:'Ethereum Sepolia', rpcUrls:[rpc],
        nativeCurrency:{name:'Sepolia Ether',symbol:'ETH',decimals:18},
        blockExplorerUrls:['https://sepolia.etherscan.io']
      }])
      await request('wallet_switchEthereumChain',[{chainId}])
    }
  }
  if(Number(await request('eth_chainId'))!==CHAIN)issue('Select Ethereum Sepolia before playing.')
  const [current]=await request('eth_accounts')
  if(!current||getAddress(current)!==account)issue('Wallet account changed. Reconnect to play.')
}

export default async function chain({address,provider:wallet,sponsor,native,requiresSponsor=false},onStatus=()=>{}) {
  const account=getAddress(address)
  await sepolia(wallet,account,onStatus)
  // A linked Privy account can sign directly even while browser connector
  // discovery is pending. Only contract reads go to the public RPC.
  const provider=native?new JsonRpcProvider(rpc,CHAIN,{cacheTimeout:-1,batchMaxCount:1})
    :new BrowserProvider(wallet,CHAIN,{cacheTimeout:-1})
  const signer=native||await provider.getSigner(account)
  const response=await fetch('/miragecup.json',{cache:'no-store'})
  if(!response.ok)issue('The Mirage Cup contract details could not be loaded.')
  const manifest=await response.json()
  const key='mirage.cup.'+CHAIN+'.'+keccak256(manifest.bytecode)
  let contract,permit,view,lastReceipt,locked=false,confirmedBlock=0,closed=false
  function guard(){if(closed)issue('Wallet disconnected. Reconnect to play.')}
  function endSession(){sponsor?.end?.();permit=null;view=null}
  // Reopen a previously revealed receipt only for the same wallet service
  // and unchanged handles. A public round or crowd change alone is harmless.
  const viewKey=s=>JSON.stringify([s.balance,s.latest,s.winner,s.ticket,s.poker,s.spin,s.quick])
  function visibleView(snapshot){
    if(closed||!permit||permit.start+3600<=Date.now()/1000||view?.key!==viewKey(snapshot))return null
    return view.plain
  }
  function disconnect(){closed=true;endSession();onStatus=()=>{};provider.destroy()}
  async function attach(address){
    const target=getAddress(address)
    const code=await provider.getCode(target)
    if(code==='0x'||(manifest.deployedBytecode&&keccak256(code)!==keccak256(manifest.deployedBytecode)))
      issue('Mirage Cup bytecode could not be verified on Sepolia.')
    contract=new Contract(target,manifest.abi,native?provider:signer)
  }
  let local=''
  try{local=localStorage.getItem(key)}catch{}
  if((native||requiresSponsor)&&!manifest.address)issue('The shared Mirage Cup deployment is missing. Reload the game.')
  if(manifest.address)await attach(manifest.address)
  else if(local)await attach(local)

  async function confirmed(tx){
    onStatus('Waiting for Sepolia confirmation…')
    const receipt=await tx.wait(1,150000)
    if(receipt?.status!==1)issue('Transaction failed. Refresh your balance.')
    confirmedBlock=Math.max(confirmedBlock,receipt.blockNumber)
    return receipt
  }
  async function action(fn) {
    guard()
    if(locked)issue('Finish the current wallet request first.')
    locked=true
    try{
      await sepolia(wallet,account,onStatus)
      guard()
      return await fn()
    } catch(e){report(e)}
    finally {locked=false}
  }
  async function deploy(){
    return action(async()=>{
      if(contract)issue('Mirage Cup is already deployed.')
      onStatus('Confirm the Sepolia deployment in your wallet.')
      const factory=new ContractFactory(manifest.abi,manifest.bytecode,signer)
      const deployed=await factory.deploy()
      const receipt=await confirmed(deployed.deploymentTransaction())
      await attach(receipt.contractAddress)
      try{localStorage.setItem(key,contract.target)}catch{}
      return receipt.hash
    })
  }
  async function read(){
    guard()
    if(!contract)issue('No Sepolia deployment selected.')
    // Two RPC nodes can briefly disagree about a new block. Retry only reads,
    // pinning every field to the same block at or after our last receipt.
    for(let attempt=0;attempt<4;attempt++){
      if(attempt)await delay(700*attempt)
      try{
        const block=await provider.getBlock('latest')
        if(!block||block.number<confirmedBlock)continue
        return await records.snapshot(contract,account,block)
      }catch(e){
        const detail=[e.info?.error?.message,e.error?.message,e.shortMessage,e.message].join(' ')
        if(!/block not found|header not found|unknown block|block is not available/i.test(detail))report(e)
      }
    }
    issue('Sepolia is catching up. Refresh your records in a few seconds.')
  }
  const sponsored=!!manifest.address && typeof sponsor==='function'
  function ensurePlayable(){
    guard()
    if(requiresSponsor&&(!sponsored||!sponsor.info))issue('Read-only wallet. Sign in with an eligible Privy embedded wallet for sponsored play.')
    if(sponsored&&sponsor.info&&!sponsor.info().active)issue('Enable gasless play first.')
  }
  async function checkOperation(receipt,data,hash){
    const target=contract.target
    // Read replicas can lag the node that returned the receipt. Never retry
    // a submission, only look up its transaction and delegate at that block.
    for(let attempt=0;attempt<3;attempt++){
      if(attempt)await delay(700*attempt)
      guard()
      try{
        const [transaction,accountCode]=await Promise.all([
          provider.getTransaction(hash),
          receipt.to===target?null:provider.getCode(account,receipt.blockNumber)
        ])
        if(!transaction?.blockHash||accountCode==='0x')continue
        return verifySponsoredReceipt({transaction,receipt,account,target,data,hash,accountCode})
      }catch{ /* Read-only RPC error. */ }
    }
    return false
  }
  async function send(name,...args){
    ensurePlayable()
    if(!contract)issue('No Sepolia deployment selected.')
    await sepolia(wallet,account,onStatus)
    ensurePlayable()
    if(sponsored||native){
      const data=contract.interface.encodeFunctionData(name,args)
      onStatus(sponsored?'Submitting a sponsored move on Sepolia…':'Confirm the Sepolia transaction in Privy.')
      // The embedded wallet is the transaction sender and the proof owner.
      // Never fall back to a second, user-paid transaction if a sponsor declines.
      const hash=await (sponsored?sponsor:native.play)({to:contract.target,data})
      view=null
      onStatus('Waiting for Sepolia confirmation…')
      try{
        const receipt=await provider.waitForTransaction(hash,1,150000)
        const target=contract.target
        if(!receipt||receipt.status!==1)issue('Missing or failed receipt.')
        if(sponsored){
          if(!await checkOperation(receipt,data,hash))issue('Unverified operation.')
        }else if(receipt.hash.toLowerCase()!==hash.toLowerCase()||getAddress(receipt.from)!==account||
            getAddress(receipt.to)!==target)issue('Unexpected receipt.')
        // Successful submission is distinct from proof of a paymaster.
        lastReceipt={hash:receipt.hash,paymaster:sponsored&&receipt.to!==target}
        if(sponsored&&!lastReceipt.paymaster)endSession()
        confirmedBlock=Math.max(confirmedBlock,receipt.blockNumber)
        return receipt.hash
      }catch{
        endSession()
        throw Object.assign(Error('Transaction could not be confirmed. Check the transaction link and refresh before retrying.'),{transactionHash:hash})
      }
    }
    onStatus('Confirm the Sepolia transaction in your wallet.')
    const tx=await contract[name](...args)
    return (await confirmed(tx)).hash
  }

  async function verify(round,claim,proof) {
    if(!contract||!Number.isSafeInteger(round)||!Number.isInteger(claim)||claim<0||claim>3||!proof)return false
    try{
      await sepolia(wallet,account,onStatus)
      return await contract.verifyWinner(round,claim,proof)
    }catch(e){
      if(e?.code==='CALL_EXCEPTION')return false
      report(e)
    }
  }
  function play(stake,horse,round,game){
    return action(async()=>{
      ensurePlayable()
      if(!contract)issue('No Sepolia deployment selected.')
      const racing=round!==undefined,table=game!==undefined
      if(table&&(![0,1,2,3].includes(game)||![0,1].includes(horse)))issue('Choose a table and side.')
      if(!Number.isSafeInteger(stake)||stake<10||stake>500)issue('Choose 10 to 500 test chips.')
      if(racing&&(![0,1,2,3].includes(horse)||!Number.isSafeInteger(round)))issue('Choose a runner and refresh this race.')
      const instance=await fhe(onStatus)
      const input=instance.createEncryptedInput(contract.target,account)
      if(racing||table)input.add8(horse)
      input.add16(stake)
      onStatus(table?'Encrypting your choice and stake…':racing?'Encrypting your runner and stake…':'Encrypting your stake…')
      const {handles,inputProof}=await input.encrypt()
      if(table)return send('quick',game,hex(handles[0]),hex(handles[1]),hex(inputProof))
      if(racing){
        const head=await provider.getBlock('latest')
        if(head.timestamp < round*blockWindow || head.timestamp >= (round+1)*blockWindow-12)
          issue('Betting is closing. Refresh for the next round.')
        return send('enter',round,hex(handles[0]),hex(handles[1]),hex(inputProof))
      }
      return send('spin',hex(handles[0]),hex(inputProof))
    })
  }

  async function authorization(instance) {
    const now=Math.floor(Date.now()/1000)
    if(permit&&permit.start+3600>now)return permit
    // One ephemeral key per connected account and contract, memory only.
    // Zama permits use integral days. Drop it locally after one hour at most.
    const start=now-60,days=1,addresses=[contract.target]
    const {publicKey,privateKey}=instance.generateKeypair()
    const typed=instance.createEIP712(publicKey,addresses,start,days)
    const types={[typed.primaryType]:typed.types[typed.primaryType]}
    onStatus('Sign a one-day Zama viewing permit. No gas required.')
    guard()
    const signature=await signer.signTypedData(typed.domain,types,typed.message)
    guard()
    if(verifyTypedData(typed.domain,types,typed.message,signature)!==account)
      issue('Wallet signature does not match this account.')
    permit={privateKey,publicKey,signature,addresses,start,days}
    return permit
  }

  function decrypt(state) {
    return action(async()=>{
      if(!contract||!state)issue('Refresh your Sepolia balance first.')
      if(!state.balance)return {balance:Number(await contract.START())}
      const {ticket,winner}=state
      const instance=await fhe(onStatus)
      const permit=await authorization(instance)
      const handles=records.userHandles(state)
      const pairs=[...handles.keys()].map(handle=>({handle,contractAddress:contract.target}))
      let values,proof
      // Immediately after confirmation the coprocessors may still be busy.
      for(let i=0;i<3;i++){
        try{
          values??=await instance.userDecrypt(pairs,permit.privateKey,permit.publicKey,
            permit.signature,permit.addresses,account,permit.start,permit.days)
          if(ticket?.settled&&winner){
            onStatus('Verifying the public result against Zama signatures…')
            proof=await instance.publicDecrypt([winner])
          }
          break
        }catch(e){
          if(i===2)issue('Could not verify the Zama response. Refresh and try viewing again.')
          onStatus('Waiting for Zama to finish the encrypted computation…')
          await delay(2500*(i+1))
        }
      }
      const result=records.unpack(state,values)
      if(proof){
        result.winner=Number(BigInt(proof.abiEncodedClearValues))
        result.proof=proof.decryptionProof
        result.encodedWinner=proof.abiEncodedClearValues
        result.verified=await verify(state.latest,result.winner,result.proof)
        if(!result.verified)issue('Winner proof rejected by the contract. Refresh and retry.')
      }
      guard()
      view={key:viewKey(state),plain:result}
      return result
    })
  }
  return {
    get address(){return contract?.target||''},
    account,deploy,read,decrypt,verify,sponsored,requiresSponsor,disconnect,endSession,visibleView,
    hide(){view=null},
    lastReceipt:()=>lastReceipt,
    sessionInfo:()=>sponsor?.info?.()||null,
    beginSession(){
      guard()
      if(!sponsored||!sponsor.begin)issue('Sign in with an eligible Privy embedded wallet for sponsored play.')
      return sponsor.begin()
    },
    pokerJoin:()=>action(()=>send('pokerJoin')),
    pokerMove:(id,move)=>action(()=>send('pokerMove',id,move)),
    pokerTimeout:id=>action(()=>send('pokerTimeout',id)),
    quick:(game,side,stake)=>play(stake,side,undefined,game),
    enter:(round,horse,stake)=>play(stake,horse,round),
    spin:stake=>play(stake),
    settle:round=>action(()=>send('settle',round,account)),
    topUp:()=>action(()=>send('topUp'))
  }
}

// A spectator needs only the public receipt and read-only RPC. Never use an
// address, URL or ABI supplied by a receipt as a source of contract trust.
export async function verifyPublicRecord(record,readProvider){
  const invalid=()=>issue('This is not a valid Midnight Derby receipt.')
  if(!record||record.chainId!==CHAIN||!Number.isSafeInteger(record.round)||record.round<=0||
     !Number.isInteger(record.winnerIndex)||record.winnerIndex<0||record.winnerIndex>=4||
     record.winnerName!==['Ruby Rush','Blue Comet','Gold Dust','Jade Moon'][record.winnerIndex]||
     !/^0x[a-f0-9]{64}$/i.test(record.handle)||!/^0x[a-f0-9]{64}$/i.test(record.abiEncodedClearValues)||
     BigInt(record.abiEncodedClearValues)!==BigInt(record.winnerIndex)||
     typeof record.decryptionProof!=='string'||!/^0x([a-f0-9]{2}){66,8192}$/i.test(record.decryptionProof))invalid()
  const manifest=await (await fetch('/miragecup.json',{cache:'no-store'})).json()
  if(!manifest.address)issue('A shared Sepolia contract must be configured to verify imported results.')
  const address=getAddress(manifest.address)
  if(typeof record.contract!=='string'||record.contract.toLowerCase()!==address.toLowerCase())invalid()
  const provider=readProvider||new JsonRpcProvider(rpc,CHAIN,{batchMaxCount:1})
  try{
    if(Number((await provider.getNetwork()).chainId)!==CHAIN)issue('Wrong network. Use Ethereum Sepolia.')
    const code=await provider.getCode(address)
    if(code==='0x'||!manifest.deployedBytecode||keccak256(code)!==keccak256(manifest.deployedBytecode))issue('Unexpected contract code on Sepolia.')
    const contract=new Contract(address,manifest.abi,provider)
    const handle=await contract.result(record.round)
    if(handle.toLowerCase()!==record.handle.toLowerCase())return false
    return await contract.verifyWinner(record.round,record.winnerIndex,record.decryptionProof)
  }catch(e){
    if(e?.code==='CALL_EXCEPTION')return false
    report(e)
  }finally{if(!readProvider)provider.destroy()}
}

export function inspectPlay(hash,expected){
  return inspect(hash,expected,null,null,expected?()=>fhe(()=>{}):null)
}
