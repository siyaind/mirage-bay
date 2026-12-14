// End-to-end browser adapter tests with local doubles at the three network
// boundaries. Exercise the actual ethers signer, ABI and receipt formatter.
import {readFile} from 'node:fs/promises'
import * as modules from 'node:module'
import {test} from 'node:test'
import assert from 'node:assert/strict'
import {Interface,Wallet,ZeroHash,toBeHex,toQuantity} from 'ethers'
import connect from '../src/relay.js'

const manifest=JSON.parse(await readFile(new URL('../miragecup.json',import.meta.url)))
const abi=new Interface(manifest.abi)
const target='0x'+'1'.repeat(40), rival='0x'+'2'.repeat(40)
const handle=n=>toBeHex(n,32)
const block={number:'0x40',timestamp:toQuantity(50*180+5),hash:handle(999),
  parentHash:handle(998),transactions:[],difficulty:'0x0',gasLimit:'0x1000000',gasUsed:'0x100',extraData:'0x'}
const zeros=n=>Array(n).fill(ZeroHash)

// Keep Sepolia, the Privy API and the Zama service completely out of the tests.
// A new test wallet signs only a synthetic viewing permit for the SDK double.
function scenario(t,{prior=false,paid=false}={}){
  const wallet=Wallet.createRandom(),address=wallet.address
  const manifestCopy={...manifest,address:target}
  t.mock.method(globalThis,'fetch',async(url,options)=>{
    assert.equal(url,'/miragecup.json')
    assert.equal(options.cache,'no-store')
    return {ok:true,json:async()=>manifestCopy}
  })
  const state={
    owner:address,chain:'0xaa36a7',runtime:manifest.deployedBytecode,
    methods:[],calls:[],sent:[],receipts:{},status:[],current:50,verified:true,settled:true
  }
  function answer({name,args}){
    switch(name){
      case 'currentRound':return [state.current]
      case 'START':return [10000]
      case 'latestRound':return [prior?49:0]
      case 'balanceOf':return [prior?handle(1):ZeroHash]
      case 'pools':return [prior?handle(70+Number(args[1])):ZeroHash]
      case 'entrants':return [args[0]===49n?16:3]
      case 'ticket':return [handle(2),handle(3),state.settled?handle(4):ZeroHash,state.settled]
      case 'result':return [handle(60)]
      case 'lastSpin':return prior?[5,6,7,8,9].map(handle):zeros(5)
      case 'lastQuick':return prior?[2,handle(10),handle(11),ZeroHash,handle(12),handle(13)]:[0,...zeros(5)]
      case 'pokerLatest':return [prior?4:0]
      case 'pokerWaiting':return [0]
      case 'pokerHands':return [[rival,address,6,0,handle(81),handle(14),handle(82),handle(15),handle(83),handle(16)]]
      case 'verifyWinner':return [state.verified&&args[0]===49n&&args[1]===2n&&args[2]==='0xcafe']
      default:assert.fail('Unexpected read '+name)
    }
  }
  const provider={async request({method,params}){
    state.methods.push(method)
    switch(method){
      case 'eth_accounts':return [state.owner]
      case 'eth_chainId':return state.chain
      case 'wallet_switchEthereumChain':return null
      case 'eth_getCode':return state.runtime
      case 'eth_getBlockByNumber':return state.heads?.shift()||block
      case 'eth_blockNumber':return block.number
      case 'eth_call':{
        const [tx,tag]=params
        assert.equal(tx.to,target)
        const call=abi.parseTransaction(tx)
        state.calls.push({...call,tag})
        if(state.lag&&call.name==='balanceOf'){
          state.lag=false
          throw Object.assign(Error('block not found: '+tag),{code:-32000})
        }
        return abi.encodeFunctionResult(call.name,answer(call))
      }
      case 'eth_getTransactionByHash':return {
        hash:params[0],transactionIndex:'0x0',blockNumber:block.number,blockHash:block.hash,
        from:address,to:target,chainId:state.chain,gas:'0x100',gasPrice:'0x1',nonce:'0x1',
        value:'0x0',input:state.sent.at(-1).data,v:'0x1b',r:handle(1),s:handle(2),...state.transaction
      }
      case 'eth_getTransactionReceipt':return {
        transactionHash:params[0],transactionIndex:'0x0',blockNumber:block.number,blockHash:block.hash,
        from:address,to:target,gasUsed:'0x100',cumulativeGasUsed:'0x100',effectiveGasPrice:'0x1',
        logs:[],status:'0x1',...state.receipts
      }
      case 'eth_signTypedData_v4':{
        assert.equal(params[0].toLowerCase(),address.toLowerCase())
        const {domain,types,message}=JSON.parse(params[1])
        assert.equal(domain.name,'Mirage adapter unit test')
        delete types.EIP712Domain
        return wallet.signTypedData(domain,types,message)
      }
      default:assert.fail('Unexpected RPC '+method)
    }
  }}
  const sponsor=async tx=>{
    state.sent.push(tx)
    if(state.cancel)throw Object.assign(Error('Declined'),{code:4001})
    return handle(500+state.sent.length)
  }
  state.open=options=>connect({address,provider,sponsor:paid?undefined:sponsor,...options},s=>state.status.push(s))
  state.sponsor=sponsor
  return state
}

