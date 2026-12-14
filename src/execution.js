// Verify public ciphertext dependencies against a Sepolia node. No keys,
// plaintext, game backend, receipt-specific URLs or wallet requests here.
import {Contract, Interface, JsonRpcProvider, isHexString, keccak256} from 'ethers'
import {verifySponsoredReceipt, sponsoredGameCalls} from './sponsored-receipt.js'
import {examples,dealHash} from './examples.js'

const aclAddress='0xf0Ffdc93b7E186bC2f8CB3dAA75D86d1930A433D'
const executor='0x92c920834ec8941d2c77d188936e1f7a6f49c127'
const host=new Interface([
 'event FheRand(address indexed caller,uint8 randType,bytes16 seed,bytes32 result)',
 'event FheRandBounded(address indexed caller,uint256 upperBound,uint8 randType,bytes16 seed,bytes32 result)',
 'event FheIfThenElse(address indexed caller,bytes32 control,bytes32 yes,bytes32 no,bytes32 result)',
 'event Cast(address indexed caller,bytes32 ct,uint8 toType,bytes32 result)',
 'event FheNot(address indexed caller,bytes32 ct,bytes32 result)',
 ...['Add','Sub','Eq','Gt','Ge','BitAnd','BitOr','Mul','Rem'].map(name=>
   'event Fhe'+name+'(address indexed caller,bytes32 lhs,bytes32 rhs,bytes1 scalarByte,bytes32 result)')
])
const tables=['Roulette','Blackjack','Craps','Baccarat']
function requireMatch(ok,message='The encrypted calculation does not match the stored game receipt.'){
 if(!ok)throw Error(message)
}
function graph(receipt,target){
 const ops=new Map(),random=[]
 for(const log of receipt.logs){
   if(log.address.toLowerCase()!==executor)continue
   const op=host.parseLog(log)
   if(!op||op.args.caller!==target)continue
   const {args,name}=op
   if(name.startsWith('FheRand'))random.push(args.result)
   ops.set(args.result,{args,name})
 }
 function depends(output,source){
   const todo=[output],seen=new Set()
   while(todo.length){
     const h=todo.pop()
     if(h===source)return true
     if(!h||seen.has(h))continue
     seen.add(h)
     const a=ops.get(h)?.args
     if(a)todo.push(a.ct,a.lhs,a.scalarByte==='0x00'?a.rhs:null,a.control,a.yes,a.no)
   }
   return false
 }
 function draws(values){
   requireMatch(random.length===values.length&&new Set(random).size===values.length)
   values.forEach((v,i)=>requireMatch(depends(v,random[i])))
 }
 return {ops,depends,draws}
}
export function verifyTrace(receipt,target,values,payout,balance,stake){
 const {ops,depends,draws}=graph(receipt,target)
 draws(values)
 requireMatch(ops.get(balance)?.name==='FheAdd'&&depends(balance,payout)&&depends(payout,stake))
 for(const v of values)requireMatch(depends(payout,v))
}

async function mined(provider,cup,hash){
 const [transaction,receipt]=await Promise.all([provider.getTransaction(hash),provider.getTransactionReceipt(hash)])
 requireMatch(transaction&&receipt&&receipt.status===1,'No successful Sepolia transaction found for this hash.')
 const target=cup.target,direct=transaction.to===target
 const calls=direct?[{account:transaction.from,data:transaction.data}]:sponsoredGameCalls(transaction,target)
 requireMatch(calls.length===1,'Choose a transaction with one supported Mirage Bay move.')
 const {account,data}=calls[0]
 const accountCode=direct?null:await provider.getCode(account,receipt.blockNumber)
 requireMatch(verifySponsoredReceipt({transaction,receipt,hash,account,target,data,accountCode}),
    'Could not confirm the exact game call or its user operation.')
 const call=cup.interface.parseTransaction({data})
 requireMatch(call&&cup.interface.encodeFunctionData(call.name,call.args)===data,'Unknown game call.')
 return {receipt,account,call,tag:{blockTag:receipt.blockNumber},paymaster:!direct}
}

