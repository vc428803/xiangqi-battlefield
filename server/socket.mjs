import {WebSocketServer,WebSocket} from 'ws'

function intentFrom(raw){
 if(raw?.kind==='RESIGN'&&Object.keys(raw).length===1)return {kind:'RESIGN'}
 if(!raw||typeof raw.pieceId!=='string'||raw.pieceId.length>80||
  !['MOVE','ATTACK','SKILL','FORMATION'].includes(raw.kind))throw Error('指令格式錯誤')
 if(Object.keys(raw).some(k=>!['pieceId','kind','targetId','to'].includes(k)))throw Error('不接受結算欄位')
 const {pieceId,kind,targetId,to}=raw
 if(targetId!==undefined&&typeof targetId!=='string')throw Error('無效目標')
 if(to!==undefined&&(!to||!Number.isInteger(to.column)||!Number.isInteger(to.row)))throw Error('無效座標')
 return {kind,pieceId,targetId,to:to&&{column:to.column,row:to.row}}
}
export function attachArena(http,rooms,authenticate,{maxClients=128,maxAuthenticating=16,formal=false}={}){
 const wss=new WebSocketServer({noServer:true,maxPayload:4096,perMessageDeflate:false})
 let authenticating=0
 const channels=new Map(), sessions=new Map()
 const send=(ws,data)=>{if(ws.readyState===WebSocket.OPEN){if(ws.bufferedAmount>262144)ws.terminate();else ws.send(JSON.stringify(data))}}
 function broadcast(code,fn){for(const peer of channels.get(code)??[])fn(peer)}
 function notify(changes){
  for(const change of changes)broadcast(change.code,ws=>send(ws,{type:'change',...change}))
 }
 let alarm
 function schedule(){
  if(formal)return
  clearTimeout(alarm)
  const next=rooms.nextDeadline()
  if(next!==null)alarm=setTimeout(()=>{notify(rooms.drain());schedule()},Math.max(0,next-Date.now()))
 }
 function presence(ws,event){broadcast(ws.room,other=>{if(other.player!==ws.player)send(other,{type:event,side:ws.side,code:ws.room})})}
 function leave(ws){
  const peers=channels.get(ws.room)
  if(!peers)return
  peers.delete(ws)
  if(![...peers].some(peer=>peer.player===ws.player))presence(ws,'player.disconnected')
  if(!peers.size)channels.delete(ws.room)
 }
 async function sync(ws,code,after){
  if(!code){send(ws,{type:'snapshot',room:null});return}
  const room=await rooms.snapshot(ws.player,code)
  if(ws.readyState!==WebSocket.OPEN)return
  if(ws.room!==code){
   leave(ws);ws.room=code;ws.side=room.side
   if(!channels.has(code))channels.set(code,new Set())
   const group=channels.get(code),first=![...group].some(other=>other.player===ws.player)
   group.add(ws)
   if(first)presence(ws,'player.reconnected')
  }
  send(ws,{type:'snapshot',room,log:await rooms.history(ws.player,code,after)})
 }
 function upgrade(req,socket,head){
  if(req.url!==(formal?'/peak/socket':'/pvp/socket'))return
  if(req.headers.origin && !['http://'+req.headers.host,'https://'+req.headers.host].includes(req.headers.origin)){socket.destroy();return}
  if(wss.clients.size>=maxClients){socket.end('HTTP/1.1 503 Service Unavailable\r\nConnection: close\r\n\r\n');return}
  wss.handleUpgrade(req,socket,head,ws=>wss.emit('connection',ws))
 }
 http.on('upgrade',upgrade)
 const heartbeat=setInterval(()=>{
  for(const ws of wss.clients){if(ws.alive===false){ws.terminate();continue}ws.alive=false;ws.ping()}
 },30_000)
 wss.on('connection',ws=>{
  let pending=false, credits=24, last=performance.now()
  ws.on('pong',()=>{ws.alive=true})
  let expires=setTimeout(()=>ws.close(1008),8000)
  ws.on('error',()=>ws.terminate())
  ws.on('close',()=>{clearTimeout(expires);leave(ws)
   if(ws.player){const count=sessions.get(ws.player)-1;if(count)sessions.set(ws.player,count);else sessions.delete(ws.player)}})
  ws.on('message',async bytes=>{
   try{
    const now=performance.now()
    credits=Math.min(24,credits+(now-last)*0.006);last=now
    if(credits<1){ws.close(1008);return}
    credits--
    const m=JSON.parse(bytes.toString())
    if(!ws.player){
     if(pending||m.type!=='auth'||typeof m.token!=='string'){ws.close(1008);return}
     pending=true
     if(authenticating>=maxAuthenticating){ws.close(1013);return}
     authenticating++
     let user
     try{user=await authenticate(m.token)}finally{authenticating--}
     if(!user||user.expires<=Date.now()){ws.close(1008);return}
     if(ws.readyState!==WebSocket.OPEN)return
     if((sessions.get(user.id)??0)>=4){ws.close(1013);return}
     rooms.rememberPlayer?.(user.id,user.name)
     sessions.set(user.id,(sessions.get(user.id)??0)+1)
     ws.player=user.id;ws.validUntil=user.expires
     clearTimeout(expires);expires=setTimeout(()=>ws.close(4001),Math.min(user.expires-Date.now(),2147483647))
     if(formal&&!/^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/.test(m.matchId))throw Error('無效戰局')
     await sync(ws,formal?m.matchId:rooms.restore(ws.player),0);return
    }
    if(Date.now()>=ws.validUntil){ws.close(4001);return}
    if(['create','join','quick'].includes(m.type)){
     if(formal)throw Error('請從山峰報名')
     if(m.type==='join'&&!/^[a-f0-9]{16}$/.test(m.code))throw Error('無效房號')
     const code=rooms.lobby(ws.player,m.type,m.type==='join'?m.code:undefined)
     await sync(ws,code,0)
     if(rooms.snapshot(ws.player,code).phase==='playing'){
      broadcast(code,other=>{send(other,{type:'change',code,seq:0,events:['match.started','turn.started']});void sync(other,code,0).catch(()=>other.close(1011))})
     }
     schedule();return
    }
    if(!ws.room)throw Error('尚未加入房間')
    if(m.type==='sync'){await sync(ws,ws.room,Number.isInteger(m.after)?m.after:0);return}
    if(m.type!=='action'||m.code!==ws.room||!Number.isSafeInteger(m.version)||
     typeof m.request!=='string'||!/^[a-zA-Z0-9-]{1,64}$/.test(m.request))throw Error('無效請求')
    const changes=await rooms.act(ws.player,{code:ws.room,request:m.request,version:m.version,intent:intentFrom(m.intent)})
    notify(changes)
    if(!changes.length)await sync(ws,ws.room,m.version)
    schedule()
   }catch(e){
    if(!ws.player){ws.close(1008);return}
    send(ws,{type:'error',message:e instanceof Error&&!e.code?e.message.slice(0,100):'請求未完成'})
   }
  })
 })
 schedule()
 let stopped=false,worker
 async function runWorker(){
  try{notify(await rooms.tick())}catch{console.error('Peak worker transaction failed')}
  if(!stopped)worker=setTimeout(()=>void runWorker(),1000)
 }
 if(formal)void runWorker()
 return ()=>{stopped=true;clearTimeout(worker);clearInterval(heartbeat);clearTimeout(alarm);http.off('upgrade',upgrade);for(const ws of wss.clients)ws.terminate();wss.close()}
}
