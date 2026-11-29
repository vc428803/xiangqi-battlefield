import {createRoot} from 'react-dom/client'
import {useState} from 'react'
import {ChessBoardPlay} from '../../src/features/pvp/ChessBoardPlay'
import {advanceChess,startChess} from '../../src/game/online/xiangqi'
import '../../src/styles.css'
import '../../src/features/pvp/arena.css'

export function TouchFixture(){
 const [turn,setTurn]=useState(()=>startChess(0))
 function capturePosition(){
  const next=startChess(0)
  next.match.pieces=next.match.pieces.map(p=>p.id==='black-SOLDIER-0'?{...p,position:{column:4,row:7}}:p)
  setTurn(next)
 }
 return <main className="arena"><section className="arena-live"><ChessBoardPlay turn={turn} view="red" enabled={turn.side==='red'}
 clock={<time>180 秒</time>} roomInfo={<><button onClick={()=>setTurn(startChess(0))}>重設測試局</button><button onClick={capturePosition}>體修吃子測試</button></>}
 act={intent=>setTurn(advanceChess(turn,turn.side,intent,1))}/></section></main>
}
createRoot(document.querySelector('#root')!).render(<TouchFixture/>)
