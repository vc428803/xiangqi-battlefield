// Own server, disposable database, fixture identities and a loopback-only endpoint.
import assert from 'node:assert/strict'
import {fork} from 'node:child_process'
import {once} from 'node:events'
import {createServer} from 'node:http'
import {monitorEventLoopDelay,createHistogram} from 'node:perf_hooks'
import {freemem,tmpdir} from 'node:os'
import {mkdtempSync} from 'node:fs'
import {join} from 'node:path'
import {fileURLToPath} from 'node:url'
import {setTimeout as sleep} from 'node:timers/promises'
import {WebSocket} from 'ws'
import {rolldown} from 'rolldown'
import {openRooms} from '../../server/rooms.mjs'
import {attachArena} from '../../server/socket.mjs'

const mib=1048576
const record=(hist,ms)=>hist.record(Math.max(1,Math.round(ms*1e6)))
const quantiles=h=>[50,95,99].map(p=>Number((h.percentile(p)/1e6).toFixed(2)))
async function host(dir){
 const bundle=await rolldown({input:'src/game/online/turn.ts',platform:'node'})
 const {output}=await bundle.generate({format:'es'})
 await bundle.close()
 const rules=await import('data:text/javascript;base64,'+Buffer.from(output[0].code).toString('base64'))
 const wait=createHistogram(),tx=createHistogram(),loop=monitorEventLoopDelay({resolution:10})
 const db=openRooms(join(dir,'arena.sqlite'),rules,Date.now,
  (lock,write)=>{record(wait,lock);record(tx,write)})
 const server=createServer()
 // The isolated restart fixture reconnects every synthetic player over loopback.
 const stop=attachArena(server,db,async token=>/^test-\d+$/.test(token)?{id:token,expires:Date.now()+3600000}:null,
  {maxClients:5100,maxAuthenticating:128,maxPending:5100,maxPendingPerSource:5100})
 server.listen(0,'127.0.0.1')
 await once(server,'listening')
 const baseline=process.cpuUsage(),at=performance.now(),rss=[]
 const sample=()=>rss.push(Math.round(process.memoryUsage().rss/mib))
 sample()
 const timer=setInterval(sample,5000)
 loop.enable()
 process.send(server.address().port)
 process.on('message',()=>{
  sample()
  const cpu=process.cpuUsage(baseline)
  process.send({cpuOneCorePct:Math.round((cpu.system+cpu.user)/10/(performance.now()-at)),
   rssMiB:rss,loopMs:quantiles(loop),lockAcquireMs:quantiles(wait),writeTransactionMs:quantiles(tx),statements:db.queryCount()})
 })
 process.once('disconnect',()=>{clearInterval(timer);stop();server.close();db.close()})
}
async function test(count){
 assert([10,100,500,1000,5000].includes(count))
 const dir=mkdtempSync(join(tmpdir(),'dao-soak-'))
 const launch=()=>fork(fileURLToPath(import.meta.url),['host',dir],{stdio:['ignore','inherit','inherit','ipc']})
 let child=launch()
 const connections=new Set(),players=[],delay=createHistogram()
 let duplicates=0,errors=0
 try{
  const [port]=await once(child,'message')
  let url='ws://127.0.0.1:'+port+'/pvp/socket'
  async function connect(p){
   const ws=new WebSocket(url);p.ws=ws;connections.add(ws)
   ws.once('close',()=>connections.delete(ws))
   ws.on('error',()=>{errors++})
   ws.on('message',buf=>{
    const m=JSON.parse(buf)
    if(m.type==='error'){errors++;return}
    if(m.type==='change'&&m.seq>0){
     if(p.events.has(m.seq))duplicates++
     p.events.add(m.seq)
     ws.send(JSON.stringify({type:'sync',after:m.seq-1}))
    }
    if(m.type==='snapshot'){p.ready=true;p.room=m.room
     if(p.sent&&m.room?.state?.actionSequence===1){record(delay,performance.now()-p.sent);p.sent=0}
    }
   })
   await once(ws,'open');ws.send(JSON.stringify({type:'auth',token:'test-'+p.id}))
  }
  const until=async (ok,ms)=>{const end=Date.now()+ms;while(!ok()){
   if(errors||Date.now()>end)throw Error('fixture timed out or received errors: '+errors)
   await sleep(20)
  }}
  async function restart(){
   const ended=once(child,'exit');child.disconnect();await ended
   child=launch();const [port]=await once(child,'message');url='ws://127.0.0.1:'+port+'/pvp/socket'
   for(const p of players)p.ready=false
   await Promise.all(players.map(connect))
   await until(()=>players.every(p=>p.ready),10000)
  }
  for(let i=0;i<count;i+=50){
   if(freemem()<700*mib)throw Error('memory guard')
   const batch=Array.from({length:Math.min(count-i,50)},(_,j)=>({id:i+j,events:new Set()}))
   players.push(...batch);await Promise.all(batch.map(connect));await until(()=>batch.every(p=>p.ready),10000)
  }
  for(const p of players.filter(p=>p.id%2===0))p.ws.send(JSON.stringify({type:'create'}))
  await until(()=>players.every(p=>p.id%2||p.room?.phase==='waiting'),20000)
  for(const p of players.filter(p=>p.id%2))p.ws.send(JSON.stringify({type:'join',code:players[p.id-1].room.code}))
  await until(()=>players.every(p=>p.room?.phase==='playing'),25000)
  const at=performance.now()
  for(const p of players){
   p.sent=at
   if(p.room.side==='red')p.ws.send(JSON.stringify({type:'action',code:p.room.code,version:0,request:'opening',
    intent:{kind:'MOVE',pieceId:'red-SOLDIER-0',to:{column:0,row:5}}}))
  }
  await until(()=>players.every(p=>p.room.state.actionSequence===1),25000)
  const burstMs=performance.now()-at
  const churn=players.filter(p=>p.id%20===0)
  for(let pass=0;pass<3;pass++){
   for(let i=0;i<churn.length;i+=25)await Promise.all(churn.slice(i,i+25).map(async p=>{
    p.ws.close();await once(p.ws,'close');p.ready=false;await connect(p);await until(()=>p.ready,8000)
   }))
  }
  const reboot=process.argv.includes('--restart')
  if(reboot){
   const deadlines=players.map(p=>p.room.state.turnDeadlineAt)
   await restart()
   assert.deepEqual(players.map(p=>p.room.state.turnDeadlineAt),deadlines)
  }
  const campaign=process.argv.includes('--campaign')
  if(campaign){
   for(let seq=1;seq<60;seq++){
    await sleep(5000)
    for(const p of players){
     if(p.room.side!==p.room.state.side)continue
     const side=p.room.side, horse=p.room.state.match.pieces.find(u=>u.id===side+'-HORSE-1')
     const rank=horse.position.column===1?2:0
     p.ws.send(JSON.stringify({type:'action',code:p.room.code,version:seq,request:'move-'+seq,
      intent:{kind:'MOVE',pieceId:horse.id,to:{column:rank===2?2:1,row:side==='red'?9-rank:rank}}}))
    }
    await until(()=>players.every(p=>p.room.state.actionSequence===seq+1),15000)
   }
  }
  await until(()=>players.every(p=>p.room?.phase==='finished'),200000)
  for(let i=0;i<count;i+=2){
   assert.deepEqual(players[i].room.state,players[i+1].room.state)
   assert.equal(players[i].room.state.actionSequence,campaign?60:6)
   assert.equal(players[i].room.state.timeoutLoser,campaign?null:'black')
  }
  if(reboot){
   const finals=players.map(p=>p.room.state)
   await restart()
   assert.deepEqual(players.map(p=>p.room.state),finals)
  }
  child.send('stats')
  const [stats]=await once(child,'message')
  console.log(JSON.stringify({count,finishedRooms:count/2,connected:connections.size,reconnects:churn.length*3,
   burstPerSecond:Math.round(count/2*1000/burstMs),latencyMs:quantiles(delay),elapsedSec:Math.round((performance.now()-at)/1000),
   errors,duplicates,...stats}))
  assert.equal(duplicates,0)
 }finally{for(const ws of connections)ws.terminate();child.disconnect()}
}
if(process.argv[2]==='host')await host(process.argv[3])
else await test(Number(process.argv[2]??10))
