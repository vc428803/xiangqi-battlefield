import {useCallback,useEffect,useRef,useState} from 'react'
import {arenaAccessToken} from '../../lib/supabase/account'
import type {Faction} from '../../game/pieces'
import type {ArchivedTurn,Intent} from '../../game/online/turn'
import type {Result} from '../../game/commands/round'

import type {ChessTurn} from '../../game/online/xiangqi'
interface Room {code:string;side:Faction;phase:'waiting'|'playing'|'finished';state:ArchivedTurn|ChessTurn|null;serverTime:number}
interface Entry {seq:number;kind:string;side:Faction;result:Result|null}
type Packet={type:'snapshot';room:Room|null;log?:Entry[]}|{type:'change';seq:number;code:string}|
 {type:'error';message:string}|{type:'player.disconnected'|'player.reconnected'}
export function useArena(id:string|null,matchId?:string){
 const wire=useRef<WebSocket|null>(null)
 const last=useRef({code:'',seq:0})
 const [room,setRoom]=useState<Room|null>(null),[log,setLog]=useState<Entry[]>([])
 const [status,setStatus]=useState('連線中'),[message,setMessage]=useState('')
 const [offset,setOffset]=useState(0)
 useEffect(()=>{
  let active=true,timer:ReturnType<typeof setTimeout>,attempt=0
  async function connect(){
   try{
    if(!window.isSecureContext){if(active)setStatus('跨裝置對戰需要受信任的 HTTPS 連線');return}
    const token=await arenaAccessToken()
    if(!active)return
    if(!token){setStatus('請先登入');return}
    const url=new URL(matchId?'/peak/socket':'/pvp/socket',location.href)
    url.protocol=location.protocol==='https:'?'wss:':'ws:'
    const ws=new WebSocket(url);wire.current=ws
    ws.onopen=()=>ws.send(JSON.stringify({type:'auth',token,matchId}))
    ws.onmessage=e=>{
     if(!active)return
     const p=JSON.parse(String(e.data)) as Packet
     if(p.type==='error'){setMessage(p.message);return}
     if(p.type==='change'){ws.send(JSON.stringify({type:'sync',after:last.current.seq}));return}
     if(p.type!=='snapshot'){setMessage(p.type==='player.disconnected'?'對手已離線，倒數持續中':'對手已連線');return}
     attempt=0;setStatus('已連線');setRoom(p.room)
     if(p.room)setOffset(p.room.serverTime-Date.now())
     const code=p.room?.code??'', reset=last.current.code!==code
     last.current={code,seq:p.room?.state?.actionSequence??0}
     setLog(old=>Array.from(new Map([...(reset?[]:old),...p.log??[]].map(entry=>[entry.seq,entry])).values()))
    }
    ws.onclose=e=>{
     if(!active)return
     setStatus(e.code===1008?'身分驗證失敗':'重新連線中')
     if(e.code!==1008)timer=setTimeout(()=>void connect(),Math.min(30000,1000*2**Math.min(5,attempt++))*(0.75+Math.random()*0.5))
    }
   }catch{if(active){setStatus('重新連線中');timer=setTimeout(()=>void connect(),3000)}}
  }
  if(id)void connect()
  return ()=>{active=false;clearTimeout(timer);wire.current?.close();wire.current=null}
 },[id,matchId])
 const send=useCallback((data:object)=>{
  if(wire.current?.readyState!==WebSocket.OPEN){setMessage('連線尚未就緒');return}
  setMessage('');wire.current.send(JSON.stringify(data))
 },[])
 function act(intent:Intent|{kind:'RESIGN'}){send({type:'action',code:room?.code,version:room?.state?.actionSequence,request:crypto.randomUUID(),intent})}
 return {room,log,status,message,offset,send,act}
}
