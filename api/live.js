import {createServer} from 'node:http'
import {WebSocketServer} from 'ws'
import {resort} from '../engine/world.js'
import {redisStore} from '../engine/redis.js'

export function liveServer(store=redisStore(),options={}){
  const world=resort(null,store,options)
  const server=createServer(async(req,res)=>{
    let online=world.count(),ok=!store
    if(store)try{online=await store.check();ok=true}catch{}
    res.writeHead(ok?200:503,{'Content-Type':'application/json','Cache-Control':'no-store'})
    res.end(JSON.stringify({ok,storage:store?'redis':'memory',online}))
  })
  const sockets=new WebSocketServer({server,maxPayload:4096,perMessageDeflate:false})
  sockets.on('connection',(ws,req)=>{
    const peer=world.connect(
      message=>{if(ws.readyState===1)ws.send(message)},
      (code,reason)=>ws.close(code,reason),
      req.headers.origin
    )
    ws.on('message',(data,binary)=>{if(!binary)world.receive(peer,data.toString())})
    ws.on('error',()=>world.disconnect(peer))
    ws.on('close',()=>world.disconnect(peer))
  })
  server.on('close',()=>world.stop())
  return server
}

export default liveServer(redisStore(),{socialOnly:true})
