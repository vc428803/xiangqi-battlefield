// Only launched by test-postgres against its newly cloned disposable cluster.
import assert from 'node:assert/strict'
import {createServer} from 'node:http'
import {once} from 'node:events'
import {setTimeout as sleep} from 'node:timers/promises'
import {fileURLToPath} from 'node:url'
import pg from 'pg'
import {rolldown} from 'rolldown'
import {peakRooms} from '../../server/peak-rooms.mjs'
import {peakApi,peakOperation} from '../../server/peak-api.mjs'
import {attachArena} from '../../server/socket.mjs'
import {WebSocket} from 'ws'
const opts={host:'127.0.0.1',port:Number(process.argv[2]),database:'dao_peak_test',user:'dao_test_admin'}
const db=new pg.Pool({...opts,max:16})
const monitor=new pg.Client(opts)
await monitor.connect()
const bundle=await rolldown({input:fileURLToPath(new URL('../../src/game/online/turn.ts',import.meta.url)),platform:'node'})
const {output}=await bundle.generate({format:'es'});await bundle.close()
const rules=await import('data:text/javascript;base64,'+Buffer.from(output[0].code).toString('base64'))
const rooms=peakRooms(db,rules)
const ids=(await db.query('select fixture_player(i) id from generate_series(1,5000) i')).rows.map(r=>r.id)
const actors=new Set(ids)
const authenticate=async id=>actors.has(id)?{id,name:'測試弟子',expires:Date.now()+600000}:null
const api=peakApi(db,authenticate)
const http=createServer((req,res)=>void api(req,res,()=>{res.statusCode=404;res.end()}))
http.listen(0,'127.0.0.1');await once(http,'listening')
const origin='127.0.0.1:'+http.address().port
const peaks=(await db.query("select mountain_id from territories where territory_type='RESOURCE_ZONE' order by mountain_id")).rows.map(r=>r.mountain_id)
assert.equal(peaks.length,99)
function quant(s){s.sort((a,b)=>a-b);return [0.5,0.95,0.99].map(q=>Number((s[Math.ceil(q*s.length)-1]??0).toFixed(2)))}
async function preparePair(m){
 async function client(id){
  const ws=new WebSocket('ws://'+origin+'/peak/socket')
  await once(ws,'open')
  const snap=until=>new Promise((resolve,reject)=>{
   const timer=setTimeout(()=>{ws.off('message',on);reject(Error('peer snapshot timeout'))},8000)
   function on(b){const p=JSON.parse(b)
    if(p.type==='error'){clearTimeout(timer);ws.off('message',on);reject(Error('server rejected fixture: '+p.message));return}
    if(p.type==='change')ws.send(JSON.stringify({type:'sync',after:p.seq-1}))
    if(p.type==='snapshot'&&p.room.state.actionSequence===until){clearTimeout(timer);ws.off('message',on);resolve(p.room.state)}}
   ws.on('message',on)
  })
  const ready=snap(0);ws.send(JSON.stringify({type:'auth',token:id,matchId:m.id}));await ready
  return {ws,snap}
 }
 const [red,black]=await Promise.all([client(m.red),client(m.black)])
 return async()=>{
  const samples=[]
  try{
   for(let seq=0;seq<8;seq++){
    const start=performance.now(),responses=Promise.all([red.snap(seq+1),black.snap(seq+1)])
    const side=seq%2?'black':'red',column=2*Math.floor(seq/2)
    const intent={kind:'MOVE',pieceId:side+'-SOLDIER-'+column,to:{column,row:side==='red'?5:4}}
    const actor=seq%2?black:red
    actor.ws.send(JSON.stringify({type:'action',code:m.id,request:'move-'+seq,version:seq,intent}))
    const [a,b]=await responses
    assert.deepEqual(a,b);samples.push(performance.now()-start)
   }
  }finally{red.ws.terminate();black.ws.terminate()}
  return samples
 }
}
async function scenario(count,mountains,long){
 await db.query('truncate dao_peak.applications,dao_peak.actions,dao_peak.seats,dao_peak.matches,dao_peak.entries,dao_peak.pools,dao_peak.days')
 await db.query('select pg_stat_statements_reset()')
 const start=performance.now(),cpu=process.cpuUsage(),times=[],admittedMs=[],limitedMs=[]
 let next=0,peakRSS=0,connections=0,lockMax=0,sampling=false
 const sample=setInterval(async()=>{
  if(sampling)return
  sampling=true
  try{const r=(await monitor.query("select (select count(*) from pg_stat_activity where datname=current_database()) connections,(select coalesce(max(extract(epoch from(clock_timestamp()-waitstart))*1000),0) from pg_locks where not granted) wait")).rows[0]
   connections=Math.max(connections,+r.connections);lockMax=Math.max(lockMax,+r.wait)
   peakRSS=Math.max(peakRSS,process.memoryUsage().rss)
  }finally{sampling=false}
 },100)
 let stop
 try{
  await Promise.all(Array.from({length:32},async()=>{while(next<count){
   const i=next++,at=performance.now()
   // Measure database contention independently of the single loopback peer's HTTP budget.
   await peakOperation(db,{id:ids[i],name:'測試弟子'},'enter',peaks[i%mountains])
   times.push(performance.now()-at)
  }}))
  await Promise.all(Array.from({length:32},async(_,i)=>{
   const at=performance.now()
   const r=await fetch('http://'+origin+'/peak-api/status/'+peaks[i%mountains],{headers:{authorization:'Bearer '+ids[i]}})
   const body=await r.json()
   if(r.ok)admittedMs.push(performance.now()-at)
   else{
    assert.ok([429,503].includes(r.status));assert.equal(body.code,'TRY_LATER')
    limitedMs.push(performance.now()-at)
   }
  }))
  // Synchronize the closure in this fixture only. The long run then waits 300 real seconds.
  const seconds=long?300:1
  await db.query("update dao_peak.pools set opens=now()-interval '1 second',closes=now()+$1*interval '1 second',draw_after=now()+$1*interval '1 second',expires=now()+($1+300)*interval '1 second'",[seconds])
  const workerRun=async()=>{
   do{await rooms.tick();await sleep(1000)}while((await db.query('select 1 from dao_peak.pools where not drawn limit 1')).rowCount)
  }
  await Promise.all([workerRun(),workerRun(),workerRun()])
  const games=(await db.query('select m.*,extract(epoch from(m.started_at-p.draw_after))*1000 as delay from dao_peak.matches m join dao_peak.pools p on p.id=m.pool')).rows
  const expected=Array.from({length:mountains},(_,i)=>Math.min(10,Math.floor(Math.ceil((count-i)/mountains)/2))).reduce((a,b)=>a+b,0)
  assert.equal(games.length,expected);assert.equal(new Set(games.flatMap(g=>[g.red,g.black])).size,2*expected)
  assert.equal((await db.query('select mountain,day from dao_peak.matches group by mountain,day having count(*)>10')).rowCount,0)
  let ws=[]
  if(long){
   stop=attachArena(http,rooms,authenticate,{formal:true})
   const play=[]
   for(const match of games.slice(0,4))play.push(await preparePair(match))
   ws=(await Promise.all(play.map(start=>start()))).flat()
   const until=Date.now()+150000
   while(Date.now()<until&&(await db.query('select 1 from dao_peak.matches where not finished limit 1')).rowCount){
    await Promise.all([rooms.tick(),rooms.tick(),rooms.tick()]);await sleep(500)
   }
   assert.equal((await db.query("select count(*)::int n from dao_peak.matches where finished and winner in(red,black) and ended_at is not null")).rows[0].n,expected)
  }
  const used=process.cpuUsage(cpu),secondsRun=(performance.now()-start)/1000
  const calls=(await db.query("select sum(calls)::bigint as n from pg_stat_statements where dbid=(select oid from pg_database where datname=current_database())")).rows[0].n
  console.log('BENCH '+JSON.stringify({count,mountains,games:expected,secondsRun,registrationTransactionMs:quant(times),
   statusAccepted:admittedMs.length,statusAcceptedMs:quant(admittedMs),statusLimited:limitedMs.length,statusLimitedMs:quant(limitedMs),
   drawLagMs:quant(games.map(g=>+g.delay)),wsBothSnapshotsMs:ws.length?quant(ws):null,secondsScheduled:seconds,sqlCalls:calls,maxConnections:connections,sampledMaxLockWaitMs:lockMax,nodePeakRSSMiB:Math.round(peakRSS/1048576),nodeCPUCorePercent:(used.user+used.system)/secondsRun/10000}))
 }finally{clearInterval(sample);stop?.()}
}
try{
 await db.query('create extension if not exists pg_stat_statements')
 const scenarios=process.argv.includes('--smoke')?[[100,1,false]]:[[100,99,false],[1000,99,false],[5000,1,false],[5000,99,true]]
 for(const [n,k,long] of scenarios)await scenario(n,k,long)
}finally{http.closeAllConnections();await new Promise(r=>http.close(r));await monitor.end();await db.end()}
