// No secret is loaded from a file or passed as a process argument.
const fs = require('node:fs')
const path = require('node:path')
const { randomUUID } = require('node:crypto')
const { execFileSync } = require('node:child_process')
const {
  Contract, FetchRequest, getAddress, getCreateAddress, isHexString, JsonRpcProvider,
  Wallet, formatEther, parseEther, ZeroAddress
} = require('ethers')

const root = path.resolve(__dirname, '..')
const output = path.resolve(root, '..', 'miragecup.json')
const chain = 11155111n
const rpc = 'https://ethereum-sepolia-rpc.publicnode.com'
const systems = {
  ACL: '0xf0Ffdc93b7E186bC2f8CB3dAA75D86d1930A433D',
  FHEVMExecutor: '0x92C920834Ec8941d2C77D188936E1f7A6f49c127',
  KMSVerifier: '0xbE0E383937d564D7FF0BC3b46c51f0bF8d5C311A',
  InputVerifier: '0xBBC1fFCdc7C316aAAd72E807D9b0272BE8F84DA0'
}
// CoprocessorConfigLocation in @fhevm/solidity 0.11.1 lib/Impl.sol
const slot = 0x9e7b61f58c47dc699ac88507c4f5bb9f121c03808c5676a8078fe583e4649700n

class SafeError extends Error {}
function check(condition, message) {
  if (!condition) throw new SafeError(message)
}

function compile() {
  execFileSync(process.execPath, [require.resolve('hardhat/internal/cli/bootstrap'),'compile','--force'],
    { cwd: root, stdio: 'inherit' })
  const {abi,bytecode,deployedBytecode}=JSON.parse(fs.readFileSync(
    path.join(root, 'artifacts/contracts/MirageCup.sol/MirageCup.json'), 'utf8'))
  check(Array.isArray(abi) && [bytecode,deployedBytecode].every(s=>isHexString(s,true)&&s.length>2),
    'Invalid compiler output.')
  return {abi,bytecode,deployedBytecode}
}

function artifact(code, previous = {}) {
  const {abi,bytecode,deployedBytecode} = code
  const unchanged = previous.bytecode===bytecode && previous.deployedBytecode===deployedBytecode
  const address = unchanged && previous.address ? getAddress(previous.address) : ''
  return {abi,bytecode,deployedBytecode,address}
}

function publish(file, data) {
  const tmp=file+'.'+randomUUID()+'.tmp'
  try {
    fs.writeFileSync(tmp,JSON.stringify(data),{flag:'wx'})
    fs.renameSync(tmp,file)
  } finally {
    fs.rmSync(tmp,{force:true})
  }
}

async function verifySystems(provider) {
  check(BigInt(await provider.send('eth_chainId',[]))===chain, 'RPC is not Ethereum Sepolia (11155111).')
  const abi=['function getVersion() view returns(string)',
    ...['FHEVMExecutor','ACL','InputVerifier'].map(n=>'function get'+n+'Address() view returns(address)')]
  const host={}
  for (const [name,address] of Object.entries(systems)){
    check((await provider.getCode(address))!=='0x', 'Missing Zama '+name+' contract.')
    host[name]=new Contract(address,abi,provider)
    const version=await host[name].getVersion()
    check(version.startsWith(name+' '),'Unexpected Zama '+name+' contract.')
  }
  check(await host.ACL.getFHEVMExecutorAddress()===systems.FHEVMExecutor &&
    await host.FHEVMExecutor.getACLAddress()===systems.ACL &&
    await host.FHEVMExecutor.getInputVerifierAddress()===systems.InputVerifier,
    'Zama host addresses differ from the pinned Sepolia configuration.')
}

function matchRuntime(code, expected) {
  check(code.toLowerCase()===expected.toLowerCase(),'Runtime bytecode mismatch. Check the contract and compiler settings.')
}

async function verifyDeployment(provider, data, address) {
  check(address!==ZeroAddress,'Invalid contract address.')
  matchRuntime(await provider.getCode(address),data.deployedBytecode)
  const cup=new Contract(address,data.abi,provider)
  check(await cup.confidentialProtocolId()===10001n && await cup.INTERVAL()===180n,
    'Unexpected protocol or Derby interval.')
  for (const [i,name] of ['ACL','FHEVMExecutor','KMSVerifier'].entries()){
    const value=await provider.getStorage(address,slot+BigInt(i))
    check(BigInt(value)===BigInt(systems[name]), 'Deployed '+name+' configuration mismatch.')
  }
}

