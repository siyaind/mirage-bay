import {test} from 'node:test'
import assert from 'node:assert/strict'
import {Interface,toBeHex} from 'ethers'
import {expectedReturn,receiptChecks,checkPoker} from '../src/result-check.js'
import {verifyTrace,inspectPlay,checkPrivate,readArchive} from '../src/execution.js'

test('all 64 reel outcomes and tampered payouts',()=>{
 for(let a=0;a<4;a++)for(let b=0;b<4;b++)for(let c=0;c<4;c++){
   const spin={a,b,c,stake:20,payout:a===b&&b===c?120:a===b||a===c||b===c?20:0}
   assert.equal(receiptChecks(null,{spin})[0].valid,true)
   spin.payout++
   assert.equal(receiptChecks(null,{spin})[0].valid,false)
 }
 assert.equal(expectedReturn('spin',{a:0,b:0,c:4,stake:25}),null)
})

test('all wheel pockets, dealer draws, dice and point duels for both sides',()=>{
 for(const side of [0,1]){
   const get=(game,first,second)=>expectedReturn('quick',{side,game,stake:50,first,second})
   for(let n=0;n<37;n++)assert.equal(get(0,n),n>0&&(side?n>18:n<=18)?100:0)
   for(let n=1;n<=10;n++)assert.equal(get(1,n),(side?n>=6:n<=5)?100:0)
   for(let a=1;a<=6;a++)for(let b=1;b<=6;b++)
     assert.equal(get(2,a,b),a+b===7?50:(side?a+b>7:a+b<7)?100:0)
   for(let a=0;a<10;a++)for(let b=0;b<10;b++)
     assert.equal(get(3,a,b),a===b?50:(side?a<b:a>b)?100:0)
 }
 assert.equal(expectedReturn('quick',{game:0,first:8,side:0,stake:0}),0)
 assert.equal(expectedReturn('quick',{game:0,first:8,side:0,stake:501}),null)
})

test('poker rejects impossible claims without asking for the other card',()=>{
 const a={seat:'A',phase:6},win={card:1,outcome:2,payout:200}
 assert.ok(checkPoker(a,win))
 assert.ok(!checkPoker(a,{...win,card:0}))
 assert.ok(!checkPoker(a,{...win,payout:25}))
 assert.ok(!checkPoker(a,{card:2,outcome:1,payout:0}))
 assert.ok(checkPoker({...a,phase:8},{...win,payout:150}))
 assert.ok(!checkPoker({...a,phase:7},{...win,payout:150}))
 assert.ok(checkPoker({...a,phase:9},{outcome:0,payout:100}))
})

const handle=n=>toBeHex(n,32)
test('a draw must feed the recorded payout and balance from the correct executor and game',()=>{
 const game='0x'+'1'.repeat(40)
 const emitter='0x92c920834ec8941d2c77d188936e1f7a6f49c127'
 const abi=new Interface(['event FheRand(address indexed caller,uint8,bytes16,bytes32)',
 'event FheAdd(address indexed caller,bytes32,bytes32,bytes1,bytes32)'])
 const log=(name,...args)=>({address:emitter,...abi.encodeEventLog(name,[game,...args])})
 const logs=[log('FheRand',2,toBeHex(3,16),handle(1)),
   log('FheAdd',handle(1),handle(2),'0x00',handle(3)),
   log('FheAdd',handle(4),handle(3),'0x00',handle(5))]
 const trace=(ls,player=game)=>verifyTrace({logs:ls},player,[handle(1)],handle(3),handle(5),handle(2))
 trace(logs)
 assert.throws(()=>trace(logs.slice(1)))
 assert.throws(()=>trace(logs.slice(0,2)))
 assert.throws(()=>trace(logs,'0x'+'2'.repeat(40)))
 assert.throws(()=>trace([{...logs[0],address:game},...logs.slice(1)]))
 assert.throws(()=>trace([logs[0],log('FheAdd',handle(1),handle(2),'0x01',handle(3)),logs[2]]))
})
test('private checks use read-only ACL calls on every field and reject mixed visibility',async()=>{
 const queries=[]
 const acl=new Interface(['function isAllowedForDecryption(bytes32) view returns(bool)'])
 const provider={call:async({to,data})=>{
   assert.equal(to,'0xf0Ffdc93b7E186bC2f8CB3dAA75D86d1930A433D')
   const h=acl.decodeFunctionData('isAllowedForDecryption',data)[0]
   queries.push(h)
   return handle(h===handle(3)?1:0)
 }}
 await checkPrivate(provider,[handle(1),handle(2)])
 assert.deepEqual(queries,[handle(1),handle(2)])
 await assert.rejects(checkPrivate(provider,[handle(1),handle(3)]),/public decryption/)
 await assert.rejects(checkPrivate(provider,[handle(0)]))
 await assert.rejects(checkPrivate(provider,[]))
})
test('refuse a missing hash or wrong network before inspecting a game',async()=>{
 await assert.rejects(inspectPlay('0x123'),/transaction hash/)
 await assert.rejects(inspectPlay(handle(1),'Slots',{getNetwork:async()=>({chainId:1n})},{}),/Sepolia/)
})

test('archive fallback retries only RPC outages and never accepts a failed privacy check',async()=>{
 const calls=[]
 const unavailable=Object.assign(Error('historical state unavailable'),{code:'UNKNOWN_ERROR'})
 assert.equal(await readArchive(async provider=>{
   calls.push(provider)
   if(calls.length===1)throw unavailable
   return true
 }),true)
 assert.equal(calls.length,2)
 assert.notEqual(calls[0],calls[1])
 assert.ok(calls.every(p=>p.destroyed))
 let attempts=0
 await assert.rejects(readArchive(async()=>{attempts++;throw Error('public decryption')}),/public decryption/)
 assert.equal(attempts,1)
 attempts=0
 await assert.rejects(readArchive(async()=>{attempts++;throw unavailable}),/historical state/)
 assert.equal(attempts,2)
})
