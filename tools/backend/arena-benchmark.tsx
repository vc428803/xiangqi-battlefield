import {Profiler,useState} from 'react'
import {createRoot} from 'react-dom/client'
import ArenaBoard from '../../src/features/pvp/ArenaBoard'
import {advanceChess,startChess} from '../../src/game/online/turn'
import './arena-benchmark.css'
import '../../src/features/pvp/arena.css'

// Isolated rendering workload. No profiles, sockets or game storage.
let commits=0
const initial=startChess(0)
export function Sample(){
 const [turn,setTurn]=useState(initial)
 function move(){
  const red=turn.side==='red'
  const general=turn.match.pieces.find(p=>p.type==='GENERAL'&&p.faction===turn.side)!
  const row=general.position.row===(red?9:0)?(red?8:1):(red?9:0)
  setTurn(turn.match.result?initial:advanceChess(turn,turn.side,{kind:'MOVE',pieceId:general.id,to:{column:4,row}},turn.turnStartedAt+1))
 }
 return <><button onClick={move}>下一手</button><Profiler id="board" onRender={()=>{document.body.dataset.commits=String(++commits)}}>
 <ArenaBoard match={turn.match} mine side={turn.side} selected="" choose={()=>{}} targets={[]} targetKind="move" coordinates/>
 </Profiler></>
}
createRoot(document.getElementById('root')!).render(<Sample/>)
