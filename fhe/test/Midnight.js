const assert=require('node:assert/strict')
const {ethers,network,fhevm}=require('hardhat')
const {FhevmType}=require('@fhevm/hardhat-plugin')

describe('Midnight Derby · encrypted pool pricing',function(){
  let cup,round,players
  const zero=ethers.ZeroHash
  const rndEvents=receipt=>fhevm.parseCoprocessorEvents(receipt.logs).filter(e=>e.eventName==='FheRandBounded')
  const ownerValue=(signer,size,h)=>fhevm.userDecryptEuint(FhevmType['euint'+size],h,cup.target,signer)
  const publicValue=(size,h)=>fhevm.publicDecryptEuint(FhevmType['euint'+size],h)
  // Only test fixtures can inspect unshared values via the local debugger.
  // The owner and public APIs below must still reject every pool handle.
  const mockValue=(size,h)=>fhevm.debugger.decryptEuint(FhevmType['euint'+size],h)
  const next=async()=>{
    const start=(Number(await cup.currentRound())+1)*180
    await network.provider.send('evm_setNextBlockTimestamp',[start])
    await network.provider.send('evm_mine')
  }
  const enter=async(index,horse,stake)=>{
    const who=players[index],input=fhevm.createEncryptedInput(cup.target,who.address)
    input.add8(horse);input.add16(stake)
    const {handles,inputProof}=await input.encrypt()
    return (await cup.connect(who).enter(round,...handles,inputProof)).wait()
  }
  const settle=async index=>{
    const who=players[index]
    await (await cup.connect(players[7]).settle(round,who.address)).wait()
    const {payout}=await cup.ticket(round,who.address)
    return ownerValue(who,64,payout)
  }
  const pools=()=>Promise.all([0,1,2,3].map(i=>cup.pools(round,i)))
  const privatePools=async handles=>{
    for(const h of handles){
      assert.notEqual(h,zero)
      await assert.rejects(publicValue(16,h))
      for(const p of players.slice(0,2))await assert.rejects(ownerValue(p,16,h))
    }
  }

  before(async()=>{
    assert.equal(fhevm.isMock,true)
    players=await ethers.getSigners()
  })
  beforeEach(async()=>{
    cup=await ethers.deployContract('MirageCup')
    await cup.waitForDeployment()
    await next()
    round=await cup.currentRound()
  })

  it('rotates weather and weights, using exactly one shared 16-way draw per round',async()=>{
    for(let k=0;k<4;k++){
      const weather=Number(round%4n)
      assert.equal(Number(await cup.weather(round)),weather)
      for(let i=0;i<4;i++){
        assert.equal(Number(await cup.weight(round,i)),[6,5,3,2][(i+4-weather)%4])
      }
      assert.equal(await cup.weight(round,4),0n)
      const events=rndEvents(await enter(0,0,35))
      assert.equal(events.length,1)
      assert.equal(events[0].args[1],16n)
      const raw=events[0].args[4]
      const handle=await cup.result(round)
      assert.equal(rndEvents(await enter(1,1,15)).length,0)
      assert.equal(await cup.result(round),handle)
      await assert.rejects(publicValue(8,handle))
      await assert.rejects(publicValue(8,raw))
      await next()
      await settle(1);await settle(0)
      const n=Number(await mockValue(8,raw))
      const expected=((n<6?0:n<11?1:n<14?2:3)+weather)%4
      assert.equal(Number(await publicValue(8,handle)),expected)
      await assert.rejects(publicValue(8,raw))
      round=await cup.currentRound()
    }
  })

  it('updates every lane uniformly, counts submitted seats and never grants pool access',async()=>{
    assert.equal(await cup.entrants(round),0n)
    await enter(0,0,123)
    const first=await pools()
    await privatePools(first)
    await enter(1,3,222)
    const second=await pools()
    await enter(2,2,501)
    const third=await pools()
    for(let i=0;i<4;i++){
      assert.notEqual(first[i],second[i])
      assert.notEqual(second[i],third[i])
      assert.equal(await mockValue(16,third[i]),[123n,0n,0n,222n][i])
    }
    assert.equal(await cup.entrants(round),3n)
    await next()
    assert.equal(await settle(2),0n)
    await settle(1);await settle(0)
    await privatePools(first)
    await privatePools(third)
    assert.deepEqual(await pools(),third)
    assert.equal(await cup.entrants(await cup.currentRound()),0n)
  })

  it('prices exact tier boundaries, either side of each boundary, and multiple winners',async()=>{
    // A zero ticket seals the random draw. The mock-only debugger enables a
    // deterministic fixture for every share threshold without adding any
    // production input to choose the winner, runner weights or stake totals.
    for(const [backing,total,multiple] of [[100,800,8],[101,800,6],[100,600,6],[101,600,4],[100,400,4],[101,400,2],[100,100,2]]){
      await enter(0,0,0)
      const winner=Number(await mockValue(8,await cup.result(round)))
      await enter(1,winner,40)
      await enter(2,winner,backing-40)
      let rest=total-backing, player=3
      while(rest>0){
        const stake=Math.min(480,rest)
        await enter(player++,(winner+1)%4,stake)
        rest-=stake
      }
      await next()
      assert.equal(await settle(2),BigInt((backing-40)*multiple))
      assert.equal(await settle(1),BigInt(40*multiple))
      assert.equal(await settle(0),0n)
      for(let i=3;i<player;i++)assert.equal(await settle(i),0n)
      round=await cup.currentRound()
    }
  })

  it('caps at 20 seats and prices a 10,000-chip pool without uint16 wraparound',async()=>{
    assert.equal(await cup.CAPACITY(),20n)
    await enter(0,0,500)
    const winner=Number(await mockValue(8,await cup.result(round)))
    for(let i=1;i<20;i++)await enter(i,winner,500)
    assert.equal(await cup.entrants(round),20n)
    assert.equal(await mockValue(16,await cup.pools(round,winner)),winner===0?10000n:9500n)
    const extra=new ethers.VoidSigner('0x0000000000000000000000000000000000000101',ethers.provider)
    const selector=cup.interface.getError('RoundFull').selector
    await assert.rejects(cup.connect(extra).enter.staticCall(round,zero,zero,'0x'),err=>{
      const raw=err?.data?.data??err?.data
      return raw===selector||String(err.message).includes('RoundFull()')||String(err.message).includes(selector)
    })
    await next()
    assert.equal(await settle(1),1000n)
    assert.equal(await settle(19),1000n)
    assert.equal(await cup.entrants(round),20n)
  })
})
