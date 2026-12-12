import {requestAddress} from './request-source.mjs'
export {peerAddress,requestAddress} from './request-source.mjs'

// One instance per game host, shared by its HTTP handlers and both arenas.
const hosts=new WeakMap()
export function hostTraffic(authenticate){
 if(!hosts.has(authenticate))hosts.set(authenticate,createTraffic())
 return hosts.get(authenticate)
}

export class TrafficBusy extends Error{
 constructor(status,retryAfter=1){super('Game service busy');this.status=status;this.retryAfter=retryAfter}
}

// Optional local operator log. No player-specific labels or public metrics route.
export function logTraffic(http,authenticate,pool){
 if(process.env.DAO_LOG_API_USAGE!=='1')return
 const traffic=hostTraffic(authenticate)
 const timer=setInterval(()=>{
  const database=pool?{connections:pool.totalCount,idle:pool.idleCount,waiting:pool.waitingCount}:undefined
  console.info('DAO API usage',JSON.stringify({...traffic.metrics(),database}))
 },60000)
 timer.unref()
 http.once('close',()=>clearInterval(timer))
}

// Entries are ordered by last successful use. Reclaim only fully replenished buckets.
export function buckets(burst,perSecond,clock,status=429){
 const entries=new Map(), refill=perSecond/1000
 return key=>{
  const now=clock(),prior=entries.get(key)
  if(!prior&&entries.size>=4096){
   const [oldest,entry]=entries.entries().next().value
   if(now-entry.at<burst/refill)throw new TrafficBusy(503)
   entries.delete(oldest)
  }
  const available=prior?Math.min(burst,prior.left+(now-prior.at)*refill):burst
  if(available<1)throw new TrafficBusy(status,Math.ceil((1-available)/perSecond))
  entries.delete(key)
  entries.set(key,{left:available-1,at:now})
 }
}

export function createTraffic(clock=()=>performance.now()){
 const source={read:buckets(32,5,clock),write:buckets(12,1,clock)}
 const account={read:buckets(16,2,clock),write:buckets(6,0.5,clock)}
 const socket={sync:buckets(8,2,clock),lobby:buckets(6,1,clock),action:buckets(12,4,clock)}
 const overall=buckets(48,12,clock,503)
 const active={http:0,sync:0,lobby:0,restore:0,action:0}
 const ceilings={http:4,sync:3,lobby:2,restore:3,action:4}
 const inUse=new Map()
 const pendingSync=new Set()
 function wakeReader(){
  if(active.sync>=ceilings.sync||active.http+active.sync+active.lobby+active.restore>=5)return
  const first=pendingSync.values().next().value
  if(first){pendingSync.delete(first);queueMicrotask(()=>{first();wakeReader()})}
 }
 const counts={http:0,sync:0,lobby:0,restore:0,action:0,limited:0,busy:0}
 const upstream={identity:{requests:0,failed:0,ms:0},profile:{requests:0,failed:0,ms:0}}
 function meter(work){
  try{return work()}catch(error){
   if(error instanceof TrafficBusy)counts[error.status===429?'limited':'busy']++
   throw error
  }
 }
 function slot(lane,key,perKey){
  const group=lane+'/'+key
  const n=inUse.get(group)??0
  if(n>=perKey)throw new TrafficBusy(429)
  // The unified PostgreSQL pool has eight connections, including its host lock.
  if(lane!=='action'&&active.http+active.sync+active.lobby+active.restore>=5)throw new TrafficBusy(503)
  if(active[lane]>=ceilings[lane])throw new TrafficBusy(503)
  active[lane]++;inUse.set(group,n+1);counts[lane]++
  return ()=>{
   active[lane]--
   const left=inUse.get(group)-1
   if(left)inUse.set(group,left);else inUse.delete(group)
   wakeReader()
  }
 }
 return {
  http(req,lane){return meter(()=>{
   const key=requestAddress(req)
   source[lane](key)
   // Do not let a single busy peer consume the shared rate budget with refused work.
   const release=slot('http',key,3)
   try{overall('host');return release}catch(error){release();counts.http--;throw error}
  })},
  player(id,lane){meter(()=>account[lane](id))},
  restore(id){return meter(()=>slot('restore',id,2))},
  socket(id,lane){return meter(()=>{
   const release=slot(lane,id,lane==='sync'?2:1)
   try{socket[lane](id);return release}catch(error){release();counts[lane]--;throw error}
  })},
  whenSyncAvailable(callback){
   let active=true
   const run=()=>{if(active)callback()}
   pendingSync.add(run)
   return ()=>{active=false;pendingSync.delete(run)}
  },
  recordUpstream(kind,ok,ms){
   const stats=upstream[kind]
   stats.requests++;stats.ms+=Math.round(ms)
   if(!ok)stats.failed++
  },
  metrics:()=>({...counts,active:{...active},upstream:{identity:{...upstream.identity},profile:{...upstream.profile}}}),
 }
}
