import {createRoot} from 'react-dom/client'
import {useState} from 'react'
import {ChessBoardPlay} from '../../src/features/pvp/ChessBoardPlay'
import {ArenaClock,ArenaHeading} from '../../src/features/pvp/ArenaHud'
import {PrivateLobby,PrivateRoomActions} from '../../src/features/pvp/PrivateLobby'
import {advanceChess,startChess} from '../../src/game/online/xiangqi'
import '../../src/styles.css'
import '../../src/features/pvp/arena.css'

export function TouchFixture(){
 const start=()=>startChess(Date.now(),30_000)
 const [turn,setTurn]=useState(()=>{
  if(!new URLSearchParams(location.search).has('last-ten'))return start()
  const at=Date.now()-21_000
  const first=advanceChess(startChess(at,30_000),'red',{kind:'MOVE',pieceId:'red-CANNON-1',to:{column:1,row:0}},at+1,3,30_000)
  return advanceChess(first,'black',{kind:'MOVE',pieceId:'black-ADVISOR-3',to:{column:4,row:1}},at+2,3,30_000)
 })
 function capturePosition(){
  const next=start()
  next.match.pieces=next.match.pieces.map(p=>p.id==='black-SOLDIER-0'?{...p,position:{column:4,row:7}}:p)
  setTurn(next)
 }
 return <main className="arena"><section className="arena-live"><ChessBoardPlay turn={turn} view="red" enabled={turn.side==='red'}
 online={{peak:true,mountain:'南湖大山',connection:'已連線',clock:<ArenaClock start={turn.turnStartedAt} deadline={turn.turnDeadlineAt} offset={0}/>,
 info:<details className="arena-info"><summary className="hud-button" aria-label="對局資訊"><i className="hud-more-icon" aria-hidden="true"/><span>對局資訊</span></summary><div>
 <button onClick={()=>setTurn(start())}>重設測試局</button><button onClick={capturePosition}>體修吃子測試</button></div></details>}}
 act={intent=>setTurn(advanceChess(turn,turn.side,intent,Date.now(),3,30_000))}/></section></main>
}
function LobbyFixture(){
 const [action,setAction]=useState('')
 return <main className="arena arena-online"><ArenaHeading/><PrivateLobby status={action||'已連線'}>
  <PrivateRoomActions connected send={request=>setAction(JSON.stringify(request))}/>
 </PrivateLobby></main>
}
createRoot(document.querySelector('#root')!).render(location.hash==='#lobby'?<LobbyFixture/>:<TouchFixture/>)
