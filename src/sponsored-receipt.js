// A successful bundler transaction can include reverted user operations. Match
// both the exact game invocation and its individual EntryPoint result.
import {AbiCoder, Interface, TypedDataEncoder, ZeroAddress, isHexString, keccak256} from 'ethers'

const chainId=11155111n
const entries=new Map([
  ['0x0000000071727de22e5e9d8baf0edac6f37da032',7],
  ['0x4337084d9e255ff0702461cf8895ce9e3b5ff108',8],
  ['0x433709009b8330fda32311df1c2afa402ed8d009',9]
])
// Alchemy Modular Account v2 delegates v1.0.0 and v1.1.0. An arbitrary
// delegate could implement the same selector without executing the call.
const delegates=new Set([
  '0x69007702764179f14f51cdce752f4f775d74e139',
  '0x77021100bd87b7008e5e1989d0eb38555d0d0000'
])
const wallet=new Interface([
  'function execute(address target,uint256 value,bytes data)',
  'function executeBatch((address target,uint256 value,bytes data)[] calls)'
])
const fields=['address sender','uint256 nonce','bytes initCode','bytes callData',
  'bytes32 accountGasLimits','uint256 preVerificationGas','bytes32 gasFees','bytes paymasterAndData']
const types={PackedUserOperation:fields.map(field=>{
  const [type,name]=field.split(' ')
  return {type,name}
})}
const entry=new Interface([
  'function handleOps(('+fields.join(',')+',bytes signature)[] ops,address beneficiary)',
  'event UserOperationEvent(bytes32 indexed userOpHash,address indexed sender,address indexed paymaster,uint256 nonce,bool success,uint256 actualGasCost,uint256 actualGasUsed)'
])
const topic=entry.getEvent('UserOperationEvent').topicHash
const abi=AbiCoder.defaultAbiCoder()
const same=(a,b)=>typeof a==='string'&&typeof b==='string'&&a.toLowerCase()===b.toLowerCase()
const address=a=>isHexString(a,20)&&a!==ZeroAddress

function operationHash(op,delegate,version,verifyingContract){
  const message=op.toObject()
  if(version===7){
    if(message.initCode!=='0x')return null
    const packed=abi.encode(
      ['address','uint256','bytes32','bytes32','bytes32','uint256','bytes32','bytes32'],
      [op.sender,op.nonce,keccak256(op.initCode),keccak256(op.callData),op.accountGasLimits,
        op.preVerificationGas,op.gasFees,keccak256(op.paymasterAndData)])
    return keccak256(abi.encode(['bytes32','address','uint256'],[keccak256(packed),verifyingContract,chainId]))
  }
  // ERC-4337 v0.8+ replaces the 7702 marker with the delegate when hashing.
  if(message.initCode!=='0x'){
    if(!/^0x7702(?:00){0,18}$/.test(message.initCode))return null
    message.initCode=delegate
  }
  // v0.9 excludes the optional paymaster signature and its two-byte length.
  const magic='22e325a297439656'
  const raw=op.paymasterAndData
  if(version===9&&raw.endsWith(magic)){
    const bytes=parseInt(raw.slice(-20,-16),16)
    const end=raw.length-20-2*bytes
    if(end<2+52*2)return null
    message.paymasterAndData=raw.slice(0,end)+magic
  }
  return TypedDataEncoder.hash({name:'ERC4337',version:'1',chainId,verifyingContract},types,message)
}

function bundled(tx,receipt,account,target,data,accountCode){
  const version=entries.get(tx.to.toLowerCase())
  if(!version||!/^0xef0100[0-9a-f]{40}$/i.test(accountCode))return false
  const delegate='0x'+accountCode.slice(8).toLowerCase()
  if(!delegates.has(delegate))return false
  const args=entry.decodeFunctionData('handleOps',tx.data)
  if(!same(entry.encodeFunctionData('handleOps',args),tx.data))return false
  const ops=args.ops
  const index=ops.findIndex(op=>same(op.sender,account))
  if(index<0||ops.some((op,i)=>i!==index&&same(op.sender,account)))return false
  const op=ops[index]
  const paymaster=op.paymasterAndData.slice(0,42)
  if(!address(paymaster)||op.paymasterAndData.length<2+52*2)return false

  const call=[target,0n,data]
  const expected=[wallet.encodeFunctionData('execute',call),wallet.encodeFunctionData('executeBatch',[[call]])]
  // Alchemy prefixes executeUserOp.selector when execution hooks are enabled.
  if(!expected.some(bytes=>op.callData===bytes||op.callData==='0x8dd7712f'+bytes.slice(2)))return false

  const events=receipt.logs.filter(log=>same(log.address,tx.to)&&same(log.topics[0],topic))
  if(events.length!==ops.length)return false
  const log=events[index]
  if(log.removed||!same(log.transactionHash,tx.hash)||!same(log.blockHash,tx.blockHash))return false
  const event=entry.decodeEventLog('UserOperationEvent',log.data,log.topics)
  if(!event.success||event.nonce!==op.nonce||!same(event.sender,account)||!same(event.paymaster,paymaster)||
      !same(event.userOpHash,operationHash(op,delegate,version,tx.to)))return false
  const canonical=entry.encodeEventLog('UserOperationEvent',event)
  return same(log.data,canonical.data)&&log.topics.length===canonical.topics.length&&
    canonical.topics.every((value,i)=>same(value,log.topics[i]))
}

// Inputs are ethers v6 TransactionResponse and TransactionReceipt from the
// same Sepolia RPC. Bundles also require eth_getCode(account, receipt.blockNumber).
export function verifySponsoredReceipt(input){
  try{
    const {transaction:tx,receipt,account,target,data,hash,accountCode}=input
    if(!address(account)||!address(target)||!address(tx.from)||!address(tx.to)||
        !isHexString(data,true)||data.length<10||!isHexString(hash,32)||
        !same(receipt.hash,hash)||!same(tx.hash,hash)||receipt.status!==1||
        !isHexString(tx.blockHash,32)||!same(receipt.blockHash,tx.blockHash)||
        !Number.isSafeInteger(receipt.blockNumber)||receipt.blockNumber<=0||tx.blockNumber!==receipt.blockNumber||
        !same(receipt.to,tx.to)||!same(receipt.from,tx.from)||tx.chainId!==chainId||tx.value!==0n)return false
    if(same(tx.to,target))return same(tx.from,account)&&same(tx.data,data)
    return bundled(tx,receipt,account,target,data,accountCode)
  }catch{
    return false
  }
}

// A read-only inspector must derive the call from the mined transaction,
// not trust a success label supplied by a wallet, query string or receipt file.
export function sponsoredGameCalls(tx,target){
  if(!entries.has(tx.to?.toLowerCase()))return []
  const {ops}=entry.decodeFunctionData('handleOps',tx.data)
  return Array.from(ops).flatMap(op=>{
    try{
      const bytes=op.callData.startsWith('0x8dd7712f')?'0x'+op.callData.slice(10):op.callData
      const fn=wallet.parseTransaction({data:bytes})
      const calls=fn.name==='execute'?[fn.args]:fn.args[0]
      if(calls.length!==1||!same(calls[0][0],target)||calls[0][1]!==0n)return []
      return [{account:op.sender,data:calls[0][2]}]
    }catch{return []}
  })
}
