import {createRoot} from 'react-dom/client'
import {useState} from 'react'
import {ChessBoardPlay} from '../../src/features/pvp/ChessBoardPlay'
import {ArenaClock,ArenaHeading} from '../../src/features/pvp/ArenaHud'
import {MatchConclusion} from '../../src/features/pvp/MatchConclusion'
import {PrivateLobby,PrivateRoomActions} from '../../src/features/pvp/PrivateLobby'
import ChessPractice from '../../src/features/pvp/ChessPractice'
import {advanceChess,startChess} from '../../src/game/online/xiangqi'
import '../../src/styles.css'
import '../../src/features/pvp/arena.css'

const midgameMoves=[
 ['red-SOLDIER-2',2,5],['black-SOLDIER-6',6,4],
 ['red-SOLDIER-2',2,4],['black-SOLDIER-6',6,5],
 ['red-CANNON-7',7,4],['black-CANNON-1',1,4],
 ['red-CANNON-1',4,7],['black-CANNON-7',4,2],
 ['red-HORSE-1',2,7],['black-HORSE-7',6,2],
 ['red-SOLDIER-4',4,5],['black-SOLDIER-4',4,4],
] as const

export function TouchFixture(){
 const start=()=>startChess(Date.now(),30_000)
 const scenario=new URLSearchParams(location.search)
 const full=scenario.has('full')
 const [turn,setTurn]=useState(()=>{
  if(scenario.has('midgame')){
   const at=Date.now()-midgameMoves.length
   return midgameMoves.reduce((state,[pieceId,column,row],index)=>
    advanceChess(state,state.side,{kind:'MOVE',pieceId,to:{column,row}},at+index+1,3,30_000),startChess(at,30_000))
  }
  if(!scenario.has('last-ten'))return start()
  const at=Date.now()-21_000
  const first=advanceChess(startChess(at,30_000),'red',{kind:'MOVE',pieceId:'red-CANNON-1',to:{column:1,row:0}},at+1,3,30_000)
  return advanceChess(first,'black',{kind:'MOVE',pieceId:'black-ADVISOR-3',to:{column:4,row:1}},at+2,3,30_000)
 })
 function capturePosition(){
  const next=start()
  next.match.pieces=next.match.pieces.map(p=>p.id==='black-SOLDIER-0'?{...p,position:{column:4,row:7}}:p)
  setTurn(next)
 }
 return <main className="arena"><section className="arena-live"><ChessBoardPlay turn={turn} view={full&&!turn.match.result?turn.side:'red'} enabled={!turn.match.result&&(full||turn.side==='red')}
 online={{peak:!full,mountain:'南湖大山',connection:'已連線',clock:turn.match.result?null:<ArenaClock start={turn.turnStartedAt} deadline={turn.turnDeadlineAt} offset={0}/>,
 conclusion:full&&turn.match.result&&<MatchConclusion turn={turn} side="red" playerId="fixture"/>,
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
createRoot(document.querySelector('#root')!).render(location.hash==='#lobby'?<LobbyFixture/>:
 location.hash==='#practice'?<ChessPractice/>:<TouchFixture/>)
