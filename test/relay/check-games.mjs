// Read-only, no private keys or relayer needed.
import {readFile} from 'node:fs/promises'
import assert from 'node:assert/strict'
import {Contract,JsonRpcProvider} from 'ethers'
import {examples} from '../../src/examples.js'
import {inspectPlay} from '../../src/execution.js'
const manifest=JSON.parse(await readFile('miragecup.json','utf8'))
const provider=new JsonRpcProvider('https://ethereum-sepolia-rpc.publicnode.com',11155111,{batchMaxCount:1})
try{
 const kms=new Contract('0xbE0E383937d564D7FF0BC3b46c51f0bF8d5C311A',[
   'function verifyDecryptionEIP712KMSSignatures(bytes32[],bytes,bytes) returns(bool)'
 ],provider)
 async function checkSignatures(handles,encoded,proof){
   try{return await kms.verifyDecryptionEIP712KMSSignatures.staticCall(handles,encoded,proof)}
   catch(e){if(e.code==='CALL_EXCEPTION')return false;throw e}
 }
 const derby=JSON.parse(await readFile('src/sepolia-race.json','utf8'))
 assert(await checkSignatures([derby.handle],derby.abiEncodedClearValues,derby.decryptionProof))
 const falseClaim='0x'+((derby.winnerIndex+1)%4).toString(16).padStart(64,'0')
 assert(!await checkSignatures([derby.handle],falseClaim,derby.decryptionProof))
 console.log('KMS signature verified. Altered value rejected.')
 for(const [game,hash] of Object.entries(examples)){
   const r=await inspectPlay(hash,game,provider,manifest)
   console.log(game,r.block,r.description,'Public decryption blocked.')
 }
}finally{provider.destroy()}