async function deploy(provider, data, signer) {
  const from=signer.address
  const [balance,fees,estimate,nonce]=await Promise.all([
    provider.getBalance(from,'pending'),provider.getFeeData(),
    provider.estimateGas({from,data:data.bytecode}),provider.getTransactionCount(from,'pending')
  ])
  const gasLimit=(estimate*120n+99n)/100n
  check(fees.maxFeePerGas>0n && fees.maxPriorityFeePerGas!=null,'EIP-1559 fee quote unavailable.')
  const maxCost=gasLimit*fees.maxFeePerGas
  console.log('Deployer',from,'· balance',formatEther(balance),'· maximum fee',formatEther(maxCost),'Sepolia ETH')
  check(balance>=maxCost,'Insufficient Sepolia ETH to cover the quoted maximum network fee.')
  check(maxCost<=parseEther('0.01'),'Fee estimate exceeds 0.01 Sepolia ETH. Retry when network fees are lower.')
  const expected=getCreateAddress({from,nonce})
  const tx=await signer.sendTransaction({
    type:2, chainId:chain, nonce, value:0n, data:data.bytecode, gasLimit,
    maxFeePerGas:fees.maxFeePerGas,maxPriorityFeePerGas:fees.maxPriorityFeePerGas
  })
  console.log('Transaction https://sepolia.etherscan.io/tx/'+tx.hash)
  console.log('Expected contract',expected)
  const receipt=await tx.wait(2,240000)
  check(receipt?.status===1 && receipt.contractAddress===expected, 'Contract creation was not confirmed.')
  return expected
}

let stage='preflight'
async function main() {
  const [mode,option,...extra]=process.argv.slice(2)
  const dry=mode==='deploy' && option==='--dry-run'
  check(['export','deploy','attach'].includes(mode) && !extra.length && (!option||dry),
    'Use the provided npm scripts. The only supported flag is --dry-run for deploy:sepolia.')
  const key=process.env.SEPOLIA_PRIVATE_KEY
  const endpoint=process.env.SEPOLIA_RPC_URL || rpc
  delete process.env.SEPOLIA_PRIVATE_KEY
  delete process.env.SEPOLIA_RPC_URL
  if(mode==='deploy'&&!dry)check(/^(?:0x)?[0-9a-fA-F]{64}$/.test(key||''),
    'Set SEPOLIA_PRIVATE_KEY securely in the shell for this command only, or use --dry-run.')
  if(mode==='attach')check(process.env.MIRAGECUP_ADDRESS,'Set MIRAGECUP_ADDRESS to the existing public address.')
  stage='compilation'
  const data=artifact(compile(),fs.existsSync(output)?JSON.parse(fs.readFileSync(output,'utf8')):{})
  if(mode==='export'){
    publish(output,data)
    console.log('Exported miragecup.json ·',data.address || 'no deployment address')
    return
  }
  stage='Sepolia preflight'
  check(new URL(endpoint).protocol==='https:', 'Use an HTTPS Sepolia RPC URL.')
  const req=new FetchRequest(endpoint)
  req.timeout=25000
  const provider=new JsonRpcProvider(req,Number(chain),{staticNetwork:true,batchMaxCount:1})
  try{
    await verifySystems(provider)
    console.log('Verified Sepolia chain and Zama system contracts.')
    stage='constructor simulation'
    matchRuntime(await provider.call({data:data.bytecode}),data.deployedBytecode)
    console.log('Constructor simulation matched the local runtime bytecode.')
    let address=mode==='attach'?getAddress(process.env.MIRAGECUP_ADDRESS):data.address
    if(!address && !dry){
      stage='deployment'
      const signer=new Wallet(key.startsWith('0x')?key:'0x'+key,provider)
      address=await deploy(provider,data,signer)
    }
    if(address){
      stage='contract verification'
      await verifyDeployment(provider,data,address)
      console.log('Verified MirageCup https://sepolia.etherscan.io/address/'+address)
    }
    if(dry){
      console.log('Read-only check complete. No transaction sent or game file changed.')
      return
    }
    stage='artifact update'
    publish(output,{...data,address})
    console.log('Updated miragecup.json. Rebuild the game to include this address.')
  } finally {
    provider.destroy()
  }
}

module.exports={artifact,publish,matchRuntime,verifySystems,verifyDeployment,deploy}
if(require.main===module)main().catch(error=>{
  // Provider exceptions may contain a tokenized URL or signed payload.
  console.error(error instanceof SafeError?error.message:'MirageCup '+stage+' failed. Check the RPC and local configuration.')
  if(stage==='deployment'||stage==='contract verification'||stage==='artifact update')
    console.error('If a transaction was broadcast, check it before retrying. Use attach:sepolia for a mined contract.')
  process.exitCode=1
})