test('relay reads a fresh profile at one Sepolia block and gets start chips without a signature',async t=>{
  const s=scenario(t,{paid:true})
  const service=await s.open()
  assert.equal(service.sponsored,false)
  const fresh=await service.read()
  assert.deepEqual(fresh,{timestamp:9005,blockNumber:64,round:50,latest:0,balance:'',winner:'',
    entrants:3,ticketCount:0,pools:['','','',''],ticket:null,spin:null,poker:null,quick:null,waiting:0})
  assert.ok(s.calls.length>=12)
  assert.ok(s.calls.every(call=>call.tag===block.number))
  assert.deepEqual(await service.decrypt(fresh),{balance:10000})
  assert.ok(!s.methods.includes('eth_signTypedData_v4'))
})

test('sponsor-only play gates every send, rejects substituted calldata and invalidates a disconnected session',async t=>{
  const s=scenario(t)
  const reader=await s.open({requiresSponsor:true,sponsor:undefined})
  await assert.rejects(reader.topUp(),/Read-only/)
  await assert.rejects(reader.spin(10),/Read-only/)
  let active=false
  Object.assign(s.sponsor,{info:()=>({active}),begin:()=>{active=true},end:()=>{active=false}})
  const service=await s.open({requiresSponsor:true})
  await assert.rejects(service.pokerJoin(),/Enable gasless/)
  await assert.rejects(service.quick(0,0,50),/Enable gasless/)
  service.beginSession()
  await service.pokerJoin()
  assert.equal(service.sessionInfo().active,false,'A direct transaction is not sponsored')
  assert.equal(service.lastReceipt().paymaster,false)
  service.beginSession()
  s.transaction={input:abi.encodeFunctionData('pokerJoin')}
  await assert.rejects(service.topUp(),/could not be confirmed/)
  assert.equal(service.sessionInfo().active,false)
  service.beginSession()
  service.disconnect()
  assert.throws(()=>service.beginSession(),/disconnected/)
  await assert.rejects(service.pokerJoin(),/disconnected/)
  assert.equal(s.sent.length,2)
  assert(!s.methods.includes('eth_sendTransaction'))
})

test('a lagging RPC retries the whole snapshot without repeating the confirmed action',async t=>{
  const s=scenario(t),service=await s.open()
  await service.pokerJoin()
  s.heads=[{...block,number:'0x3f'},block,block]
  s.lag=true
  const view=await service.read()
  assert.equal(view.blockNumber,64)
  assert.equal(s.heads.length,0)
  assert(s.calls.every(c=>c.tag===block.number))
  assert.equal(s.calls.filter(c=>c.name==='balanceOf').length,2)
  assert.equal(s.sent.length,1)
  assert(!s.methods.includes('eth_sendTransaction'))
})

