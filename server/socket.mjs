import {WebSocketServer,WebSocket} from 'ws'
import {AuthCapacityError} from './auth.mjs'
import {hostTraffic,peerAddress,TrafficBusy} from './traffic.mjs'
import {startPeakWorker} from './peak-scheduler.mjs'

// Only these game messages are intended for the player. Driver and parser errors stay private.
const playerMessages=new Set([
 '無效著法','無效房號','房間無法加入','已有對局','已在房內','已有對局，請繼續目前棋局',
 '對戰儲存容量已達開房上限','無此對局權限','無此戰局權限','此對局無法行動','歷史對局僅供查閱',
 '對局已結束','行動方或版本不符','對局版本已更新','目前無法行動','不合法的象棋著法',
 '請從山峰報名','尚未加入房間','無效請求',
])
const lobbyTypes=new Set(['create','join','quick'])
const privateRoomCode=/^[a-f0-9]{16}$/
const peakMatchId=/^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/

export function playerErrorMessage(error){
 return playerMessages.has(error?.message)?error.message:'請求未完成'
}

export function acceptsGameOrigin(headers,socket){
 const host=headers.host
 if(typeof host!=='string')return false
 const address=socket.localAddress?.replace(/^::ffff:/,'')
 const localHost=address?.includes(':')?'['+address+']':address
 const hostName=host.replace(/:\d{1,5}$/,'')
 if(![localHost,'localhost','127.0.0.1','[::1]'].includes(hostName))return false
 const expected=(socket.encrypted?'https://':'http://')+host
 return headers.origin===undefined||headers.origin===expected
}

