const assert=require('node:assert/strict')
const fs=require('node:fs')
const path=require('node:path')
const {ethers}=require('hardhat')
const {artifact,publish,matchRuntime,verifySystems,deploy}=require('../scripts/sepolia.cjs')

describe('Deployment safeguards · simulated RPC only',()=>{
  const code={abi:[],bytecode:'0x1234',deployedBytecode:'0x34'}
  const address='0x0000000000000000000000000000000000000001'
  it('exports only the public fields and only carries an address across identical code',()=>{
    const previous={...code,address,other:42}
    const next=artifact(code,previous)
    assert.deepEqual(next,{...code,address})
    assert.equal(artifact({...code,bytecode:'0xab'},previous).address,'')
    assert.equal(artifact({...code,deployedBytecode:'0xbb'},previous).address,'')
    const dir=fs.mkdtempSync(path.join(__dirname,'check-'))
    const file=path.join(dir,'miragecup.json')
    try{
      publish(file,next)
      assert.deepEqual(JSON.parse(fs.readFileSync(file,'utf8')),{...code,address})
    }finally{
      fs.rmSync(file,{force:true})
      fs.rmdirSync(dir)
    }
  })
  it('refuses the wrong chain, absent host code, and incorrect runtime',async()=>{
    await assert.rejects(verifySystems({send:async()=>'0x1'}),/Sepolia/)
    await assert.rejects(verifySystems({send:async()=>'0xaa36a7',getCode:async()=>'0x'}),/Missing Zama/)
    assert.throws(()=>matchRuntime('0x22',code.deployedBytecode),/mismatch/)
  })
  it('blocks insufficient funds before broadcasting and checks successful receipts',async()=>{
    const rpc={
      getBalance:async()=>0n,
      getFeeData:async()=>({maxFeePerGas:100n,maxPriorityFeePerGas:10n}),
      estimateGas:async()=>1000000n,
      getTransactionCount:async()=>1
    }
    const expected=ethers.getCreateAddress({from:address,nonce:1})
    let sent=0
    const fake={address,sendTransaction:async tx=>{
      sent++
      assert.equal(tx.chainId,11155111n)
      assert.equal(tx.value,0n)
      assert.equal(tx.gasLimit,1200000n)
      return {hash:'SIMULATION',wait:async()=>({status:1,contractAddress:expected})}
    }}
    const log=console.log
    try {
      console.log=()=>{}
      await assert.rejects(deploy(rpc,code,fake),/Insufficient/)
      assert.equal(sent,0)
      rpc.getBalance=async()=>ethers.parseEther('1')
      assert.equal(await deploy(rpc,code,fake),expected)
      assert.equal(sent,1)
    }finally{console.log=log}
  })
})
