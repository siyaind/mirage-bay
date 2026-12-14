import {test} from 'node:test'
import assert from 'node:assert/strict'
import {Interface, solidityPacked} from 'ethers'
import {verifySponsoredReceipt as verify,sponsoredGameCalls} from '../src/sponsored-receipt.js'

const account='0x'+'11'.repeat(20),target='0x'+'22'.repeat(20),paymaster='0x'+'33'.repeat(20)
const beneficiary='0x'+'44'.repeat(20),bundler='0x'+'55'.repeat(20)
const hash='0x'+'cc'.repeat(32),blockHash='0x'+'dd'.repeat(32),data='0xa7296e3a'
const accountCode='0xef010077021100bD87b7008E5E1989d0eB38555d0d0000'
const meta={hash,blockHash,blockNumber:200}
const wallet=new Interface(['function execute(address,uint256,bytes)','function executeBatch((address,uint256,bytes)[])'])
const entry=new Interface([
  'function handleOps((address,uint256,bytes,bytes,bytes32,uint256,bytes32,bytes,bytes)[],address)',
  'event UserOperationEvent(bytes32 indexed,address indexed,address indexed,uint256,bool,uint256,uint256)'
])
const execute=(to=target,value=0n,bytes=data)=>wallet.encodeFunctionData('execute',[to,value,bytes])
const batch=(...calls)=>wallet.encodeFunctionData('executeBatch',[calls])
const pack=(a,b)=>solidityPacked(['uint128','uint128'],[a,b])

// Reference userOp hashes from viem/account-abstraction getUserOperationHash,
// independent of the ethers verifier. Cover all three packed EntryPoint versions.
const vectors={
  7:['0x0000000071727de22e5e9d8baf0edac6f37da032','0xccf4325fbb1eb4d314f7ecd42740c530a40cad2ab37829760fe4a84b646be75f',execute()],
  8:['0x4337084d9e255ff0702461cf8895ce9e3b5ff108','0xf3c280128bd2d74503feb641d5027c6108d1edd499a8ab4e6d8d86935fae7785',batch([target,0n,data])],
  9:['0x433709009b8330fda32311df1c2afa402ed8d009','0x532711d6ae65a0b2bc0dd12070156254443bdbeda4cb27a95d1794e744377d49','0x8dd7712f'+execute().slice(2)]
}
function direct(){
  return {hash,account,target,data,
    transaction:{...meta,chainId:11155111n,value:0n,from:account,to:target,data},
    receipt:{...meta,from:account,to:target,status:1,logs:[]}}
}
function bundle(v=7,changes={}){
  const [to,digest,call]=vectors[v]
  const init=v===8?'0x7702'+'00'.repeat(18):'0x'
  const pm=paymaster+pack(50000,10000).slice(2)+'0102'+(v===9?'112233000322e325a297439656':'')
  const op=[account,1,init,call,pack(100000,200000),20000,pack(1,100),pm,'0xaa']
  Object.assign(op,changes.op)
  const event=[digest,account,paymaster,1,true,10000,60000]
  Object.assign(event,changes.event)
  const encoded=entry.encodeEventLog('UserOperationEvent',event)
  const log={...encoded,address:to,transactionHash:hash,blockHash}
  const ops=[op],logs=[log]
  if(changes.other){
    ops.unshift([changes.other,...op.slice(1)])
    logs.unshift({...log,...entry.encodeEventLog('UserOperationEvent',[hash,changes.other,paymaster,1,false,5,4])})
  }
  const f=direct()
  Object.assign(f.transaction,{from:bundler,to,data:entry.encodeFunctionData('handleOps',[ops,beneficiary])})
  Object.assign(f.receipt,{from:bundler,to,logs})
  return {...f,accountCode}
}
test('direct and sponsored success paths with independent ERC-4337 hash vectors',()=>{
  assert.equal(verify(direct()),true)
  for(const version of [7,8,9])assert.equal(verify(bundle(version)),true,'EntryPoint v0.'+version)
  assert.equal(verify(bundle(7,{other:beneficiary})),true)
})
test('requires the exact successful, mined, zero-value Sepolia transaction',()=>{
  for(const f of [direct(),bundle()]){
    for(const [field,value] of Object.entries({account:beneficiary,target:paymaster,data:data+'00',hash:blockHash})){
      assert.equal(verify({...f,[field]:value}),false,field)
    }
    for(const [field,value] of Object.entries({status:0,hash:blockHash,to:paymaster,from:paymaster,blockHash:hash,blockNumber:15})){
      assert.equal(verify({...f,receipt:{...f.receipt,[field]:value}}),false,field)
    }
    for(const [field,value] of Object.entries({chainId:1n,value:1n,hash:blockHash,data:f.transaction.data+'00'})){
      assert.equal(verify({...f,transaction:{...f.transaction,[field]:value}}),false,field)
    }
  }
  assert.equal(verify(null),false)
})
test('rejects other delegates, senders, extra calls, wrong target, value and spliced calldata',()=>{
  for(const code of [undefined,'0x','0xef0100'+beneficiary.slice(2)])assert.equal(verify({...bundle(),accountCode:code}),false)
  for(const call of [execute(paymaster),execute(target,1),execute(target,0,data+'ff'),execute()+'0000',
      '0x12345678'+execute().slice(2),batch([target,0,data],[beneficiary,0,data]),data]){
    assert.equal(verify(bundle(7,{op:{3:call}})),false)
  }
  for(const op of [{0:beneficiary},{1:2},{7:'0x'},{5:20001}])assert.equal(verify(bundle(7,{op})),false)
  assert.equal(verify(bundle(7,{other:account})),false)
})
test('a successful outer transaction alone is insufficient',()=>{
  for(const event of [{0:hash},{1:beneficiary},{2:beneficiary},{3:2},{4:false}]){
    assert.equal(verify(bundle(7,{event})),false)
  }
  const f=bundle()
  const [log]=f.receipt.logs
  for(const logs of [[],[log,log],[{...log,address:target}],[{...log,removed:true}],
      [{...log,transactionHash:blockHash}],[{...log,data:log.data+'00'}],[{...log,topics:[]}]]){
    assert.equal(verify({...f,receipt:{...f.receipt,logs}}),false)
  }
})
test('read-only sponsor inspection derives the wallet and excludes unrelated or batched moves',()=>{
 for(const v of [7,8,9]){
   const tx=bundle(v).transaction
   assert.deepEqual(sponsoredGameCalls(tx,target),[{account,data}])
   assert.deepEqual(sponsoredGameCalls(tx,beneficiary),[])
 }
 const many=bundle(8,{op:{3:batch([target,0,data],[target,0,data])}}).transaction
 assert.deepEqual(sponsoredGameCalls(many,target),[])
 assert.deepEqual(sponsoredGameCalls(direct().transaction,target),[])
})