async function inspectPoker(provider,cup,move){
 const id=move.call.args[0]
 const h=await cup.pokerHands(id,move.tag)
 if(h.phase!==6n)return null
 const result=graph(move.receipt,cup.target)
 for(const code of [h.outcomeA,h.outcomeB,h.payoutA,h.payoutB]){
   requireMatch(result.depends(code,h.cardA)&&result.depends(code,h.cardB))
 }
 // Hand IDs are permanent. The supplied demonstration also traces each rank
 // back to the two draws on the earlier deal, independently of the showdown.
 const example=move.receipt.hash===examples['Cipher Poker']
 if(example){
   const deal=await mined(provider,cup,dealHash)
   requireMatch(deal.call.name==='pokerJoin'&&deal.account===h.b&&deal.tag.blockTag<move.tag.blockTag)
   const start=await cup.pokerHands(id,deal.tag)
   requireMatch(start.phase===2n&&start.cardA===h.cardA&&start.cardB===h.cardB)
   graph(deal.receipt,cup.target).draws([h.cardA,h.cardB])
 }
 return {name:'Cipher Poker',description:example?'Two encrypted draws feed both hidden cards and both showdown results.':'Both encrypted cards feed the showdown results and payouts.',handles:[h.outcomeA,h.outcomeB,h.cardA,h.cardB,h.payoutA,h.payoutB]}
}

async function inspectDraw(cup,move){
 const {receipt,call,account,tag}=move
 const spin=call.name==='spin'
 const [r,balance]=await Promise.all([spin?cup.lastSpin(account,tag):cup.lastQuick(account,tag),cup.balanceOf(account,tag)])
 const name=spin?'Slots':tables[Number(r.game)]
 requireMatch(spin||r.game===call.args[0])
 const event=receipt.logs.filter(l=>l.address===cup.target).map(l=>cup.interface.parseLog(l))
   .filter(l=>l?.name===(spin?'Spun':'Played')&&l.args.player===account)
 requireMatch(event.length===1&&(spin||event[0].args.game===r.game))
 const handles=spin?[r.a,r.b,r.c]:r.game>=2n?[r.first,r.second]:[r.first]
 verifyTrace(receipt,cup.target,handles,r.payout,balance,r.stake)
 return {name,handles:[...handles,r.payout,r.stake,...(spin?[]:[r.side])],description:(handles.length===1?'One encrypted draw feeds':handles.length+' encrypted draws feed')+' the payout and balance update.'}
}

// No public-decrypt call or wallet signature. A public handle fails the privacy check.
export async function checkPrivate(provider,handles){
 const acl=new Contract(aclAddress,['function isAllowedForDecryption(bytes32) view returns(bool)'],provider)
 requireMatch(handles.length>0&&handles.every(h=>isHexString(h,32)&&BigInt(h)!==0n))
 const open=await Promise.all(handles.map(h=>acl.isAllowedForDecryption(h)))
 requireMatch(!open.some(Boolean),'At least one receipt field is open to public decryption.')
}

// Retry an unavailable archive with a fresh provider. Never mix reads from
// two nodes in one trace or retry a failed receipt, ACL or bytecode check.
export async function readArchive(read){
 const urls=['https://sepolia.gateway.tenderly.co','https://ethereum-sepolia-rpc.publicnode.com']
 for(const url of urls){
   const provider=new JsonRpcProvider(url,11155111,{batchMaxCount:1})
   try{return await read(provider)}
   catch(e){
     const unavailable=['SERVER_ERROR','NETWORK_ERROR','TIMEOUT'].includes(e.code)||
       (e.code&&/historical state|missing trie node|archive requests|state not available/i.test(e.message))
     if(!unavailable||url===urls.at(-1))throw e
   }finally{provider.destroy()}
 }
}

export async function inspectPlay(hash,expected,provider,manifest){
 requireMatch(isHexString(hash,32),'Enter a 66-character Sepolia transaction hash.')
 const m=manifest||await (await fetch('/miragecup.json',{cache:'no-store'})).json()
 if(!provider)return readArchive(rpc=>inspectPlay(hash,expected,rpc,m))
 requireMatch((await provider.getNetwork()).chainId===11155111n,'Use Ethereum Sepolia.')
 const cup=new Contract(m.address,m.abi,provider)
 const move=await mined(provider,cup,hash.toLowerCase())
 const block=move.receipt.blockNumber
 const code=await provider.getCode(cup.target,block)
 requireMatch(code!=='0x'&&keccak256(code)===keccak256(m.deployedBytecode),'Unexpected game bytecode.')
 const method=move.call.name
 let result
 if(method==='spin'||method==='quick')result=await inspectDraw(cup,move)
 else if(method==='pokerMove')result=await inspectPoker(provider,cup,move)
 if(!result)result={name:({enter:'Derby entry',settle:'Derby settlement',pokerJoin:'Poker seat',pokerMove:'Poker move',pokerTimeout:'Poker timeout',topUp:'Refill'})[method],description:'Contract call confirmed. This check covers the transaction only.'}
 requireMatch(result.name&&(!expected||expected===result.name),'This transaction belongs to a different game.')
 // Gas receipts are a separate claim and remain useful for direct calls.
 if(expected&&result.handles)await checkPrivate(provider,result.handles)
 return {name:result.name,description:result.description,block,hash,paymaster:move.paymaster}
}
