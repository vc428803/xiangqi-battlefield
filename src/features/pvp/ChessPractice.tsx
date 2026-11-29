import {useState} from 'react'
import {Canvas} from '@react-three/fiber'
import {CultivationGallery} from '../../game/cultivation/Gallery'
import {CultivatorStudio} from '../../game/cultivation/CultivatorStudio'
import {DetailProvider} from '../../game/assets/DetailProvider'
import {classes} from '../../game/cultivation/classes'
import {roles} from '../../game/cultivation/pieceBatch'
import type {Faction,PieceType} from '../../game/pieces'
import {advanceChess,startChess} from '../../game/online/xiangqi'
import {ChessBoardPlay} from './ChessBoardPlay'
import './arena.css'

export default function ChessPractice({locationName}:{locationName?:string}){
 const [turn,setTurn]=useState(()=>startChess(0))
 const [gallery,show]=useState(false),[role,setRole]=useState<PieceType>('GENERAL'),[side,setSide]=useState<Faction>('red')
 return <main className="arena"><header><h1>{locationName} 單機演武</h1><a href="#world">返回世界地圖</a></header>
 <button onClick={()=>{if(!turn.actionSequence||window.confirm('重新開始這場單機演武？'))setTurn(startChess(0))}}>重新開局</button>
 {!gallery&&!turn.match.result&&<button onClick={()=>{if(window.confirm('目前行棋方確定投降？'))setTurn(advanceChess(turn,turn.side,{kind:'RESIGN'},turn.turnStartedAt))}}>投降</button>}
 <button onClick={()=>show(!gallery)}>{gallery?'返回棋盤':'兵種展示'}</button>
 {gallery?<><select aria-label="修仙職業" value={role} onChange={e=>setRole(e.target.value as PieceType)}>{roles.map(r=><option value={r} key={r}>{classes[r][1]}</option>)}</select>
 <button onClick={()=>setSide(side==='red'?'black':'red')}>{side==='red'?'紅方':'黑方'}</button>
 <div className="arena-realm"><Canvas><DetailProvider settings={{quality:'standard',master:true,gate:true}} gallery><CultivatorStudio idle><CultivationGallery type={role} faction={side} painted={false} lineup={false}/></CultivatorStudio></DetailProvider></Canvas></div></>:
 <ChessBoardPlay turn={turn} view="red" enabled={!turn.match.result} act={intent=>setTurn(advanceChess(turn,turn.side,intent,turn.turnStartedAt))}/>}</main>
}
