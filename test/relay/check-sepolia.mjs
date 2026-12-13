// Read-only check of the public example. No signer, test ETH or relayer permit needed.
// Run from the game root with node test/relay/check-sepolia.mjs.
import {readFile} from 'node:fs/promises'
import assert from 'node:assert/strict'
import {Contract,JsonRpcProvider,getAddress,randomBytes,hexlify} from 'ethers'
import deployment from '../../fhe/scripts/sepolia.cjs'

const manifest=JSON.parse(await readFile('miragecup.json','utf8'))
const sample=JSON.parse(await readFile('src/sepolia-race.json','utf8'))
const endpoint=process.env.SEPOLIA_RPC_URL||'https://ethereum-sepolia-rpc.publicnode.com'
assert.equal(new URL(endpoint).protocol,'https:')
assert.equal(sample.contract,manifest.address)
assert.equal(sample.chainId,11155111)
assert.equal(sample.winnerName,['Ruby Rush','Blue Comet','Gold Dust','Jade Moon'][sample.winnerIndex])
assert.equal(BigInt(sample.abiEncodedClearValues),BigInt(sample.winnerIndex))

const provider=new JsonRpcProvider(endpoint,11155111,{staticNetwork:true,batchMaxCount:1})
try{
  const {contract,round,winnerIndex,handle,decryptionProof}=sample
  await deployment.verifySystems(provider)
  await deployment.verifyDeployment(provider,manifest,contract)
  const cup=new Contract(contract,manifest.abi,provider)
  const acl=new Contract('0xf0Ffdc93b7E186bC2f8CB3dAA75D86d1930A433D',[
    'function persistAllowed(bytes32,address) view returns(bool)',
    'function isAllowedForDecryption(bytes32) view returns(bool)'
  ],provider)
  assert.equal(await cup.result(round),handle)
  assert(await acl.isAllowedForDecryption(handle))
  for(let claim=0;claim<4;claim++){
    let valid
    try{valid=await cup.verifyWinner(round,claim,decryptionProof)}
    catch(e){if(e.code!=='CALL_EXCEPTION')throw e;valid=false}
    assert.equal(valid,claim===winnerIndex)
  }
  const stranger=getAddress(hexlify(randomBytes(20)))
  const entry=await provider.getTransactionReceipt('0x2b6febb7c350c6c5100d3d077159981b8b80b9f1efeca0d2810c852981ce0f96')
  assert.equal(entry.status,1)
  assert.equal(entry.to,contract)
  const player=entry.from
  const ticket=await cup.ticket(round,player)
  assert(ticket.settled)
  for(const field of [ticket.horse,ticket.stake,ticket.payout,await cup.balanceOf(player)]){
    const access=await Promise.all([acl.persistAllowed(field,player),
      acl.persistAllowed(field,contract),acl.persistAllowed(field,stranger),acl.isAllowedForDecryption(field)])
    assert.deepEqual(access,[true,true,false,false])
  }
  for(let i=0;i<4;i++){
    const pool=await cup.pools(round,i)
    const access=await Promise.all([acl.persistAllowed(pool,contract),
      acl.persistAllowed(pool,player),acl.persistAllowed(pool,stranger),acl.isAllowedForDecryption(pool)])
    assert.deepEqual(access,[true,false,false,false])
  }
  console.log('Sepolia verified',sample.winnerName,'in round',round)
  console.log('All three alternate claims rejected. The ticket and balance remain private.')
  console.log('All four encrypted pools deny player, spectator and public access.')
} catch(error) {
  console.error('Live Sepolia check failed.',error.code||error.name)
  process.exitCode=1
} finally {provider.destroy()}
