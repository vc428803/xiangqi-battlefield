import assert from 'node:assert/strict'
import {randomUUID} from 'node:crypto'
import {once} from 'node:events'
import {createServer} from 'node:http'
import {attachArena} from '../../server/socket.mjs'
import {postgresPrivate} from '../../server/postgres-private.mjs'
import {testSocketClient} from './test-socket-client.mjs'

const moves=[['red-CANNON-1',1,0],['black-ADVISOR-3',4,1],['red-CANNON-1',4,0]]
const percentiles=values=>{
 const sorted=[...values].sort((a,b)=>a-b)
 return Object.fromEntries([50,95,99].map(p=>['p'+p,Number(sorted[Math.ceil(sorted.length*p/100)-1].toFixed(2))]))
}

// Invoked only by the disposable PostgreSQL cluster runner. Includes BEGIN/COMMIT in SQL counts.
export async function checkPostgresSync(db,rules){
 for(const width of [1,3])for(const compact of [false,true]){
  const times=[],rejoins=[],sizes=[],waits=[]
  let measuring=false,queries=0,logs=0,peakQueued=0
  async function connect(){
   const start=performance.now(),pending=db.connect()
   if(measuring)peakQueued=Math.max(peakQueued,db.waitingCount)
   const client=await pending
   if(measuring)waits.push(performance.now()-start)
   return {release:()=>client.release(),query:(...args)=>{
    if(measuring){queries++;if(/select .*entry from dao_game.private_actions/i.test(args[0]))logs++}
    return client.query(...args)
   }}
  }
  const counted={connect,async query(...args){const c=await connect();try{return await c.query(...args)}finally{c.release()}}}
  const server=createServer(),peers=[],allowed=new Set()
  const stop=attachArena(server,postgresPrivate(counted,rules),async id=>allowed.has(id)?
   {id,name:'隔離驗收',expires:Date.now()+120000}:null)
  await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve))
  const join=id=>testSocketClient(server,id,peers,compact?'board-v1':undefined)
  try{
   for(let batch=0;batch<4;batch++){
    const games=[]
    for(let i=0;i<width;i++){
     const ids=[randomUUID(),randomUUID()]
     ids.forEach(id=>allowed.add(id))
     const a=await join(ids[0]),b=await join(ids[1])
     a.send({type:'create'})
     const {room:{code}}=await a.take(m=>m.type==='snapshot')
     b.send({type:'join',code})
     const playing=m=>m.type==='snapshot'&&m.room?.phase==='playing'
     const [opening]=await Promise.all([a.take(playing),b.take(playing)])
     games.push({code,players:opening.room.side==='red'?[a,b]:[b,a]})
    }
    for(const [seq,[pieceId,column,row]] of moves.entries()){
     measuring=true
     const boards=await Promise.all(games.map(async({code,players})=>{
      const started=performance.now()
      players[seq%2].send({type:'action',code,request:randomUUID(),version:seq,intent:{kind:'MOVE',pieceId,to:{column,row}}})
      const snapshots=await Promise.all(players.map(async peer=>{
       await peer.take(m=>m.type==='change'&&m.seq===seq+1)
       peer.send({type:'sync',after:seq})
       return peer.take(m=>m.type==='snapshot'&&m.room?.state?.actionSequence===seq+1)
      }))
      times.push(performance.now()-started)
      for(const packet of snapshots){
       sizes.push(Buffer.byteLength(JSON.stringify(packet)))
       assert.equal('log' in packet,!compact)
       assert.equal('history' in packet.room.state,!compact)
      }
      assert.deepEqual(snapshots[0].room.state,snapshots[1].room.state)
      if(seq===2)assert.equal(snapshots[0].room.state.match.result.criterion,'general-captured')
      return snapshots[0].room.state
     }))
     measuring=false
     if(seq===0)for(const [index,{players}] of games.entries()){
      const old=players[1],closed=once(old.ws,'close');old.ws.close();await closed
      const started=performance.now()
      players[1]=await join(old.id);rejoins.push(performance.now()-started)
      assert.deepEqual(players[1].room.state,boards[index])
     }
    }
    for(const {players} of games)for(const {ws} of players)ws.close()
   }
   assert.equal(logs,compact?0:times.length*2)
   console.log(JSON.stringify({protocol:compact?'board-v1':'legacy',simultaneousRooms:width,moves:times.length,
    bothBoardsMs:percentiles(times),snapshotBytes:percentiles(sizes),reconnectMs:percentiles(rejoins),
    poolAcquireMs:percentiles(waits),peakQueued,sqlPerMove:queries/times.length,historyReads:logs}))
  }finally{for(const ws of peers)ws.terminate();stop();await new Promise(resolve=>server.close(resolve))}
 }
}
