const assert = require("node:assert/strict")
const { ethers, fhevm, network } = require("hardhat")
const { FhevmType: type } = require("@fhevm/hardhat-plugin")
const zero = ethers.ZeroHash
const nextRound = async () => {
  const {timestamp} = await ethers.provider.getBlock("latest")
  await network.provider.send("evm_setNextBlockTimestamp", [(Math.floor(timestamp/180)+1)*180])
  await network.provider.send("evm_mine")
}

describe("MirageCup · local Zama coprocessor mock", () => {
  let cup, addr, alice, bob, watcher, round
  before(async () => {
    assert.equal(fhevm.isMock,true, "These tests require the local Hardhat network")
    ;[alice,bob,watcher] = await ethers.getSigners()
  })
  beforeEach(async () => {
    cup = await ethers.deployContract("MirageCup")
    await cup.waitForDeployment()
    addr = await cup.getAddress()
    await fhevm.assertCoprocessorInitialized(cup, "MirageCup")
    await nextRound()
    round = await cup.currentRound()
  })
  // After an initial compile Hardhat sometimes returns the ABI error selector
  // without decoding the name. In either case assert the exact contract error.
  const failsWith = name => err => {
    const raw=err?.data?.data??err?.data
    const selector=cup.interface.getError(name).selector
    if(typeof raw==="string"&&raw.startsWith("0x"))return raw===selector
    return String(err.message).includes(selector)||String(err.message).includes(name+"()")
  }
  const decode = (p,size,h)=>fhevm.userDecryptEuint(type["euint"+size], h, addr, p)
  const balance = async p=>decode(p,64,await cup.balanceOf(p.address))
  const draw = async r=>fhevm.publicDecryptEuint(type.euint8,await cup.result(r))
  const pack = async (p,horse,stake) => {
    const input=fhevm.createEncryptedInput(addr,p.address)
    if (horse!==undefined) input.add8(horse)
    input.add16(stake)
    const {handles,inputProof}=await input.encrypt()
    return [...handles,inputProof]
  }
  async function play(p,horse,stake,r=round){
    return (await cup.connect(p).enter(r, ...await pack(p,horse,stake))).wait()
  }
  async function spin(p,stake) {
    await (await cup.connect(p).spin(...await pack(p,undefined,stake))).wait()
    return cup.lastSpin(p.address)
  }

  it("shares one hidden winner without exposing picks, balances or stakes", async () => {
    await play(alice,2,125)
    const handle=await cup.result(round)
    assert.notEqual(handle,zero)
    await play(bob,1,100)
    assert.equal(await cup.result(round),handle)
    assert.equal(await cup.latestRound(alice.address),round)
    for(const [p,amount,pick] of [[alice,125n,2n],[bob,100n,1n]]){
      const t=await cup.ticket(round,p.address)
      assert.equal(await decode(p,8,t.horse),pick)
      assert.equal(await decode(p,16,t.stake),amount)
      assert.equal(t.payout,zero)
      assert.equal(t.settled,false)
      assert.equal(await balance(p),10000n-amount)
      await assert.rejects(decode(p,8,handle))
    }
    const own=await cup.ticket(round,alice.address)
    await assert.rejects(decode(bob,8,own.horse))
    await assert.rejects(decode(bob,16,own.stake))
    await assert.rejects(decode(bob,64,await cup.balanceOf(alice.address)))
    await assert.rejects(draw(round))
    await assert.rejects(cup.settle(round,alice.address),failsWith("StillOpen"))
    await nextRound()
    await assert.rejects(draw(round))
    await assert.rejects(cup.settle(round,watcher.address),failsWith("NoTicket"))
    await (await cup.connect(watcher).settle(round,bob.address)).wait()
    const winner=await draw(round)
    assert.ok(winner>=0n&&winner<4n)
    await (await cup.connect(watcher).settle(round,alice.address)).wait()
    assert.equal(await draw(round),winner)
    for(const [p,amount,pick] of [[alice,125n,2n],[bob,100n,1n]]){
      const t=await cup.ticket(round,p.address)
      // Each backed horse exceeds one quarter of this pool.
      const paid=pick===winner?amount*2n:0n
      assert.equal(t.settled,true)
      assert.equal(await decode(p,64,t.payout),paid)
      assert.equal(await balance(p),10000n-amount+paid)
      await assert.rejects(decode(watcher,64,t.payout))
      await assert.rejects(cup.settle(round,p.address),failsWith("AlreadyPaid"))
    }
    assert.equal(await cup.balanceOf(watcher.address),zero)
  })
  it("pays a 25% share at 4× gross, independent of who requests settlement", async()=>{
    const players=(await ethers.getSigners()).slice(0,4)
    for(let i=0;i<4;i++) await play(players[i],i,500)
    await nextRound()
    for(const p of players) await (await cup.connect(bob).settle(round,p.address)).wait()
    const winner=Number(await draw(round))
    for(let i=0;i<4;i++) assert.equal(await balance(players[i]),i===winner?11500n:9500n)
  })
  it("enforces proof binding and rejects late, duplicate and unresolved cross-round entries", async()=>{
    const args=await pack(alice,0,100)
    await assert.rejects(cup.connect(bob).enter(round,...args))
    await assert.rejects(cup.enter(round,zero,zero,"0x"),failsWith("MissingProof"))
    await assert.rejects(cup.enter(round+1n,...args),failsWith("WrongRound"))
    await (await cup.enter(round,...args)).wait()
    await assert.rejects(cup.enter(round,...args),failsWith("DuplicateEntry"))
    await nextRound()
    await assert.rejects(cup.enter(round,...args),failsWith("WrongRound"))
    await assert.rejects(play(alice,1,120,round+1n),failsWith("PreviousUnsettled"))
    await (await cup.settle(round,alice.address)).wait()
    await play(alice,1,120,round+1n)
    assert.equal(await cup.latestRound(alice.address),round+1n)
    assert.notEqual(await cup.result(round+1n),await cup.result(round))
    await assert.rejects(draw(round+1n))
  })
  it("accepts encrypted invalid amounts and out-of-bounds horses as zero-stake tickets",async()=>{
    const players=(await ethers.getSigners()).slice(0,5)
    const bad=[[4,10],[255,500],[1,9],[0,501],[2,65535]]
    for(const [i,p] of players.entries()){
      await play(p,...bad[i])
      const t=await cup.ticket(round,p.address)
      assert.notEqual(t.stake,zero)
      assert.equal(await decode(p,16,t.stake),0n)
      assert.equal(await balance(p),10000n)
    }
    await nextRound()
    for(const p of players){
      await (await cup.settle(round,p.address)).wait()
      assert.equal(await balance(p),10000n)
    }
  })
  it("enforces a single confidential balance through spins, tickets and settlement",async()=>{
    await play(alice,2,10)
    let total=9990n
    for(const requested of [50,100,500,0,501]){
      const s=await spin(alice,requested)
      const picks=[]
      for(const h of [s.a,s.b,s.c]) picks.push(await decode(alice,8,h))
      assert.ok(picks.every(v=>v>=0n&&v<4n))
      const stake=await decode(alice,16,s.stake)
      assert.equal(stake,requested<10||requested>500?0n:BigInt(requested))
      const multiplier=[0n,6n,1n,0n][new Set(picks).size]
      assert.equal(await decode(alice,64,s.payout),stake*multiplier)
      total+=stake*(multiplier-1n)
      assert.equal(await balance(alice),total)
      await assert.rejects(decode(bob,8,s.a))
      await assert.rejects(decode(bob,64,s.payout))
    }
    await (await cup.topUp()).wait()
    assert.equal(await balance(alice),total)
    await assert.rejects(draw(round))
    await nextRound()
    await (await cup.connect(bob).settle(round,alice.address)).wait()
    assert.equal(await balance(alice),total+((await draw(round))===2n?20n:0n))
  })
  it("zeroes overdrawn stakes and privately restores a depleted balance",async()=>{
    // Local-fixture shortcut: move a player-owned encrypted zero into the
    // balanceOf mapping (storage slot 0). No mint/admin code in MirageCup.
    const s=await spin(alice,0)
    assert.equal(await decode(alice,64,s.payout),0n)
    const slot=ethers.keccak256(ethers.AbiCoder.defaultAbiCoder().encode(
      ["address","uint256"],[alice.address,0]))
    await network.provider.send("hardhat_setStorageAt",[addr,slot,s.payout])
    assert.equal(await balance(alice),0n)
    await play(alice,1,10)
    const t=await cup.ticket(round,alice.address)
    assert.equal(await decode(alice,16,t.stake),0n)
    assert.equal(await balance(alice),0n)
    const unfunded=await spin(alice,500)
    assert.equal(await decode(alice,16,unfunded.stake),0n)
    assert.equal(await balance(alice),0n)
    await (await cup.topUp()).wait()
    assert.equal(await balance(alice),10000n)
    await assert.rejects(decode(bob,64,await cup.balanceOf(alice.address)))
  })
})
