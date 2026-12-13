// Give the 20-player exercise a fresh simulator, isolated from any open game.
const {spawn}=require('node:child_process')
const {createServer}=require('node:net')
const {once}=require('node:events')
const {mkdtemp,rm}=require('node:fs/promises')
const {tmpdir}=require('node:os')
const {join}=require('node:path')

async function run(){
 const scratch=await mkdtemp(join(tmpdir(),'mirage-vault-'))
 const sockets=[createServer(),createServer()]
 let server
 const stop=()=>{server?.kill('SIGTERM')}
 try{
   const ports=await Promise.all(sockets.map(async s=>{
     s.listen(0,'127.0.0.1')
     await once(s,'listening')
     return String(s.address().port)
   }))
   for(const s of sockets)s.close()
   const [PORT,MIRAGE_MOCK_PORT]=ports
   const env={PATH:process.env.PATH,HOME:process.env.HOME,SystemRoot:process.env.SystemRoot,
     BAY_STATE:join(scratch,'state.json'),PORT,MIRAGE_MOCK_PORT}
   server=spawn(process.execPath,['server.mjs','--practice'],{env,stdio:['ignore','pipe','inherit']})
   process.once('SIGINT',stop)
   process.once('SIGTERM',stop)
   await new Promise((resolve,reject)=>{
     const timer=setTimeout(()=>reject(Error('Timed out waiting for Hardhat.')),60000)
     let output=''
     server.stdout.on('data',chunk=>{
       output+=chunk.toString()
       if(output.includes('playground ready')){clearTimeout(timer);resolve()}
     })
     server.on('exit',()=>{clearTimeout(timer);reject(Error('Local vault failed to start.'))})
   })
   const child=spawn(process.execPath,['--test','test/vault.cjs'],{env,stdio:'inherit'})
   const [code]=await once(child,'exit')
   if(code!==0)throw Error('The 20-player vault exercise failed.')
 }finally{
    for(const s of sockets)if(s.listening)s.close()
    if(server&&server.exitCode===null&&server.signalCode===null){
       stop()
       await once(server,'exit')
    }
    await rm(scratch,{recursive:true,force:true})
 }
}
run().catch(e=>{console.error(e.message);process.exitCode=1})
