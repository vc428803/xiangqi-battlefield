
import assert from 'node:assert/strict'
import {createServer} from 'node:http'
import {once} from 'node:events'
import {randomUUID} from 'node:crypto'
import {testSocketClient} from './test-socket-client.mjs'
import {attachArena} from '../../server/socket.mjs'
import {postgresPrivate} from '../../server/postgres-private.mjs'
import {postgresRecords} from '../../server/player-records.mjs'

export async function checkGameSocket(pool,rules){
 const ids=[randomUUID(),randomUUID()]
 const server=createServer()
 const stop=attachArena(server,postgresPrivate(pool,rules,Date.now,30_000),async token=>
  ids.includes(token)?{id:token,name:'隔離測試',expires:Date.now()+60000}:null)
 await new Promise(r=>server.listen(0,'127.0.0.1',r))
 const peers=[]
 const connect=(id,view)=>testSocketClient(server,id,peers,view)

 try{
  const a=await connect(ids[0]),b=await connect(ids[1])
  a.send({type:'create'})
  const {code}=(await a.take(m=>m.type==='snapshot')).room
  b.send({type:'join',code})
  const playing=m=>m.type==='snapshot'&&m.room?.phase==='playing'
  const first=(await a.take(playing)).room
  const seat=first.side
  assert.equal(first.state.turnDeadlineAt-first.state.turnStartedAt,30_000)
  assert.deepEqual((await b.take(playing)).room.state,first.state)
  const sides=seat==='red'?[a,b]:[b,a]
  for(const [seq,[pieceId,column,row]] of [['red-CANNON-1',1,0],['black-ADVISOR-3',4,1],['red-CANNON-1',4,0]].entries()){
   const actor=sides[seq%2]
   actor.send({type:'action',code,request:randomUUID(),version:seq,intent:{kind:'MOVE',pieceId,to:{column,row}}})
   const states=await Promise.all(sides.map(async p=>{
    await p.take(m=>m.type==='change'&&m.seq===seq+1)
    p.send({type:'sync',after:seq})
    return (await p.take(m=>m.type==='snapshot'&&m.room.state.actionSequence===seq+1)).room.state
   }))
   assert.ok(Array.isArray(states[0].history))
   if(seq===0)assert.deepEqual(states[0],states[1])
   else{
    assert.equal('history' in states[1],false)
    assert.deepEqual({...states[1],history:states[0].history},states[0])
   }
   assert.equal(states[0].turnDeadlineAt-states[0].turnStartedAt,30_000)
   if(seq===0){
    const id=sides[1].id
    const closed=once(sides[1].ws,'close');sides[1].ws.close();await closed
    sides[1]=await connect(id,'board-v1')
    assert.equal('history' in sides[1].room.state,false)
    assert.deepEqual({...sides[1].room.state,history:states[0].history},states[0])
   }
  }
  assert.equal((await postgresRecords(pool,sides[0].id,'private',null)).page[0].reason,'general-captured')
  assert.equal((await postgresRecords(pool,sides[1].id,'private',null)).summary.losses,1)
  assert.equal((await pool.query("select count(*)::int n from dao_game.stone_rewards where mode='private' and match_id=$1",[code])).rows[0].n,0)
  console.log('Two isolated WebSocket clients matched snapshots, restored a seat, captured the general and read opposite results.')
 }finally{for(const ws of peers)ws.terminate();stop();await new Promise(r=>server.close(r))}
}
