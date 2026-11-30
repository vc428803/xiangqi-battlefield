import {useCallback,useEffect,useRef,useState} from 'react'
import {arenaAccessToken} from '../../lib/supabase/account'
import type {Faction} from '../../game/pieces'
import type {ArchivedTurn,Intent} from '../../game/online/turn'

import type {ChessTurn} from '../../game/online/xiangqi'
export type BoardTurn=Omit<ChessTurn,'history'>
interface Room {code:string;side:Faction;phase:'waiting'|'playing'|'finished';state:ArchivedTurn|BoardTurn|null;serverTime:number;mountainId?:string}
type Presence={type:'player.disconnected'|'player.reconnected'}
type Packet={type:'snapshot';room:Room|null}|{type:'change';seq:number;code:string}|
 {type:'error'|'busy';message:string}|Presence
export function useArena(id:string|null,matchId?:string){
 const wire=useRef<WebSocket|null>(null)
 const last=useRef({code:'',seq:0})
 const [room,setRoom]=useState<Room|null>(null)
 const [status,setStatus]=useState('連線中'),[notice,setMessage]=useState<string|Presence>('')
 const message=typeof notice==='string'?notice:notice.type==='player.reconnected'?'對手已連線':
  room?.phase==='playing'?'對手已離線，倒數持續中':'對手已離線'
 const [offset,setOffset]=useState(0)
 useEffect(()=>{
  let active=true,timer:ReturnType<typeof setTimeout>|undefined,attempt=0,waitingForNetwork=false
  function retry(){
   if(!active||timer!==undefined)return
   waitingForNetwork=!navigator.onLine
   setStatus(waitingForNetwork?'網路已離線':'重新連線中')
   if(waitingForNetwork)return
   const delay=Math.min(30000,1000*2**Math.min(5,attempt++))*(0.75+Math.random()*0.5)
   timer=setTimeout(()=>{timer=undefined;void connect()},delay)
  }
  function online(){
   if(waitingForNetwork){waitingForNetwork=false;retry()}
  }
  async function connect(){
   if(!navigator.onLine){retry();return}
   try{
    if(!window.isSecureContext){if(active)setStatus('跨裝置對戰需要受信任的 HTTPS 連線');return}
    const token=await arenaAccessToken(id??undefined)
    if(!active)return
    if(!token){setStatus('請先登入');return}
    const url=new URL(matchId?'/peak/socket':'/pvp/socket',location.href)
    url.protocol=location.protocol==='https:'?'wss:':'ws:'
    const ws=new WebSocket(url);wire.current=ws
    let announced:{code:string;seq:number}|null=null
    let requestedThrough:number|null=null
    function syncIfBehind(){
     if(!announced||announced.code!==last.current.code||requestedThrough!==null)return
     if(announced.seq<=last.current.seq){announced=null;return}
     requestedThrough=announced.seq
     ws.send(JSON.stringify({type:'sync',after:last.current.seq}))
    }
    ws.onopen=()=>ws.send(JSON.stringify({type:'auth',token,matchId,view:'board-v1'}))
    ws.onmessage=e=>{
     if(!active)return
     const p=JSON.parse(String(e.data)) as Packet
     if(p.type==='busy'){setMessage(p.message);return}
     if(p.type==='error'){
      setMessage(p.message)
      // The protocol has no request IDs. Recover a failed outstanding read via the auth snapshot.
      if(requestedThrough!==null)ws.close(4000)
      return
     }
     if(p.type==='change'){
      // Sequence zero starts a match; the server pushes its initial snapshot.
      if(p.seq===0||(p.code===last.current.code&&p.seq<=last.current.seq))return
      if(announced?.code!==p.code||p.seq>announced.seq)announced={code:p.code,seq:p.seq}
      syncIfBehind();return
     }
     if(p.type==='player.disconnected'||p.type==='player.reconnected'){setMessage(p);return}
     if(p.type!=='snapshot')return
     const code=p.room?.code??'', reset=last.current.code!==code
     const seq=p.room?.state?.actionSequence??0
     if(!reset&&seq<last.current.seq)return
     attempt=0;setStatus('已連線');setRoom(p.room)
     if(reset)setMessage(current=>typeof current==='string'?current:'')
     if(p.room)setOffset(p.room.serverTime-Date.now())
     last.current={code,seq}
     if(reset||(requestedThrough!==null&&seq>=requestedThrough))requestedThrough=null
     syncIfBehind()
    }
    ws.onclose=e=>{
     if(!active)return
     wire.current=null
     if(e.code===1008)setStatus('身分驗證失敗')
     else retry()
    }
   }catch{retry()}
  }
  if(id)void connect()
  window.addEventListener('online',online)
  return ()=>{active=false;clearTimeout(timer);window.removeEventListener('online',online);wire.current?.close();wire.current=null}
 },[id,matchId])
 const send=useCallback((data:object)=>{
  if(wire.current?.readyState!==WebSocket.OPEN){setMessage('連線尚未就緒');return}
  setMessage('');wire.current.send(JSON.stringify(data))
 },[])
 function act(intent:Intent|{kind:'RESIGN'}){send({type:'action',code:room?.code,version:room?.state?.actionSequence,request:crypto.randomUUID(),intent})}
 return {room,status,message,offset,send,act}
}
