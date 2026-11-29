// @vitest-environment node
import {createServer} from 'node:http'
import {once} from 'node:events'
import {WebSocket} from 'ws'
import {expect,it,vi} from 'vitest'
import {attachArena} from './socket.mjs'

it('coalesces outstanding snapshot reads while the other player can still take a turn',async()=>{
 const host=createServer(),peers=[]
 const code='1111111111111111'
 let sequence=0,begin,finish
 const started=new Promise(done=>{begin=done}),held=new Promise(done=>{finish=done})
 const rooms={restore:()=>code,nextDeadline:()=>null,
  snapshot:async player=>({code,side:player==='a'?'red':'black',phase:'playing',state:{actionSequence:sequence}}),
  history:vi.fn(async()=>[]),act:vi.fn(async()=>[{code,seq:++sequence}])}
 const stop=attachArena(host,rooms,async id=>({id,expires:Date.now()+60000}))
 async function connect(id){
  const ws=new WebSocket('ws://127.0.0.1:'+host.address().port+'/pvp/socket')
  peers.push(ws)
  await once(ws,'open')
  const ready=once(ws,'message');ws.send(JSON.stringify({type:'auth',token:id}));await ready
  return ws
 }
 try{
  host.listen(0,'127.0.0.1');await once(host,'listening')
  const a=await connect('a'),b=await connect('b'),snapshots=[]
  a.on('message',raw=>{const p=JSON.parse(raw);if(p.type==='snapshot')snapshots.push(p.room.state.actionSequence)})
  rooms.history.mockClear().mockImplementationOnce(async()=>{begin();await held;return []})
  const sync=()=>a.send(JSON.stringify({type:'sync',after:0}))
  sync();await started
  for(let i=0;i<5;i++)sync()
  const changed=once(b,'message')
  b.send(JSON.stringify({type:'action',code,version:0,request:'one',intent:{kind:'MOVE',pieceId:'black-SOLDIER-0',to:{column:0,row:4}}}))
  expect(JSON.parse((await changed)[0])).toMatchObject({type:'change',seq:1})
  expect(rooms.history).toHaveBeenCalledTimes(1)
  finish()
  await vi.waitFor(()=>expect(snapshots).toEqual([0,1]))
  expect(rooms.history).toHaveBeenCalledTimes(2);expect(rooms.act).toHaveBeenCalledOnce()
 }finally{finish();stop();for(const ws of peers)ws.terminate();await new Promise(done=>host.close(done))}
})
