import { build } from 'esbuild'
import {mkdir,writeFile,readFile,copyFile,readdir} from 'node:fs/promises'
const read=path=>readFile(path,'utf8')
// Offer the signed example only for the deployment that issued its handle.
const receipt=JSON.parse(await read('src/sepolia-race.json'))
const configured=JSON.parse(await read('miragecup.json')).address
const define={__SEPOLIA_PROOF__:JSON.stringify(receipt.contract===configured?receipt:null)}
const data=await build({entryPoints:['src/game.js'],define,bundle:true,write:false,minify:true,target:'es2021',legalComments:'none',format:'iife'})
const font=await readFile('node_modules/@fontsource-variable/outfit/files/outfit-latin-wght-normal.woff2')
let css=await read('src/game.css')
for(const file of (await readdir('src/games')).sort())if(file.endsWith('.css'))css+='\n'+await read('src/games/'+file)
css+='\n'+await read('src/replay.css')+'\n'+await read('src/cup.css')+'\n'+await read('src/resort.css')+'\n'+await read('src/progression.css')+'\n'+await read('src/vault.css')+'\n'+await read('src/encrypted-tables.css')+'\n'+await read('src/gasless.css')
css="@font-face{font-family:Outfit;font-style:normal;font-weight:100 900;font-display:swap;src:url(data:font/woff2;base64,"+font.toString('base64')+") format('woff2')}"+css
const notices=await Promise.all(['three','lucide','@fontsource-variable/outfit'].map(async name=> name+'\n'+await read('node_modules/'+name+'/LICENSE')))
const output=(await read('src/shell.html')).replace('/*css*/',()=>css).replace('/*code*/',()=>data.outputFiles[0].text.replace(/<\/script/gi,'<\\/script')).replace('<!--credits-->',()=>notices.join('\n\n').replaceAll('&','&amp;').replaceAll('<','&lt;'))
await mkdir('dist',{recursive:true});await writeFile('dist/index.html',output);console.log('Built Mirage Bay · '+output.length+' characters')


await build({entryPoints:['src/relay.js'],bundle:true,format:'esm',minify:true,target:'es2022',outfile:'dist/relay.js'})
for(const asset of ['relayer-sdk-js.js','tfhe_bg.wasm','kms_lib_bg.wasm','workerHelpers.js']){
  await copyFile('node_modules/@zama-fhe/relayer-sdk/bundle/'+asset,'dist/'+asset)
}
await copyFile('auth/dist/privy.js','dist/privy.js')
await copyFile('miragecup.json','dist/miragecup.json')
