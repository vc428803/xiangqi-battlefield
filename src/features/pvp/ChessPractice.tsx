import {useCallback,useLayoutEffect,useState,type ReactNode,type SetStateAction} from 'react'
import type {ComputerMove} from '../../game/online/chessAi'
import {Canvas} from '@react-three/fiber'
import {CultivationGallery} from '../../game/cultivation/Gallery'
import {characterArt} from './characterArt'
import {classes} from '../../game/cultivation/classes'
import {roles} from '../../game/cultivation/pieceBatch'
import type {Faction,PieceType} from '../../game/pieces'
import {advanceChess,startChess,type ChessTurn} from '../../game/online/xiangqi'
import {ChessBoardPlay} from './ChessBoardPlay'
import {ComputerReward,PendingComputerRewards} from './ComputerReward'
import {rememberComputerReward,type ComputerRewardReceipt} from './computerRewardReceipts'
import {useComputerReply} from './useComputerReply'
import './arena.css'
import './chess-practice.css'

interface PracticeGame{
 turn:ChessTurn
 claim:(ComputerRewardReceipt&{playerId:string})|null
}

function newPractice(playerId?:string):PracticeGame{
 const matchId=playerId?globalThis.crypto?.randomUUID?.():undefined
 return {turn:startChess(0),claim:matchId&&playerId?{playerId,matchId,moves:[]}:null}
}

export default function ChessPractice({locationName,computer=false,returnHref='#world',queueNotice,rewardPlayerId}:{
 locationName?:string
 computer?:boolean
 returnHref?:string
 queueNotice?:ReactNode
 rewardPlayerId?:string
}){
 const rewards=computer?rewardPlayerId:undefined
 const [game,setGame]=useState(()=>newPractice(rewards))
 const {turn,claim}=game
 const setTurn=useCallback((update:SetStateAction<ChessTurn>)=>setGame(current=>{
  const next=typeof update==='function'?update(current.turn):update
  return next===current.turn?current:{...current,turn:next}
 }),[])
 const {failed,retry}=useComputerReply(computer?turn:null,setTurn)
 const [gallery,show]=useState(false),[role,setRole]=useState<PieceType>('GENERAL'),[side,setSide]=useState<Faction>('red')
 const redCapture=turn.match.result?.winner==='RED'&&turn.match.result.criterion==='general-captured'
 const winningClaim=redCapture&&claim?.playerId===rewards?claim:null
 useLayoutEffect(()=>{
  // Save the completed proof before sending it or letting the next user action leave the result.
  if(winningClaim)rememberComputerReward(winningClaim.playerId,winningClaim)
 },[winningClaim])

 function play(intent:ComputerMove){
  setGame(current=>{
   if(current.turn!==turn||(computer&&turn.side!=='red'))return current
   return {turn:advanceChess(turn,turn.side,intent,turn.turnStartedAt),
    claim:claim&&{...claim,moves:[...claim.moves,intent]}}
  })
 }

 return <main className={computer?'arena solo-practice':'arena'}><header>
  <h1>{locationName} {computer?'電腦對局':'單機演武'}</h1><a href={returnHref}>返回世界地圖</a>
 </header>
 <div className="solo-practice-actions" role="group" aria-label="單機演武操作">
  <button onClick={()=>{if(!turn.actionSequence||window.confirm('重新開始這場單機演武？'))setGame(newPractice(rewards))}}>重新開局</button>
  {!gallery&&!turn.match.result&&<button onClick={()=>{if(window.confirm('確定投降？'))setTurn(advanceChess(turn,computer?'red':turn.side,{kind:'RESIGN'},turn.turnStartedAt))}}>投降</button>}
  {computer?<span className="solo-practice-mode">你是紅方 · 守山修士（電腦）是黑方{claim?' · 首勝獎勵由伺服器確認':''}</span>:
   <button onClick={()=>show(!gallery)}>{gallery?'返回棋盤':'兵種展示'}</button>}
  {queueNotice}
  {winningClaim?<ComputerReward key={winningClaim.matchId} {...winningClaim}/>:
   rewards&&<PendingComputerRewards key={'computer-rewards:'+rewards} playerId={rewards} visible/>}
  {failed&&<p className="solo-practice-queue" role="alert">電腦暫時未能落子。 <button type="button" onClick={retry}>重試電腦行棋</button></p>}
 </div>
 {gallery?<><select aria-label="修仙職業" value={role} onChange={e=>setRole(e.target.value as PieceType)}>{roles.map(r=><option value={r} key={r}>{classes[r][1]}</option>)}</select>
 <button onClick={()=>setSide(side==='red'?'black':'red')}>{side==='red'?'紅方':'黑方'}</button>
 <div className="arena-realm"><Canvas><CultivationGallery type={role} faction={side} painted={characterArt.paintedGallery} lineup={false}/></Canvas></div></>:
  <ChessBoardPlay turn={turn} view="red" enabled={!turn.match.result&&(!computer||turn.side==='red')} act={play}/>}</main>
}
