import assert from 'node:assert/strict'
import {createServer} from 'node:http'
import {once} from 'node:events'
import {mkdtempSync} from 'node:fs'
import {join} from 'node:path'
import {tmpdir} from 'node:os'
import {WebSocket} from 'ws'
import {rolldown} from 'rolldown'
import {openRooms} from '../../server/rooms.mjs'
import {attachArena} from '../../server/socket.mjs'

// This harness always owns its loopback listener, throwaway identities and database.
const bundle=await rolldown({input:'src/game/online/turn.ts',platform:'node'})
const {output}=await bundle.generate({format:'es'})
await bundle.close()
const rules=await import('data:text/javascript;base64,'+Buffer.from(output[0].code).toString('base64'))
const dir=mkdtempSync(join(tmpdir(),'dao-arena-'))
const path=join(dir,'restore.sqlite')
let now=100
let rooms=openRooms(path,rules,()=>now)
const code=rooms.lobby('first','create')
rooms.rememberPlayer('first','測試甲')
rooms.rememberPlayer('second','測試乙')
assert.deepEqual(rooms.records('first','xiangqi-capture-v1',null,true),[])
assert.throws(()=>rooms.lobby('first','join',code))
rooms.lobby('second','join',code)
const red=rooms.snapshot('first',code).side==='red'?'first':'second'
const black=red==='first'?'second':'first'
assert.throws(()=>rooms.snapshot('stranger',code))
const first={code,version:0,request:'first-action',intent:{kind:'MOVE',pieceId:'red-CANNON-1',to:{column:1,row:0}}}
assert.throws(()=>rooms.act(black,first))
assert.equal(rooms.act(red,first).length,1)
assert.equal(rooms.act(red,first).length,0)
assert.throws(()=>rooms.act(black,{...first,request:'stale'}))
rooms.close();rooms=openRooms(path,rules,()=>now)
assert.equal(rooms.restore(black),code)
assert.equal(rooms.snapshot(black,code).state.actionSequence,1)
const restored=rooms.snapshot(black,code).state
assert.equal(restored.match.pieces.length,31)
assert.equal(restored.lastMove.capture,'black-HORSE-1')
assert.deepEqual(restored.match.pieces.find(p=>p.id==='black-CANNON-1').position,{column:1,row:2})
now+=180_000
assert.equal(rooms.act(black,{...first,request:'late',version:1})[0].entry.kind,'TIMEOUT')
now+=720_000
rooms.drain()
assert.equal(rooms.snapshot(red,code).state.timeoutLoser,'black')
assert.equal(rooms.history(black,code,0).length,6)
const records=id=>rooms.records(id,'xiangqi-capture-v1',null,true)
assert.deepEqual(records('stranger'),[])
assert.deepEqual(rooms.records(red,'online-turn-v1',null,true),[])
assert.equal(records(red)[0].outcome,'W')
assert.equal(records(black)[0].outcome,'L')
assert.equal(records(red)[0].reason,'timeout')
assert.equal(records(red)[0].started,100)
assert.equal(records(red)[0].opponent,black==='first'?'測試甲':'測試乙')
now++
const second=rooms.lobby(red,'create')
rooms.lobby(black,'join',second)
rooms.act(red,{code:second,version:0,request:'resign',intent:{kind:'RESIGN'}})
assert.equal(records(red).length,2)
assert.equal(records(red)[0].reason,'resignation')
assert.equal(records(red)[0].outcome,'L')
assert.equal(rooms.records(red,'xiangqi-capture-v1',records(red)[0],true).length,1)
rooms.close()
console.log('Persistence, authorization, idempotency and deadline recovery passed.')
if(process.argv.includes('--clock')){
 const {checkClock}=await import('./pvp-clock-check.mjs')
 await checkClock(rules)
}
const sizes=process.argv.slice(2).filter(arg=>arg!=='--clock').map(Number)
for(const count of sizes.length?sizes:[10,100,500,1000,5000]){
 assert([10,100,500,1000,5000].includes(count))
 const store=openRooms(join(dir,'load-'+count+'.sqlite'),rules)
 const server=createServer()
 const stop=attachArena(server,store,async token=>/^fixture-[0-9]+$/.test(token)?{id:token,expires:Date.now()+300000}:null,{maxClients:5000,maxAuthenticating:64})
 server.listen(0,'127.0.0.1');await once(server,'listening')
 const clients=[],latencies=[],connectTimes=[]
 const cpu=process.cpuUsage(),start=performance.now()
 let peak=process.memoryUsage().rss,errors=0
 const sample=setInterval(()=>{peak=Math.max(peak,process.memoryUsage().rss)},100)
 async function client(n){
  const at=performance.now(),ws=new WebSocket('ws://127.0.0.1:'+server.address().port+'/pvp/socket')
  clients.push(ws)
  let waiter
  const queue=[]
  ws.on('message',bytes=>{const p=JSON.parse(bytes);if(p.type==='change'&&p.seq>0)send({type:'sync',after:p.seq-1})
   if(p.type==='snapshot'||p.type==='error'){queue.push(p);waiter?.()}})
  function send(m){ws.send(JSON.stringify(m))}
  async function snapshot(check){
   const until=Date.now()+15000
   while(true){
    while(queue.length){const p=queue.shift();if(p.type==='error')throw Error(p.message);if(check(p.room))return p.room}
    if(Date.now()>=until)throw Error('snapshot timeout')
    await new Promise(resolve=>{const tm=setTimeout(resolve,until-Date.now());waiter=()=>{clearTimeout(tm);resolve()}})
    waiter=null
   }
  }
  await once(ws,'open');send({type:'auth',token:'fixture-'+n});await snapshot(r=>r===null)
  connectTimes.push(performance.now()-at)
  return {send,snapshot}
 }
 async function pair(n){
  const [a,b]=await Promise.all([client(n),client(n+1)])
  a.send({type:'create'});const waiting=await a.snapshot(r=>r?.phase==='waiting')
  b.send({type:'join',code:waiting.code})
  const [ra]=await Promise.all([a,b].map(c=>c.snapshot(r=>r?.phase==='playing')))
  const at=performance.now()
  ;(ra.side==='red'?a:b).send({type:'action',...first,code:ra.code})
  const [sa,sb]=await Promise.all([a,b].map(c=>c.snapshot(r=>r?.state?.actionSequence===1)))
  assert.deepEqual(sa.state,sb.state)
  latencies.push(performance.now()-at)
  if(n===0){
   const redSeat=ra.side==='red'?a:b,blackSeat=redSeat===a?b:a
   blackSeat.send({type:'action',code:ra.code,request:'open-file',version:1,intent:{kind:'MOVE',pieceId:'black-ADVISOR-3',to:{column:4,row:1}}})
   await Promise.all([a,b].map(c=>c.snapshot(r=>r?.state?.actionSequence===2)))
   redSeat.send({type:'action',code:ra.code,request:'take-general',version:2,intent:{kind:'MOVE',pieceId:'red-CANNON-1',to:{column:4,row:0}}})
   const [end,other]=await Promise.all([a,b].map(c=>c.snapshot(r=>r?.phase==='finished')))
   assert.deepEqual(end.state,other.state)
   assert.deepEqual(end.state.match.result,{winner:'RED',criterion:'general-captured'})
  }
 }
 try{
  for(let i=0;i<count;i+=50){
   const results=await Promise.allSettled(Array.from({length:Math.min(50,count-i)/2},(_,j)=>pair(i+2*j)))
   for(const r of results)if(r.status==='rejected'){errors++;console.error(r.reason.message)}
   if(errors)break
  }
  const quant=(v,p)=>Number(v.sort((a,b)=>a-b)[Math.max(0,Math.ceil(v.length*p)-1)]?.toFixed(1))
  const elapsed=performance.now()-start,usage=process.cpuUsage(cpu)
  console.log(JSON.stringify({players:count,open:clients.filter(c=>c.readyState===1).length,consistentPairs:latencies.length,
   errors,actionP95ms:quant(latencies,.95),actionP99ms:quant(latencies,.99),authP95ms:quant(connectTimes,.95),
   elapsedMs:Math.round(elapsed),sqlStatements:store.queryCount(),connections:1,
   cpuCorePct:Math.round((usage.user+usage.system)/elapsed/10),combinedPeakRSSMiB:Math.round(Math.max(peak,process.memoryUsage().rss)/1048576)}))
  assert.equal(errors,0)
 }finally{clearInterval(sample);stop();for(const c of clients)c.terminate();await new Promise(r=>server.close(r));store.close()}
}