test('relay rejects wrong network, changed account and unknown bytecode before spending',async t=>{
  const s=scenario(t)
  s.chain='0x1'
  await assert.rejects(s.open(),/Select Ethereum Sepolia/)
  s.chain='0xaa36a7'
  s.runtime='0x00'
  await assert.rejects(s.open(),/bytecode/)
  s.runtime=manifest.deployedBytecode
  const service=await s.open()
  s.owner=rival
  await assert.rejects(service.pokerJoin(),/account changed/)
  await assert.rejects(s.open(),/account changed/)
  assert.equal(s.sent.length,0)
  assert.ok(!s.methods.includes('eth_sendTransaction'))
})

test('relay sends a sponsored action once and waits for its Sepolia receipt',async t=>{
  const s=scenario(t)
  const service=await s.open()
  assert.equal(service.sponsored,true)
  const tx=service.pokerMove(19,1)
  await assert.rejects(service.topUp(),/Finish the current wallet request/)
  assert.equal(await tx,handle(501))
  assert.deepEqual(s.sent,[{to:target,data:abi.encodeFunctionData('pokerMove',[19,1])}])
  assert.equal(await service.settle(49),handle(502))
  assert.deepEqual(s.sent[1],{to:target,data:abi.encodeFunctionData('settle',[49,s.owner])})
  assert.equal(s.methods.filter(m=>m==='eth_getTransactionReceipt').length,2)
  assert.ok(!s.methods.includes('eth_sendTransaction'))
})

test('relay rejects sponsored cancellations and unsuccessful or mismatched receipts without a paid fallback',async t=>{
  const s=scenario(t),service=await s.open()
  s.cancel=true
  await assert.rejects(service.pokerJoin(),/declined/)
  assert.ok(!s.methods.includes('eth_getTransactionReceipt'))
  s.cancel=false
  for(const bad of [{from:rival},{to:rival},{status:'0x0'},{transactionHash:handle(777)}]){
    s.receipts=bad
    await assert.rejects(service.pokerJoin(),/could not be confirmed/)
  }
  assert.equal(s.sent.length,5)
  assert.ok(!s.methods.includes('eth_sendTransaction'))
})

