import {createServer} from 'node:http'
import {readFile} from 'node:fs/promises'
import {WebSocketServer} from 'ws'
import {randomBytes} from 'node:crypto'
import {spawn} from 'node:child_process'
import {resort} from './engine/world.js'
import {redisStore} from './engine/redis.js'
const port=Number(process.env.PORT||3000)
const local=process.argv.includes('--practice')
// Practice never ticks the deployed Redis room, even with production env vars.
const store=local?null:redisStore()
const file=process.env.BAY_STATE||'.bay-state.json'
const world=resort(store?null:local?file+'.practice':file,store,{socialOnly:!local})
const mockPort=Number(process.env.MIRAGE_MOCK_PORT||8547)
const key=randomBytes(24).toString('hex')
let hardhat
if(local){
 hardhat=spawn(process.execPath,['scripts/playground.js'],{
    cwd:'fhe',stdio:'inherit',env:{PATH:process.env.PATH,HOME:process.env.HOME,SystemRoot:process.env.SystemRoot,MIRAGE_LOCAL_KEY:key,MIRAGE_MOCK_PORT:String(mockPort),HARDHAT_NETWORK:'hardhat'}
 })
 hardhat.on('exit',code=>{if(code&&code!==130){console.error('Local FHEVM playground stopped. Install dependencies with npm ci --prefix fhe.');process.exit(1)}})
}
const http=createServer(async(req,res)=>{
 const path=req.url.split('?')[0]
 if(local&&path==='/practice'){
    res.setHeader('Content-Type','application/json')
    res.setHeader('Cache-Control','no-store')
    if(req.method!=='POST'||req.headers['content-type']!=='application/json'||req.headers['sec-fetch-site']==='cross-site'){
       res.statusCode=403;return res.end('{"error":"Local access only."}')
    }
    try{
       let body=''
       for await(const chunk of req){body+=chunk;if(body.length>2048)throw Error('Too long')}
       const r=await fetch('http://127.0.0.1:'+mockPort+'/practice',{method:'POST',headers:{'Content-Type':'application/json','x-mirage-local':key},body})
       res.statusCode=r.status;return res.end(await r.text())
    }catch{res.statusCode=503;return res.end('{"error":"Local Hardhat is starting. Try again in a few seconds."}')}
 }
 if(path==='/health'||path==='/api/live'){
   let online=world.count(),ok=true
   if(store)try{online=await store.check()}catch{ok=false}
   res.writeHead(ok?200:503,{'Content-Type':'application/json','Cache-Control':'no-store'})
   return res.end(JSON.stringify({ok,online,storage:store?'redis':'file',playground:local}))
 }
 if(!/^\/(?:index\.html|[a-zA-Z0-9_-]+\.(?:js|wasm|json|css))?$/.test(path)){res.writeHead(404);return res.end()}
 try{
   const file=path==='/'?'index.html':path.slice(1)
   let content=await readFile('dist/'+file)
   if(local&&file==='index.html'){
     const bridge=await readFile('local-client.js','utf8')
     content=content.toString().replace('<body>',()=>'<body><script>'+bridge+'</script>')
   }
   const type=({wasm:'application/wasm',js:'text/javascript',css:'text/css',json:'application/json'})[path.split('.').at(-1)]||'text/html; charset=utf-8'
   res.writeHead(200,{'Content-Type':type,'Cache-Control':'no-store','X-Content-Type-Options':'nosniff'})
   res.end(content)
 }catch{res.writeHead(404);res.end('Unavailable')}
})
const wss=new WebSocketServer({server:http,path:'/api/live',maxPayload:4096})
wss.on('connection',(socket,req)=>{
 const connection=world.connect(data=>socket.send(data),(n,s)=>socket.close(n,s),req.headers.origin)
 socket.on('message',data=>world.receive(connection,data.toString()))
 socket.on('close',()=>world.disconnect(connection))
 socket.on('error',()=>world.disconnect(connection))
})
http.listen(port,process.env.MIRAGE_BIND||'127.0.0.1',()=>console.log('Mirage Bay at http://localhost:'+port))
for(const sig of ['SIGINT','SIGTERM'])process.on(sig,()=>{hardhat?.kill();world.stop();process.exit(0)})
process.on('exit',()=>hardhat?.kill())
