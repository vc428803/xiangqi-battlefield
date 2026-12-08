import {once} from 'node:events'
import {WebSocket} from 'ws'

// Local fixtures only. Event-driven receipt avoids rounding latency to a polling interval.
export async function testSocketClient(server,id,peers,view,resumeCode,{formal=false,origin}={}){
 const ws=new WebSocket('ws://127.0.0.1:'+server.address().port+(formal?'/peak/socket':'/pvp/socket'),{origin})
 peers.push(ws)
 const queued=[],listeners=new Set()
 ws.on('message',raw=>{
  const packet=JSON.parse(raw)
  for(const accept of listeners)if(accept(packet))return
  queued.push(packet)
 })
 const send=data=>ws.send(JSON.stringify(data))
 function take(test){
  return new Promise((resolve,reject)=>{
   const timer=setTimeout(()=>{listeners.delete(accept);reject(Error('Isolated socket reply timed out'))},8000)
   function accept(packet){
    if(!test(packet)&&!['error','busy'].includes(packet.type))return false
    clearTimeout(timer);listeners.delete(accept)
    if(['error','busy'].includes(packet.type))reject(Error(packet.message));else resolve(packet)
    return true
   }
   const i=queued.findIndex(accept)
   if(i>=0)queued.splice(i,1);else listeners.add(accept)
  })
 }
 await once(ws,'open')
 send({type:'auth',token:id,view,...(formal?{matchId:resumeCode}:{resumeCode})})
 const room=(await take(m=>m.type==='snapshot')).room
 return {ws,take,send,room,id}
}
