// Loopback-only demo of the same Solidity code using local Hardhat mock FHEVM.
// This process handles plaintext. It must never be exposed as a public service.
// Hardhat forks scripts with IPC. Terminate with the parent CLI when the
// local web app closes, even if the parent was stopped programmatically.
if (process.connected) process.once("disconnect",()=>process.exit(0))
const { createServer } = require("node:http")
const { timingSafeEqual, createHash } = require("node:crypto")
const path = require("node:path")
const { ethers, network, fhevm } = require("hardhat")
const { FhevmType } = require("@fhevm/hardhat-plugin")
const {snapshot,userHandles,unpack}=require("../../src/records.cjs")
const host="127.0.0.1", port=Number(process.env.MIRAGE_MOCK_PORT||8547)
const active = h => h && h!==ethers.ZeroHash ? h : ""
const hash = s => createHash("sha256").update(s).digest()
const actions = {read:0,enter:3,settle:1,spin:1,topUp:0,decrypt:0,advance:0,pokerJoin:0,pokerMove:2,pokerTimeout:1,quick:3,verify:2}
const reasons = {
  RoundFull:"This race is full. Join the next round.",
  PokerBusy:"You already have a seat.",
  PokerTurn:"Wait for your opponent to act.",
  PokerAction:"Choose an available action.",
  PokerClosed:"This turn is over. Refresh the table.",
  PokerEarly:"The turn clock is still running.",
  PreviousUnsettled:"Settle your previous ticket first.",
  DuplicateEntry:"You already entered this round.",
  WrongRound:"The round changed. Refresh the ticket.",
  NoTicket:"You don't have a ticket in this round.",
  AlreadyPaid:"That ticket has already settled.",
  StillOpen:"Advance the local round before settlement."
}
class Prompt extends Error {}
function requireLocal(ok, message){ if(!ok)throw new Prompt(message) }
function friendly(error){
  if(error instanceof Prompt)return error.message
  for(const [reason,message] of Object.entries(reasons))
    if(String(error.message).includes(reason)||String(error.message).includes(ethers.id(reason+"()").slice(0,10)))return message
  return "The local mock could not complete this request."
}