// Resolve only the dynamically imported hosted SDK, using a test-only module
// loaded in this process. The client under test is the unmodified relay.js.
test('relay binds inputs to the sender, hides crowd and rival handles, and verifies a signed winner',
  {skip:!modules.registerHooks&&'SDK double requires Node 22.15+ or 24'},async t=>{
  const s=scenario(t,{prior:true}),service=await s.open()
  const inputs=[],privateRequests=[],publicRequests=[]
  const sdk={
    createEncryptedInput(contract,account){
      const fields=[]
      inputs.push({contract,account,fields})
      return {
        add8:n=>fields.push([8,n]),add16:n=>fields.push([16,n]),
        encrypt:async()=>({handles:fields.map((_,i)=>handle(100+i)),inputProof:'0xbbcc'})
      }
    },
    generateKeypair:()=>({publicKey:'test-public',privateKey:'test-private'}),
    createEIP712:()=>({domain:{name:'Mirage adapter unit test'},primaryType:'Mock',
      types:{Mock:[{name:'purpose',type:'string'}]},message:{purpose:'Offline local test only'}}),
    async userDecrypt(pairs,priv,pub,sig,addresses,who){
      privateRequests.push({pairs,addresses,who})
      const clear=[0,10100,2,100,200,1,2,3,25,0,0,3,20,0,2,150,2]
      return Object.fromEntries(pairs.map(p=>[p.handle,clear[Number(p.handle)]]))
    },
    async publicDecrypt(handles){
      publicRequests.push(handles)
      return {abiEncodedClearValues:handle(2),decryptionProof:'0xcafe'}
    }
  }
  globalThis.__mirageTestSDK=sdk
  const src='export const initSDK=async()=>{},createInstance=async()=>globalThis.__mirageTestSDK,SepoliaConfigV2={}'
  const hooks=modules.registerHooks({
    resolve(specifier,context,next){
      if(specifier==='/relayer-sdk-js.js')return {shortCircuit:true,url:'data:text/javascript,'+encodeURIComponent(src)}
      return next(specifier,context)
    }
  })
  t.after(()=>{hooks.deregister();delete globalThis.__mirageTestSDK})
  const snapshot=await service.read()
  assert.ok(s.calls.every(c=>c.tag===block.number))
  assert.equal(snapshot.ticketCount,16)
  assert.equal(snapshot.entrants,3)
  assert.deepEqual(snapshot.pools,[70,71,72,73].map(handle))
  assert.equal(snapshot.poker.seat,'B')
  assert.equal(snapshot.poker.card,handle(14))
  await assert.rejects(service.enter(50,4,50),/Choose a runner/)
  await assert.rejects(service.quick(3,2,50),/Choose a table and side/)
  await assert.rejects(service.spin(501),/Choose 10 to 500/)
  assert.equal(inputs.length,0)
  await service.enter(50,3,200)
  await service.quick(2,1,50)
  await service.spin(25)
  assert.deepEqual(inputs.map(i=>i.fields),[[[8,3],[16,200]],[[8,1],[16,50]],[[16,25]]])
  assert.ok(inputs.every(i=>i.contract===target&&i.account===s.owner))
  assert.deepEqual(s.sent.map(tx=>tx.data),[
    abi.encodeFunctionData('enter',[50,handle(100),handle(101),'0xbbcc']),
    abi.encodeFunctionData('quick',[2,handle(100),handle(101),'0xbbcc']),
    abi.encodeFunctionData('spin',[handle(100),'0xbbcc'])
  ])
  await assert.rejects(service.enter(49,3,200),/Betting is closing/)
  assert.equal(s.sent.length,3)
  s.settled=false
  const pending=await service.decrypt(await service.read())
  assert.equal(pending.ticket.payout,null)
  assert.equal(pending.winner,undefined)
  assert.deepEqual(publicRequests,[])
  assert.ok(!privateRequests[0].pairs.some(p=>p.handle===handle(4)||p.handle===handle(60)))
  s.settled=true
  const result=await service.decrypt(snapshot)
  assert.equal(result.balance,10100)
  assert.equal(result.verified,true)
  assert.equal(service.visibleView({...snapshot,entrants:19}),result)
  assert.equal(service.visibleView({...snapshot,balance:handle(999)}),null)
  service.hide()
  assert.equal(service.visibleView(snapshot),null)
  assert.equal(result.winner,2)
  assert.deepEqual(result.ticket,{horse:2,stake:100,payout:200})
  assert.deepEqual(result.poker,{card:2,outcome:2,payout:150})
  assert.deepEqual(result.quick,{side:0,first:3,second:null,stake:20,payout:0,game:2})
  assert.deepEqual(result.spin,{a:1,b:2,c:3,stake:25,payout:0})
  assert.deepEqual(publicRequests,[[handle(60)]])
  assert.equal(privateRequests.length,2)
  const {pairs,addresses,who}=privateRequests[1]
  assert.deepEqual(addresses,[target])
  assert.equal(who,s.owner)
  assert.ok(pairs.every(p=>p.contractAddress===target))
  assert.deepEqual(new Set(pairs.map(p=>p.handle)),new Set(Array.from({length:16},(_,i)=>handle(i+1))))
  assert.equal(await service.verify(49,0,'0xcafe'),false)
  s.verified=false
  await assert.rejects(service.decrypt(snapshot),/Winner proof rejected/)
  assert.equal(s.methods.filter(m=>m==='eth_signTypedData_v4').length,1)
  s.verified=true
  service.endSession()
  assert.equal(service.visibleView(snapshot),null)
  await service.decrypt(snapshot)
  assert.equal(s.methods.filter(m=>m==='eth_signTypedData_v4').length,2)
})
