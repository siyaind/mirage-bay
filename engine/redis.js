import {randomBytes} from 'node:crypto'
import Redis from 'ioredis'

// One Redis hash keeps the room and each dormant account in the same slot.
// Lua checks the previous revision *and* publishes the new cards, stakes and
// receipts atomically. A stale function never replies with its discarded draw.
const exchange = `
local current = redis.call("HGET",KEYS[1],"rev") or "-"
if current ~= ARGV[1] then
  return {0,current,redis.call("HGET",KEYS[1],"state") or ""}
end
if ARGV[2] ~= "" then
  redis.call("HSET",KEYS[1],"rev",ARGV[2],"state",ARGV[3])
  for i=4,#ARGV,2 do redis.call("HSET",KEYS[1],ARGV[i],ARGV[i+1]) end
  current = ARGV[2]
end
return {1,current}
`

export function redisStore(env=process.env,key='mirage:bay:room:v1'){
  const url=env.KV_REST_API_URL || env.UPSTASH_REDIS_REST_URL || env.REDIS_REST_URL
  const token=env.KV_REST_API_TOKEN || env.UPSTASH_REDIS_REST_TOKEN || env.REDIS_REST_TOKEN
  const tcp=env.REDIS_URL || env.KV_URL || env.UPSTASH_REDIS_URL
  if(!url&&!tcp&&!token)return null
  let client
  async function command(...args){
    if(url&&token){
      const response=await fetch(url,{method:'POST',headers:{'Content-Type':'application/json',Authorization:'Bearer '+token},
        body:JSON.stringify(args),signal:AbortSignal.timeout(4700),cache:'no-store'})
      if(!response.ok)throw Error('Redis unavailable')
      const data=await response.json()
      if(data.error)throw Error('Redis command failed')
      return data.result
    }
    if(!tcp)throw Error('Incomplete Redis configuration')
    if(!client||client.status==='end'){
      client=new Redis(tcp,{retryStrategy:()=>null,maxRetriesPerRequest:0,enableReadyCheck:false,
        autoResendUnfulfilledCommands:false,connectTimeout:3500,commandTimeout:4700})
      client.on('error',()=>{}) // Report availability through /api/live without logging credentials.
    }
    return client.call(...args)
  }
  return {
    restore:id=>command('HGET',key,'p:'+id),
    async check(){
      const state=await command('HGET',key,'state')
      if(!state)return 0
      const now=Date.now()
      return JSON.parse(state).players.__pairs.filter(([,p])=>!p.left&&now-p.seen<=40000).length
    },
    async publish(revision,state,archived){
      const next=state?randomBytes(12).toString('hex'):''
      const [ok,rev,data]=await command('EVAL',exchange,'1',key,revision,next,state||'',...archived)
      return {ok:Number(ok)===1,revision:rev,data}
    },
    close(){client?.disconnect()}
  }
}
