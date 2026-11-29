import {lazy,Suspense,useEffect,useMemo,useState} from 'react'
import {useStore} from 'zustand'
import {account} from '../../lib/supabase/account'
import type {Position} from '../../game/board'
import {factionNames} from '../../game/pieces'
import {arenaTargets} from './arenaTargets'
import {skills} from '../../game/commands/skills'
import type {Intent} from '../../game/online/turn'
import {useArena} from './useArena'
import './arena.css'
import {classes} from '../../game/cultivation/classes'
import {controlNames} from '../../game/terrain/objectives'
import {ChessBoardPlay} from './ChessBoardPlay'
import {chessVersion} from '../../game/online/xiangqi'
const ArenaBoard=lazy(()=>import('./ArenaBoard'))

function Clock({deadline,offset}:{deadline:number;offset:number}){
 const [now,setNow]=useState(Date.now)
 useEffect(()=>{const t=setInterval(()=>setNow(Date.now()),200);return ()=>clearInterval(t)},[])
 return <time>{Math.max(0,Math.ceil((deadline-now-offset)/1000))} 秒</time>
}
function Table({id,matchId}:{id:string;matchId?:string}){
 const {room,status,log,message,offset,send,act}=useArena(id,matchId)
 const [code,setCode]=useState(''),[selected,select]=useState(''),[mode,setMode]=useState<Intent['kind']>('MOVE')
 const [coordinates,setCoordinates]=useState(false)
 const [destination,setDestination]=useState<Position|null>(null)
 const chess=room?.state&&'history' in room.state?room.state:null
 const t=room?.state&&'buffs' in room.state?room.state:null,m=t?.match,side=room?.side
 const mine=status==='已連線'&&room?.phase==='playing'&&side===t?.side
 const piece=m?.pieces.find(p=>p.id===selected&&p.alive&&p.faction===side)
 const skill=piece&&skills[piece.type]
 const targets=useMemo(()=>m&&mine?arenaTargets(m,piece,mode,destination):[],[m,mine,piece,mode,destination])
 function choose(pos:Position){
  if(!mine||!m)return
  const target=m.pieces.find(p=>p.alive&&p.position.column===pos.column&&p.position.row===pos.row)
  if(piece&&targets.some(p=>p.column===pos.column&&p.row===pos.row)){
   if(mode==='MOVE'||mode==='FORMATION')act({kind:mode,pieceId:piece.id,to:pos})
   else if(mode==='SKILL'&&skill?.target==='charge'&&!destination){setDestination(pos);return}
   else if(target)act({kind:mode,pieceId:piece.id,targetId:target.id,...(destination?{to:destination}:{})})
   select('');setDestination(null);setMode('MOVE');return
  }
  if(target&&target.faction===side){select(target.id);setDestination(null);setMode('MOVE');return}
 }
 const lobby=!matchId&&(!room||room.phase==='finished')&&<div className="arena-actions"><button onClick={()=>send({type:'create'})}>建立房間</button>
 <label>房號 <input value={code} maxLength={16} onChange={e=>setCode(e.target.value.trim().toLowerCase())}/></label>
 <button onClick={()=>send({type:'join',code})}>加入房間</button><button onClick={()=>send({type:'quick'})}>快速配對</button></div>
 if(chess&&room)return <section className="arena-live" aria-label={matchId?'山峰個人資源戰':'私人真人對戰'}>
 <ChessBoardPlay turn={chess} view={room.side} enabled={status==='已連線'&&room.phase==='playing'&&room.side===chess.side} act={act}
  clock={room.phase==='playing'?<Clock deadline={chess.turnDeadlineAt} offset={offset}/>:null}
  roomInfo={<details className="arena-info"><summary>對局資訊</summary><div>
   <strong>{matchId?'山峰個人資源戰':'私人真人對戰'}</strong><p>房號 <code>{room.code}</code></p><p>{status} · {message}</p>
   {chess.match.ruleset_version===chessVersion&&room.phase==='playing'&&<button disabled={status!=='已連線'} onClick={()=>{if(window.confirm('確定投降並結束本局？'))act({kind:'RESIGN'})}}>投降</button>}
   {lobby}<a href="#world">返回世界地圖</a></div></details>}/>
 {status!=='已連線'||(message&&!message.startsWith('對手已連線'))?<p className="arena-notice" role="status">{status} {message}</p>:null}</section>
 return <><p role="status">{status} · {message}</p>{lobby}
 {room&&<p>房號 <code>{room.code}</code> · 你是{factionNames[room.side]} · {room.phase==='waiting'?'等待另一位修士加入':''}</p>}
 {t&&m&&room&&<><p>第 {m.roundNumber} 回合 · 第 {t.actionSequence} 手已結算 · {room?.phase==='finished'?
 (t.timeoutLoser?factionNames[t.timeoutLoser]+(matchId?'超時，敗北':'連續超時三次，敗北'):m.result?.winner==='DRAW'?'平局':m.result?.winner==='RED'?'紅方勝':'黑方勝'):
 <>{factionNames[t.side]}行動 · <Clock deadline={t.turnDeadlineAt} offset={offset}/></>}</p>
 <button aria-pressed={coordinates} onClick={()=>setCoordinates(v=>!v)}>棋位標籤</button>
 {mine&&!piece&&<p>點選仙域棋盤上的己方修士，再選擇移動、攻擊或功法。</p>}
 <div className="arena-layout"><Suspense fallback={<p>載入仙域棋盤…</p>}><ArenaBoard match={m} selected={selected} choose={choose} side={room.side} mine={mine} targets={targets} targetKind={mode==='MOVE'?'move':mode==='ATTACK'?'attack':'skill'} coordinates={coordinates}/></Suspense><aside><p>戰略積分 · 紅 {m.strategy.score.red} ／ 黑 {m.strategy.score.black}</p>
 {m.strategy.objectives.map(o=><p key={o.id}>{o.name} · {controlNames[o.controlStatus]}</p>)}
 <p>存活 · 紅 {m.statistics.red.survivors} ／ 黑 {m.statistics.black.survivors}</p>
 <p>連續超時 · 紅 {t.timeouts.red} ／ 黑 {t.timeouts.black}</p>
 {piece&&<><p>{classes[piece.type][1]} · HP {piece.hp} · 功法冷卻 {Math.max(0,(m.nextAvailableRound[piece.id]??0)-m.roundNumber)} 回合</p><div className="arena-actions">
 {(['MOVE','ATTACK','SKILL',...piece.type==='ADVISOR'?['FORMATION' as const]:[]] as const).map(k=><button key={k} disabled={!mine} aria-pressed={mode===k} onClick={()=>{setMode(k);setDestination(null)}}>{{MOVE:'移動',ATTACK:'攻擊',SKILL:classes[piece.type][2],FORMATION:'布陣'}[k]}</button>)}</div>
 {mode==='SKILL'&&skill?.target==='none'?<button disabled={!mine} onClick={()=>act({kind:'SKILL',pieceId:piece.id})}>施放{classes[piece.type][2]}</button>:
 <p>{mode==='MOVE'?'點選目的地':mode==='FORMATION'?'點選陣法中心':mode==='SKILL'&&skill?.target==='charge'&&!destination?'先選衝鋒落點，再選敵軍':'點選目標棋子'}</p>}</>}
 {t.buffs.map((b,i)=><p key={i}>{({aura:'號令',guard:'守護',formation:'列陣'})[b.effect]} · {b.recipients.length} 名</p>)}
 <details><summary>戰鬥紀錄（{log.length}）</summary>{log.map(e=><p key={e.seq}>{e.seq} · {factionNames[e.side]} · {e.result?.order.type==='SKILL'?e.result.order.skillId:e.kind} {e.result?.damage!==undefined?'傷害 '+e.result.damage:''}</p>)}</details>
 </aside></div></>}</>
}
export default function Arena({matchId}:{matchId?:string}){
 const {id,phase}=useStore(account.store)
 return <main className="arena"><header><h1>{matchId?'山峰個人資源戰':'真人對戰'}</h1><a href="#world">返回世界地圖</a></header>
 {id&&phase==='ready'?<Table key={id+(matchId??'')} id={id} matchId={matchId}/>:<p>{phase==='loading'?'讀取修士身分中':'請先在世界地圖使用 Google 登入並完成建角。'}</p>}</main>
}
