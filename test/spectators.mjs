import {readFile} from 'node:fs/promises'
import {test} from 'node:test'
import assert from 'node:assert/strict'
import {Interface} from 'ethers'
import {verifyPublicRecord} from '../src/relay.js'

const manifest=JSON.parse(await readFile(new URL('../miragecup.json',import.meta.url)))
const contract='0x'+'a'.repeat(40)
const proof={chainId:11155111,contract,round:44,handle:'0x'+'cc'.repeat(32),winnerIndex:1,
  winnerName:'Blue Comet',abiEncodedClearValues:'0x'+'0'.repeat(63)+'1',decryptionProof:'0x01'+'ab'.repeat(65)}
function fixture(t){
 const abi=new Interface(manifest.abi)
 t.mock.method(globalThis,'fetch',async path=>{
    assert.equal(path,'/miragecup.json')
    return {json:async()=>({...manifest,address:contract})}
 })
 return {getNetwork:async()=>({chainId:11155111n}),getCode:async()=>manifest.deployedBytecode,
   async call({to,data}){
     assert.equal(to.toLowerCase(),contract)
     const {name,args}=abi.parseTransaction({data})
     if(name==='result')return abi.encodeFunctionResult(name,[proof.handle])
     assert.equal(name,'verifyWinner')
     return abi.encodeFunctionResult(name,[args[0]===44n&&args[1]===1n&&args[2]===proof.decryptionProof])
   }}
}
test('spectators can check a public receipt without wallet access and detect tampering',async t=>{
  const read=fixture(t)
  assert.equal(await verifyPublicRecord(proof,read),true)
  for(const edit of [{handle:'0x'+'ee'.repeat(32)},{round:45},{decryptionProof:proof.decryptionProof.slice(0,-2)+'cc'}]){
    assert.equal(await verifyPublicRecord({...proof,...edit},read),false)
  }
})
test('reject malformed documents, false names, foreign deployment, chain or bytecode',async t=>{
  const read=fixture(t)
  for(const edit of [{contract:'0x'+'3'.repeat(40)},{chainId:1},{round:'44'},{winnerIndex:3},{winnerName:'Other'},{decryptionProof:'0x'}]){
    await assert.rejects(verifyPublicRecord({...proof,...edit},read),/not a valid/)
  }
  await assert.rejects(verifyPublicRecord(proof,{...read,getCode:async()=>'0x12'}),/contract code/)
  await assert.rejects(verifyPublicRecord(proof,{...read,getNetwork:async()=>({chainId:1})}),/network/)
})
