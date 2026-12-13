const {ethers,fhevm,network}=require("hardhat")
const assert=require("node:assert/strict")

describe("Local gas and FHE operation estimates",()=>{
  it("measures a ticket, spin, settlement and refill for the same player",async()=>{
    assert.equal(fhevm.isMock,true)
    const [p]=await ethers.getSigners()
    const cup=await ethers.deployContract('MirageCup')
    await cup.waitForDeployment()
    const addr=await cup.getAddress()
    const size=ethers.getBytes(await ethers.provider.getCode(addr)).length
    console.log('    MirageCup runtime · '+size+' bytes')
    assert.ok(size<=24576, 'Contract exceeds the EIP-170 runtime limit')
    const pack=async horse=>{
      const input=fhevm.createEncryptedInput(addr,p.address)
      if(horse)input.add8(3)
      input.add16(50)
      const {handles,inputProof}=await input.encrypt()
      return [...handles,inputProof]
    }
    const measure=async(action,tx)=>{
      const receipt=await tx.wait()
      const {globalHCU,maxHCUDepth}=fhevm.computeTransactionHCU(receipt)
      assert.ok(globalHCU>=maxHCUDepth&&maxHCUDepth>0)
      assert.ok(globalHCU<=20_000_000 && maxHCUDepth<=5_000_000,'FHE resource limits exceeded')
      console.log('    '+action+' · '+receipt.gasUsed+' mock gas · '+globalHCU+' HCU · '+maxHCUDepth+' depth')
    }
    const round=await cup.currentRound()+1n
    await network.provider.send("evm_setNextBlockTimestamp",[180*Number(round)])
    await measure('entry',await cup.enter(round,...await pack(true)))
    await measure('slots',await cup.spin(...await pack(false)))
    await network.provider.send("evm_setNextBlockTimestamp",[180*(Number(round)+1)])
    await measure('settle',await cup.settle(round,p.address))
    await measure('refill',await cup.topUp())
  })
})
