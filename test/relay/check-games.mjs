// Read-only, no private keys or relayer needed.
import {readFile} from 'node:fs/promises'
import assert from 'node:assert/strict'
import {checkSignatures} from '../../src/public-outcome.js'
import {JsonRpcProvider} from 'ethers'
import {examples} from '../../src/examples.js'
import {inspectPlay} from '../../src/execution.js'
const manifest=JSON.parse(await readFile('miragecup.json','utf8'))
const provider=new JsonRpcProvider('https://ethereum-sepolia-rpc.publicnode.com',11155111,{batchMaxCount:1})
try{
 const derby=JSON.parse(await readFile('src/sepolia-race.json','utf8'))
 assert(await checkSignatures(provider,[derby.handle],derby.abiEncodedClearValues,derby.decryptionProof))
 const falseClaim='0x'+((derby.winnerIndex+1)%4).toString(16).padStart(64,'0')
 assert(!await checkSignatures(provider,[derby.handle],falseClaim,derby.decryptionProof))
 console.log('KMS signature verified. Altered value rejected.')
 for(const [game,hash] of Object.entries(examples)){
   const r=await inspectPlay(hash,game,provider,manifest)
   console.log(game,r.block,r.description)
 }
}finally{provider.destroy()}
