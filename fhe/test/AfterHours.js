const assert=require('node:assert/strict')
const {ethers,network,fhevm}=require('hardhat')
const {FhevmType}=require('@fhevm/hardhat-plugin')
const {snapshot,userHandles,unpack}=require('../../src/records.cjs')
describe('Confidential resort tables and public proof checker',function(){
 let alice,bob,cup,addr
 before(async()=>{
    assert.equal(fhevm.isMock,true)
    ;[alice,bob]=await ethers.getSigners()
    cup=await ethers.deployContract('MirageCup')
    await cup.waitForDeployment()
    addr=await cup.getAddress()
    assert((await ethers.provider.getCode(addr)).length<=2+24576*2)
 })
 async function inputs(side,stake){
    const input=fhevm.createEncryptedInput(addr,alice.address)
    input.add8(side);input.add16(stake)
    const {handles,inputProof}=await input.encrypt()
    return [...handles,inputProof]
 }
 const read=async()=>snapshot(cup,alice.address,await ethers.provider.getBlock('latest'))
 async function open(state){
    const values={}
    for(const [h,n] of userHandles(state))values[h]=await fhevm.userDecryptEuint(FhevmType['euint'+n],h,addr,alice)
    return unpack(state,values)
 }
 let funds=10000
 for (let i=0;i<4;i++)it('settles private side game '+i+' from the same balance with player-only access',async()=>{
   for(let side=0;side<2;side++){
     await(await cup.quick(i,...await inputs(side,75))).wait()
     const s=await read()
     const {quick:q,balance}=await open(s)
     assert.equal(q.game,i);assert.equal(q.side,side);assert.equal(q.stake,75)
     const a=q.first,b=q.second
     if(i===0)assert(a>=0&&a<=36&&b===null)
     if(i===1)assert(a>=1&&a<=10&&b===null)
     if(i===2)assert(a>=1&&a<=6&&b>=1&&b<=6)
     if(i===3)assert(a>=0&&a<=9&&b>=0&&b<=9)
     const right=[a>18,a>5,a+b>7,b>a][i]
     const push=i===2?a+b===7:i===3&&a===b
     const gross=push?75:i===0&&!a?0:Number(right)===side?150:0
     assert.equal(q.payout,gross)
     funds+=gross-75
     assert.equal(balance,funds)
     if(!side){
        for(const [h,n] of userHandles(s)){
          await assert.rejects(fhevm.userDecryptEuint(FhevmType['euint'+n],h,addr,bob))
        }
     }
   }
 })
 it('rejects invalid game IDs and treats invalid secret inputs as zero stakes',async()=>{
   await assert.rejects(cup.quick(4,...await inputs(0,100)))
   for(const [side,amount] of [[2,50],[1,501],[0,6]]){
      await (await cup.quick(0,...await inputs(side,amount))).wait()
      const {quick,balance}=await open(await read())
      assert.equal(quick.stake,0);assert.equal(balance,funds)
   }
 })
 it('validates a signed mock winner against the exact onchain round and rejects tampering',async()=>{
   const now=(await ethers.provider.getBlock('latest')).timestamp
   await network.provider.send('evm_setNextBlockTimestamp',[Math.ceil((now+1)/180)*180])
   await network.provider.send('evm_mine')
   const r=await cup.currentRound()
   await(await cup.enter(r,...await inputs(2,40))).wait()
   const s=await read()
   assert(!userHandles(s).has(s.winner))
   assert(s.pools.every(h=>!userHandles(s).has(h)))
   assert.equal(await cup.verifyWinner(r,0,'0x'),false)
   await network.provider.send('evm_increaseTime',[181])
   await(await cup.settle(r,alice.address)).wait()
   const result=await fhevm.publicDecrypt([s.winner])
   const winner=Number(BigInt(result.abiEncodedClearValues))
   assert.equal(await cup.verifyWinner(r,winner,result.decryptionProof),true)
   assert.equal(await cup.verifyWinner(r+1n,winner,result.decryptionProof),false)
   const verify=async(w,p)=>{try{return await cup.verifyWinner(r,w,p)}catch{return false}}
   assert.equal(await verify((winner+1)%4,result.decryptionProof),false)
   const data=ethers.getBytes(result.decryptionProof);data[2]^=1
   assert.equal(await verify(winner,data),false)
 })
})
