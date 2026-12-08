import {lazy,Suspense,useState} from 'react'
import type {Faction,PieceType} from '../../game/pieces'
import {advanceChess,startChess} from '../../game/online/xiangqi'
import {ChessBoardPlay} from './ChessBoardPlay'
import './arena.css'
import './chess-practice.css'

const PracticeHall=lazy(()=>import('./PracticeHall'))

export default function ChessPractice({locationName}:{locationName?:string}){
 const [turn,setTurn]=useState(()=>startChess(0))
 const [gallery,show]=useState(false),[role,setRole]=useState<PieceType>('CANNON'),[side,setSide]=useState<Faction>('red')
 if(gallery)return <Suspense fallback={<main className="arena"><p role="status">載入演武殿…</p></main>}>
  <PracticeHall type={role} faction={side} onRole={setRole} onFaction={setSide} close={()=>show(false)}/>
 </Suspense>
 return <main className="arena solo-practice"><header><h1>{locationName} 單機演武</h1><a href="#world">返回世界地圖</a></header>
 <div className="solo-practice-actions" role="group" aria-label="單機演武操作">
  <button onClick={()=>{if(!turn.actionSequence||window.confirm('重新開始這場單機演武？'))setTurn(startChess(0))}}>重新開局</button>
  {!turn.match.result&&<button onClick={()=>{if(window.confirm('目前行棋方確定投降？'))setTurn(advanceChess(turn,turn.side,{kind:'RESIGN'},turn.turnStartedAt))}}>投降</button>}
  <button onClick={()=>show(true)}>兵種展示</button>
 </div>
 <ChessBoardPlay turn={turn} view="red" enabled={!turn.match.result} paintedBackdrop
  act={intent=>setTurn(advanceChess(turn,turn.side,intent,turn.turnStartedAt))}/></main>
}
