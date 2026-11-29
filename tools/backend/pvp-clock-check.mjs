import assert from 'node:assert/strict'
import {createServer} from 'node:http'
import {once} from 'node:events'
import {WebSocket} from 'ws'
import {attachArena} from '../../server/socket.mjs'
import {openRooms} from '../../server/rooms.mjs'

// Exercise real 30-second scheduling and transport separately from rule-clock tests.
export async function checkClock(rules){
 const rooms=openRooms(':memory:',rules)
 const http=createServer()
 const stop=attachArena(http,rooms,async id=>['clock-a','clock-b'].includes(id)?{id,expires:Date.now()+600000}:null)
 http.listen(0,'127.0.0.1');await once(http,'listening')
 const sockets=[]
 async function open(id){
  const ws=new WebSocket('ws://127.0.0.1:'+http.address().port+'/pvp/socket')
  sockets.push(ws)
  const messages=[]
  let wake
  ws.on('message',data=>{messages.push(JSON.parse(data));wake?.()})
  const send=data=>ws.send(JSON.stringify(data))
  async function take(test){
   const deadline=Date.now()+35000
   for(;;){
    const index=messages.findIndex(test)
    if(index>=0)return messages.splice(index,1)[0]
    const left=deadline-Date.now()
    if(left<=0)throw Error('expected clock event did not arrive')
    await new Promise(resolve=>{const alarm=setTimeout(resolve,left);wake=()=>{clearTimeout(alarm);resolve()}})
   }
  }
  await once(ws,'open');send({type:'auth',token:id})
  return {ws,send,take}
 }
 try{
  const a=await open('clock-a')
  await a.take(e=>e.type==='snapshot')
  a.send({type:'quick'})
  const waiting=await a.take(e=>e.room?.phase==='waiting')
  const b=await open('clock-b')
  await b.take(e=>e.type==='snapshot')
  b.send({type:'quick'})
  const ar=(await a.take(e=>e.room?.phase==='playing')).room
  const br=(await b.take(e=>e.room?.phase==='playing')).room
  assert.equal(ar.code,waiting.room.code);assert.equal(br.code,ar.code)
  assert.notEqual(ar.side,br.side)
  const red=ar.side==='red'?a:b,black=ar.side==='red'?b:a
  const command={type:'action',request:'first',version:0,code:ar.code,intent:{kind:'MOVE',pieceId:'red-SOLDIER-0',to:{column:0,row:5}}}
  black.send(command);await black.take(e=>e.type==='error')
  red.send({...command,intent:{...command.intent,hp:0}});await red.take(e=>e.type==='error')
  red.send(command)
  await Promise.all([a,b].map(c=>c.take(e=>e.events?.includes('action.resolved'))))
  red.send(command);const ack=await red.take(e=>e.room?.state?.actionSequence===1)
  const expectedDeadline=ack.room.state.turnDeadlineAt
  black.ws.close();await once(black.ws,'close')
  await red.take(e=>e.type==='player.disconnected')
  const back=await open(black===a?'clock-a':'clock-b')
  const restored=(await back.take(e=>e.room?.phase==='playing')).room
  assert.equal(restored.state.turnDeadlineAt,expectedDeadline)
  await red.take(e=>e.type==='player.reconnected')
  for(let i=2;i<=6;i++){
   const [r,s]=await Promise.all([red,back].map(c=>c.take(e=>e.events?.includes('turn.timeout')&&e.seq===i)))
   assert.deepEqual(r,s)
  }
  for(const c of [red,back])c.send({type:'sync',after:0})
  const [r,s]=await Promise.all([red,back].map(c=>c.take(e=>e.room?.phase==='finished')))
  assert.deepEqual(r.room.state,s.room.state)
  assert.equal(r.room.state.timeoutLoser,'black');assert.equal(r.log.length,6)
  console.log('REAL CLOCK: 5 successive 30-second deadlines, reconnect, replay, quick match and identical terminal snapshots passed.')
 }finally{stop();for(const ws of sockets)ws.terminate();await new Promise(r=>http.close(r));rooms.close()}
}
