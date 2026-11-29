import {useEffect,useRef,useState} from 'react'
import {useStore} from 'zustand'
import {account} from '../../lib/supabase/account'
import {factionNames} from '../../game/pieces'
import {useArena} from './useArena'
import './arena.css'
import {ChessBoardPlay} from './ChessBoardPlay'
import {chessVersion} from '../../game/online/xiangqi'
import {remainingTurnSeconds} from './turnClock'
import {VictorySummary} from '../profile/SpiritStones'

function Clock({start,deadline,offset}:{start:number;deadline:number;offset:number}){
 const [now,setNow]=useState(Date.now)
 useEffect(()=>{const t=setInterval(()=>setNow(Date.now()),200);return ()=>clearInterval(t)},[])
 return <time>{remainingTurnSeconds(start,deadline,now+offset)} 秒</time>
}

function PrivateRoomInvite({code}:{code:string}){
 const field=useRef<HTMLInputElement>(null)
 const [feedback,setFeedback]=useState('')

 async function copyCode(){
  try{
   await navigator.clipboard.writeText(code)
   setFeedback('已複製房號')
  }catch{
   if(!field.current)return
   field.current.focus()
   field.current.select()
   setFeedback('請手動複製已選取的房號')
  }
 }

 return <div className="room-invite">
  <label>房號 <input ref={field} value={code} size={16} readOnly spellCheck={false} onClick={event=>event.currentTarget.select()}/></label>
  <button type="button" onClick={()=>void copyCode()}>複製房號</button>
  <span role="status">{feedback}</span>
 </div>
}

function Table({id,matchId}:{id:string;matchId?:string}){
 const {room,status,message,offset,send,act}=useArena(id,matchId)
 const [code,setCode]=useState('')
 const chess=room?.state&&'history' in room.state&&room.state.match.ruleset_version===chessVersion?room.state:null
 const lobby=!matchId&&(!room||room.phase==='finished')&&<div className="arena-actions"><span>私人好友對決僅計入戰績與勝率</span><button onClick={()=>send({type:'create'})}>建立房間</button>
 <label>房號 <input value={code} autoCapitalize="none" autoComplete="off" spellCheck={false} onChange={e=>setCode(e.target.value.trim().toLowerCase())}/></label>
 <button disabled={!/^[0-9a-f]{16}$/.test(code)} onClick={()=>send({type:'join',code})}>加入房間</button><button onClick={()=>send({type:'quick'})}>快速配對</button></div>
 if(chess&&room)return <section className="arena-live" aria-label={matchId?'山峰個人資源戰':'私人真人對戰'}>
 <ChessBoardPlay turn={chess} view={room.side} enabled={status==='已連線'&&room.phase==='playing'&&room.side===chess.side} act={act}
  clock={room.phase==='playing'?<Clock start={chess.turnStartedAt} deadline={chess.turnDeadlineAt} offset={offset}/>:null}
  roomInfo={<details className="arena-info"><summary>對局資訊</summary><div>
   <strong>{matchId?'山峰個人資源戰':'私人真人對戰'}</strong><p>房號 <code>{room.code}</code></p><p>{status} · {message}</p>
   {chess.match.ruleset_version===chessVersion&&room.phase==='playing'&&<button disabled={status!=='已連線'} onClick={()=>{if(window.confirm('確定投降並結束本局？'))act({kind:'RESIGN'})}}>投降</button>}
   {lobby}<a href="#world">返回世界地圖</a></div></details>}/>
 {room.phase==='finished'&&(chess.timeoutLoser?chess.timeoutLoser!==room.side:chess.match.result?.winner.toLowerCase()===room.side)&&
  <VictorySummary key={room.code} peakMatch={matchId}/>}
 {status!=='已連線'||(message&&!message.startsWith('對手已連線'))?<p className="arena-notice" role="status">{status} {message}</p>:null}</section>
 return <><p role="status">{status} · {message}</p>{lobby}
 {room&&(!matchId&&room.phase==='waiting'?<>
  <PrivateRoomInvite key={room.code} code={room.code}/>
  <p>你是{factionNames[room.side]} · 等待另一位修士加入</p>
 </>:<p>房號 <code>{room.code}</code> · 你是{factionNames[room.side]}</p>)}
 {room?.state&&<p>歷史對局 · {room.state.match.ruleset_version} · {room.state.actionSequence} 手 · {room.state.timeoutLoser?factionNames[room.state.timeoutLoser]+'超時敗北':room.state.match.result?.winner==='RED'?'紅勝':room.state.match.result?.winner==='BLACK'?'黑勝':room.state.match.result?.winner==='DRAW'?'和棋':'尚無終局紀錄'}</p>}</>
}
export default function Arena({matchId}:{matchId?:string}){
 const {id,phase}=useStore(account.store)
 return <main className="arena"><header><h1>{matchId?'山峰個人資源戰':'真人對戰'}</h1><a href="#world">返回世界地圖</a></header>
 {id&&phase==='ready'?<Table key={id+(matchId??'')} id={id} matchId={matchId}/>:<p>{phase==='loading'?'讀取修士身分中':'請先在世界地圖使用 Google 登入並完成建角。'}</p>}</main>
}