function intentFrom(raw){
 if(raw?.kind==='RESIGN'&&Object.keys(raw).length===1)return {kind:'RESIGN'}
 if(raw?.kind!=='MOVE'||typeof raw.pieceId!=='string'||raw.pieceId.length>80||
  Object.keys(raw).some(k=>!['kind','pieceId','to'].includes(k))||
  !Number.isInteger(raw.to?.column)||raw.to.column<0||raw.to.column>8||
  !Number.isInteger(raw.to?.row)||raw.to.row<0||raw.to.row>9)throw Error('無效著法')
 return {kind:'MOVE',pieceId:raw.pieceId,to:{column:raw.to.column,row:raw.to.row}}
}
export function attachArena(http,rooms,authenticate,{
 maxClients=128,maxAuthenticating=16,maxPending=16,maxPendingPerSource=4,authTimeout=8000,
 reconnectReserve=Math.min(4,Math.floor(maxClients/4)),formal=false,acceptsOrigin=acceptsGameOrigin,
 sourceAddress=req=>peerAddress(req.socket),
}={}){
 const traffic=hostTraffic(authenticate)
 const wss=new WebSocketServer({noServer:true,maxPayload:4096,perMessageDeflate:false,closeTimeout:1000})
 let authenticating=0,authenticated=0,pendingCount=0
 const pendingBySource=new Map()
 const channels=new Map(), sessions=new Map()
 function send(ws,data){
  if(ws.readyState!==WebSocket.OPEN)return
  if(ws.bufferedAmount>262144){ws.terminate();return}
  ws.send(JSON.stringify(data))
 }
 function broadcast(code,fn){for(const peer of channels.get(code)??[])fn(peer)}
 function notify(changes){
  for(const change of changes)broadcast(change.code,ws=>send(ws,ws.boardView?
   {type:'change',code:change.code,seq:change.seq,events:change.events}:{type:'change',...change}))
 }
 let alarm,alarmAt=Infinity,checking=false,draining=false,dirty=false,stopped=false
 function arm(at){
  if(stopped||at>=alarmAt)return
  clearTimeout(alarm);alarmAt=at
  alarm=setTimeout(async()=>{
   alarmAt=Infinity;draining=true
   let failed=false
   try{notify(await rooms.drain())}
   catch{failed=true;console.error('Private deadline transaction failed')}
   finally{draining=false;if(failed)arm(Date.now()+1000);else void schedule()}
  },Math.max(0,at-Date.now()))
 }
 async function schedule(){
  if(formal||stopped)return
  if(checking||draining){dirty=true;return}
  checking=true;dirty=false
  try{
   const next=await rooms.nextDeadline()
   if(next!==null)arm(next)
   else if(!dirty){clearTimeout(alarm);alarmAt=Infinity}
  }catch{
   arm(Date.now()+1000)
  }finally{
   checking=false
   if(dirty&&!draining)void schedule()
  }
 }
 function presence(ws,event){broadcast(ws.room,other=>{if(other.player!==ws.player)send(other,{type:event,side:ws.side,code:ws.room})})}
 function leave(ws){
  const peers=channels.get(ws.room)
  if(!peers)return
  peers.delete(ws)
  if(![...peers].some(peer=>peer.player===ws.player))presence(ws,'player.disconnected')
  if(!peers.size)channels.delete(ws.room)
 }
 async function sync(ws,code,after,attach=false,initialRoom){
  if(!code){send(ws,{type:'snapshot',room:null});return}
  const room=initialRoom??await rooms.snapshot(ws.player,code,ws.boardView)
  if(ws.readyState!==WebSocket.OPEN||(!attach&&ws.room!==code))return room
  if(ws.room!==code){
   clearTimeout(ws.readTimer);ws.readTimer=null;ws.cancelWait?.();ws.cancelWait=null;ws.after=null
   leave(ws);ws.room=code;ws.side=room.side
   if(!channels.has(code))channels.set(code,new Set())
   const group=channels.get(code),first=![...group].some(other=>other.player===ws.player)
   group.add(ws)
   if(first)presence(ws,'player.reconnected')
  }
  if(ws.boardView){
   // Only the authoritative engine needs the position history to adjudicate draws.
   let state=room.state
   if(state && 'lastMove' in state && 'history' in state){
    state={...state}
    delete state.history
   }
   send(ws,{type:'snapshot',room:{...room,state}})
   return room
  }
  const log=await rooms.history(ws.player,code,after)
  if(ws.room===code)send(ws,{type:'snapshot',room,log})
  return room
 }
 // One running read and one trailing cursor per socket. A newer notification may
 // arrive while a snapshot is reading, so never discard that trailing refresh.
 function requestSnapshot(ws,after){
  ws.after=Math.min(ws.after??after,after)
  if(ws.reading||ws.readTimer||ws.cancelWait||ws.readyState!==WebSocket.OPEN)return
  let release
  try{release=traffic.socket(ws.player,'sync')}catch(error){
   if(!(error instanceof TrafficBusy))throw error
   if(error.status===503){
    // One coalesced waiter per live socket. Keep per-player rate limiting on retry.
    ws.cancelWait=traffic.whenSyncAvailable(()=>{
     ws.cancelWait=null
     if(ws.after!==null&&ws.readyState===WebSocket.OPEN)requestSnapshot(ws,ws.after)
    })
    return
   }
   ws.readTimer=setTimeout(()=>{ws.readTimer=null;requestSnapshot(ws,ws.after??0)},error.retryAfter*1000+Math.random()*250)
   return
  }
  const cursor=ws.after
  ws.after=null;ws.reading=true
  void sync(ws,ws.room,cursor).catch(()=>ws.close(1011)).finally(()=>{
   release();ws.reading=false
   if(ws.after!==null&&ws.readyState===WebSocket.OPEN)requestSnapshot(ws,ws.after)
  })
 }
 function upgrade(req,socket,head){
  if(req.url!==(formal?'/peak/socket':'/pvp/socket'))return
  // Upgrade requests bypass Vite's regular HTTP host middleware.
  if(!acceptsOrigin(req.headers,socket)){socket.destroy();return}
  const source=sourceAddress(req)
  const capacity=(pendingBySource.get(source)??0)>=maxPendingPerSource?'429 Too Many Requests':
   pendingCount>=maxPending?'503 Service Unavailable':null
  if(capacity){socket.end('HTTP/1.1 '+capacity+'\r\nConnection: close\r\nRetry-After: 1\r\nContent-Length: 0\r\n\r\n');return}
  wss.handleUpgrade(req,socket,head,ws=>wss.emit('connection',ws,source))
 }
 async function enterLobby(ws,message){
  const code=await rooms.lobby(ws.player,message.type,message.type==='join'?message.code:undefined)
  const room=await sync(ws,code,0,true)
  if(room?.phase!=='playing')return
  broadcast(code,other=>{
   send(other,{type:'change',code,seq:0,events:['match.started','turn.started']})
   if(other!==ws)requestSnapshot(other,0)
  })
  void schedule()
 }
 async function playAction(ws,message,intent){
  const {request,version}=message
  const changes=await rooms.act(ws.player,{code:ws.room,request,version,intent})
  notify(changes)
  if(!changes.length){requestSnapshot(ws,version);return}
  void schedule()
 }
 http.on('upgrade',upgrade)
 const heartbeat=setInterval(()=>{
  for(const ws of wss.clients){if(ws.alive===false){ws.terminate();continue}ws.alive=false;ws.ping()}
 },30_000)
 wss.on('connection',(ws,source)=>{
  pendingCount++
  pendingBySource.set(source,(pendingBySource.get(source)??0)+1)
  let waitingForAuth=true,pending=false,credits=24,last=performance.now()
  let expires=setTimeout(()=>ws.terminate(),authTimeout)
  function releasePending(){
   if(!waitingForAuth)return
   waitingForAuth=false
   pendingCount--
   const remaining=pendingBySource.get(source)-1
   if(remaining)pendingBySource.set(source,remaining)
   else pendingBySource.delete(source)
  }
  function replyError(error){
   const busy=error instanceof TrafficBusy||error instanceof AuthCapacityError
   if(pending||!ws.player){ws.close(busy?1013:1008);return}
   if(busy){send(ws,{type:'busy',message:'目前請求較多，請稍後重試'});return}
   send(ws,{type:'error',message:playerErrorMessage(error)})
  }
  async function establishSession(message){
   if(message?.type!=='auth'||typeof message.token!=='string'){
    ws.close(1008);return
   }
   if(formal&&(typeof message.matchId!=='string'||!peakMatchId.test(message.matchId))){
    ws.close(1008);return
   }
   pending=true
   if(authenticating>=maxAuthenticating){ws.close(1013);return}
   authenticating++
   let releaseRestore
   try{
    const user=await authenticate(message.token,'socket',source)
    if(!user||user.expires<=Date.now()){ws.close(1008);return}
    if(ws.readyState!==WebSocket.OPEN)return
    if(authenticated>=maxClients||(sessions.get(user.id)??0)>=4){ws.close(1013);return}
    releaseRestore=traffic.restore(user.id)
    const resumeCode=typeof message.resumeCode==='string'&&privateRoomCode.test(message.resumeCode)?message.resumeCode:undefined
    const code=formal?message.matchId:await rooms.restore(user.id,resumeCode)
    if(ws.readyState!==WebSocket.OPEN)return
    await rooms.rememberPlayer?.(user.id,user.name)
    if(ws.readyState!==WebSocket.OPEN)return
    const boardView=message.view==='board-v1'
    // Repository membership and an active game are required to use the reserved capacity.
    const room=code?await rooms.snapshot(user.id,code,boardView):null
    if(ws.readyState!==WebSocket.OPEN)return
    if(user.expires<=Date.now()){ws.close(1008);return}
    const count=sessions.get(user.id)??0
    if(count>=4||authenticated>=maxClients||
    (room?.phase!=='playing'&&authenticated>=maxClients-reconnectReserve)){ws.close(1013);return}
    authenticated++
    sessions.set(user.id,count+1)
    ws.player=user.id;ws.validUntil=user.expires;ws.boardView=boardView
    releasePending()
    clearTimeout(expires);expires=setTimeout(()=>ws.close(4001),Math.min(user.expires-Date.now(),2147483647))
    await sync(ws,code,0,true,room)
    pending=false
   }catch(error){replyError(error)}
   finally{releaseRestore?.();authenticating--}
  }
  ws.on('pong',()=>{ws.alive=true})
  ws.on('error',()=>ws.terminate())
  ws.on('close',()=>{clearTimeout(expires);clearTimeout(ws.readTimer);ws.cancelWait?.();releasePending();leave(ws)
   if(ws.player){authenticated--;const count=sessions.get(ws.player)-1;if(count)sessions.set(ws.player,count);else sessions.delete(ws.player)}})
  ws.on('message',async bytes=>{
   let release
   try{
    const now=performance.now()
    credits=Math.min(24,credits+(now-last)*0.006);last=now
    if(credits<1){ws.close(1008);return}
    credits--
    const m=JSON.parse(bytes.toString())
    if(pending){ws.close(1008);return}
    if(!ws.player){await establishSession(m);return}
    if(Date.now()>=ws.validUntil){ws.close(4001);return}
    if(lobbyTypes.has(m.type)){
     if(formal)throw Error('請從山峰報名')
     if(m.type==='join'&&!privateRoomCode.test(m.code))throw Error('無效房號')
     release=traffic.socket(ws.player,'lobby')
     await enterLobby(ws,m)
     return
    }
    if(!ws.room)throw Error('尚未加入房間')
    if(m.type==='sync'){
     const after=m.after??0
     if(!Number.isInteger(after)||after<0||after>2147483647)throw Error('無效請求')
     requestSnapshot(ws,after);return
    }
    if(m.type!=='action'||m.code!==ws.room||!Number.isInteger(m.version)||m.version<0||m.version>2147483647||
     typeof m.request!=='string'||!/^[a-zA-Z0-9-]{1,64}$/.test(m.request))throw Error('無效請求')
    const intent=intentFrom(m.intent)
    release=traffic.socket(ws.player,'action')
    await playAction(ws,m,intent)
   }catch(error){replyError(error)}
   finally{release?.()}
  })
 })
 schedule()
 const stopWorker=formal?startPeakWorker(rooms,notify):null
 return ()=>{stopped=true;stopWorker?.();clearInterval(heartbeat);clearTimeout(alarm);http.off('upgrade',upgrade);for(const ws of wss.clients)ws.terminate();wss.close()}
}
