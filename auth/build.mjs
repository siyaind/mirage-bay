import {build} from 'esbuild'
import {readFile} from 'node:fs/promises'
import {getAddress,zeroAddress} from 'viem'

// Publish only the shared contract and approved game ABI, never the gas policy
// or any account credentials. Privy's dashboard must enforce its own limits.
let game=null
const setting=process.env.PRIVY_SPONSOR_GAS
if(setting!==undefined&&setting!=='true'&&setting!=='false')
  throw Error('PRIVY_SPONSOR_GAS must be true or false.')
{
 const manifest=JSON.parse(await readFile(new URL('../miragecup.json',import.meta.url),'utf8'))
 const address=manifest.address&&getAddress(manifest.address)
 if(!address||address===zeroAddress){
   if(setting==='true')throw Error('Attach a shared Sepolia contract before enabling Privy gas sponsorship.')
 }else{
   const methods=new Set([
     'enter(uint256,bytes32,bytes32,bytes)','settle(uint256,address)','spin(bytes32,bytes)',
     'topUp()','pokerJoin()','pokerMove(uint256,uint8)','pokerTimeout(uint256)',
     'quick(uint8,bytes32,bytes32,bytes)'
   ])
   const abi=manifest.abi.filter(item=>item.type==='function'&&item.stateMutability==='nonpayable'&&
     methods.has(item.name+'('+item.inputs.map(i=>i.type).join(',')+')'))
   if(abi.length!==methods.size)throw Error('The shared Mirage Cup manifest must include all approved actions.')
   game={address,abi}
 }
}
// A configured Sepolia game defaults to sponsored play. Local deployments can
// explicitly opt into the original wallet confirmation and test ETH flow.
const sponsor=!!game&&setting!=='false'
const info=await build({
 entryPoints:['client.jsx'],bundle:true,platform:'browser',format:'iife',
 outfile:'dist/privy.js',target:['es2022'],minify:true,metafile:true,logLevel:'warning',
 define:{'__PRIVY_APP_ID__':JSON.stringify(process.env.PRIVY_APP_ID||''),
   '__PRIVY_GAME__':JSON.stringify(game),'__PRIVY_SPONSOR__':JSON.stringify(sponsor),
   'process.env.NODE_ENV':'"production"',global:'globalThis'},
 legalComments:'inline'
})
for(const [name,file] of Object.entries(info.metafile.outputs))console.log(name,file.bytes)