async function start(){
  const auth=process.env.MIRAGE_LOCAL_KEY
  requireLocal(auth && auth.length>=16,"The local proxy key is missing or too short.")
  const secret=hash(auth)
  delete process.env.MIRAGE_LOCAL_KEY
  requireLocal(network.name==="hardhat" && !network.config.url && !network.config.forking &&
    network.config.chainId===31337, "Only an in-memory Hardhat environment is supported.")
  requireLocal((await ethers.provider.getNetwork()).chainId===31337n,"Invalid local chain ID.")

  // Version 0.4.2 initializes this in its Hardhat test task only. Reuse that
  // hook without opening an RPC server or discovering the user's test files.
  const plugin=path.dirname(require.resolve("@fhevm/hardhat-plugin"))
  const { fhevmContext }=require(path.join(plugin,"internal/EnvironmentExtender"))
  const local=fhevmContext.get()
  local.setRunningInHHTest()
  await local.deploy()
  requireLocal(fhevm.isMock,"The FHEVM must be in mock mode.")
  const signers=await ethers.getSigners()
  const cup=await ethers.deployContract("MirageCup")
  await cup.waitForDeployment()
  const address=await cup.getAddress()
  await fhevm.assertCoprocessorInitialized(cup,"MirageCup")
  const accounts=signers.slice(2,34)
  const players=new Map()

  async function advance(){
    const next=(Number(await cup.currentRound())+1)*180
    await network.provider.send("evm_setNextBlockTimestamp",[next])
    await network.provider.send("evm_mine")
  }
  // Give the first tester a complete window. Hardhat normally mines only
  // when sending a transaction, so mine at reads as wall time advances.
  await advance()
  let mined=Date.now()
  async function read(account){
    if(Date.now()-mined>2000){
      await network.provider.send("evm_mine")
      mined=Date.now()
    }
    const block=await ethers.provider.getBlock("latest")
    return {address,account,...await snapshot(cup,account,block)}
  }

  async function decrypt(signer){
    const state=await read(signer.address)
    // Never accept a handle, address or decryption scope from the caller.
    const values={}
    for(const [h,n] of userHandles(state)){
      values[h]=await fhevm.userDecryptEuint(FhevmType["euint"+n],h,address,signer)
    }
    const out=unpack(state,values)
    if(state.ticket?.settled){
      const result=await fhevm.publicDecrypt([state.winner])
      out.winner=Number(BigInt(result.abiEncodedClearValues))
      out.verified=await cup.verifyWinner(state.latest,out.winner,result.decryptionProof)
      if(!out.verified)throw new Prompt("Invalid local proof.")
    }
    return out
  }

  async function perform(body){
    const {player,action,args}=body??{}
    requireLocal(typeof player==="string" && /^[a-f0-9]{64}$/i.test(player),"Invalid playground guest.")
    requireLocal(typeof action==="string" && Object.hasOwn(actions,action) &&
      Array.isArray(args) && args.length===actions[action] && args.every(Number.isSafeInteger),
      "Invalid playground request.")
    const id=hash(player.toLowerCase()).toString("hex")
    if(!players.has(id)){
      requireLocal(players.size<accounts.length,"All local guest seats are in use. Restart the local sandbox.")
      players.set(id,accounts[players.size])
    }
    const signer=players.get(id), account=signer.address
    const game=cup.connect(signer)
    const send=async tx=>{
      const receipt=await (await tx).wait()
      mined=Date.now()
      return receipt.hash
    }
    if(action==="read")return read(account)
    if(action==="decrypt")return decrypt(signer)
    if(action==="verify"){
       const [round,claim]=args
       requireLocal(round>0&&round===Number(await cup.latestRound(account))&&claim>=0&&claim<4,"Invalid race claim.")
       const t=await cup.ticket(round,account)
       requireLocal(t.settled,"Settle the ticket first.")
       const result=await fhevm.publicDecrypt([await cup.result(round)])
       try{return await cup.verifyWinner(round,claim,result.decryptionProof)}
       catch{return false}
    }
    if(action==="pokerJoin")return send(game.pokerJoin())
    if(action==="pokerMove"){
       requireLocal(args[0]>0&&args[1]>=0&&args[1]<=3,"Invalid poker action.")
       return send(game.pokerMove(...args))
    }
    if(action==="pokerTimeout"){
       requireLocal(args[0]>0,"Invalid poker hand.")
       return send(game.pokerTimeout(args[0]))
    }
    if(action==="topUp")return send(game.topUp())
    if(action==="advance"){
      await advance()
      mined=Date.now()
      return read(account)
    }
    if(action==="settle"){
      requireLocal(args[0]>0,"Choose a valid round.")
      return send(game.settle(args[0],account))
    }
    const racing=action==="enter", stake=args.at(-1)
    requireLocal(stake>=10 && stake<=500,"Choose 10 to 500 test chips.")
    const input=fhevm.createEncryptedInput(address,account)
    if(action==="quick"){
      requireLocal(args[0]>=0&&args[0]<4&&args[1]>=0&&args[1]<2,"Choose a table and side.")
      input.add8(args[1]);input.add16(stake)
      const {handles,inputProof}=await input.encrypt()
      return send(game.quick(args[0],...handles,inputProof))
    }
    if(racing){
      requireLocal(args[0]>0 && args[1]>=0 && args[1]<4,"Choose a valid round and horse.")
      input.add8(args[1])
    }
    input.add16(stake)
    const {handles,inputProof}=await input.encrypt()
    return send(racing?game.enter(args[0],...handles,inputProof):game.spin(...handles,inputProof))
  }

  // Mock event parsing uses a shared cursor. Serialize all operations across players.
  let serial=Promise.resolve(), queued=0
  const server=createServer(async(req,res)=>{
    const reply=(status,body)=>{
      res.writeHead(status,{"Content-Type":"application/json","Cache-Control":"no-store",
        "X-Content-Type-Options":"nosniff","Cross-Origin-Resource-Policy":"same-origin"})
      res.end(JSON.stringify(body))
    }
    if(req.method!=="POST" || req.url!=="/practice")return reply(404,{error:"Not found."})
    if(req.headers.origin || !timingSafeEqual(secret,hash(req.headers["x-mirage-local"]||"")))
      return reply(403,{error:"Access denied."})
    if(!/^application\/json(?:;|$)/i.test(req.headers["content-type"]||""))
      return reply(415,{error:"Expected JSON."})
    if(queued>=32)return reply(429,{error:"The local test server is busy."})
    let body
    try{
      let size=0
      const chunks=[]
      for await(const chunk of req){
        if((size+=chunk.length)>2048)return reply(413,{error:"Request too large."})
        chunks.push(chunk)
      }
      body=JSON.parse(Buffer.concat(chunks).toString("utf8"))
    }catch{return reply(400,{error:"Invalid JSON."})}
    queued++
    const work=serial.then(()=>perform(body))
    serial=work.catch(()=>{})
    try{reply(200,{data:await work})}
    catch(e){reply(400,{error:friendly(e)})}
    finally{queued--}
  })
  server.requestTimeout=10000
  server.on("error",()=>{console.error("Cannot start local practice on port "+port+".");process.exitCode=1})
  server.listen(port,host,()=>console.log("Mirage Cup playground ready on 127.0.0.1:"+port+" (Hardhat local mock)"))
}

start().catch(e=>{
  console.error(e instanceof Prompt?e.message:"Could not start the local FHEVM playground.")
  process.exitCode=1
})
