import type {BoardTurn} from './useArena'
import {useMemo,useState} from 'react'
import {factionNames,labels as chessNames,type Faction,type PieceType} from '../../game/pieces'
import {classes} from '../../game/cultivation/classes'
import {chessTargets,inCheck,legacyChessVersion} from '../../game/online/xiangqi'
import type {Position} from '../../game/board'
import {squareName} from './arenaTargets'
import ArenaBoard from './ArenaBoard'
import {ArenaFoot,ArenaToolbar,type OnlineHud} from './ArenaHud'

const movementHint:Record<PieceType,string>={
 GENERAL:'九宮內直走一格', ADVISOR:'九宮內斜走一格',
 ELEPHANT:'斜走兩格，象眼須空，不可過河', HORSE:'走日字，馬腿須空',
 CHARIOT:'沿直線走，途中須空', CANNON:'沿直線走，吃子須恰隔一子',
 SOLDIER:'向前一格，過河後亦可橫走一格',
}

export function ChessBoardPlay({turn,view,enabled,act,online}:{turn:BoardTurn;view:Faction;enabled:boolean;online?:OnlineHud;
 act:(i:{kind:'MOVE';pieceId:string;to:Position})=>void}){
 const [joinedAt]=useState(turn.actionSequence)
 const [selection,select]=useState<{id:string;seq:number}|null>(null)
 const [coordinates,labels]=useState(false)
 const [invalid,setInvalid]=useState(false)
 const {match,side,lastMove}=turn
 const piece=enabled&&selection?.seq===turn.actionSequence?match.pieces.find(p=>p.id===selection.id):undefined
 const targets=useMemo(()=>piece?chessTargets(match.pieces,piece,match.ruleset_version):[],[piece,match.pieces,match.ruleset_version])
 const choose=(to:Position)=>{
  if(!enabled)return
  if(piece&&targets.some(p=>p.column===to.column&&p.row===to.row)){
   setInvalid(false);select(null);act({kind:'MOVE',pieceId:piece.id,to});return
  }
  const ally=match.pieces.find(p=>p.faction===side&&p.position.column===to.column&&p.position.row===to.row)
  setInvalid(!ally&&!!piece)
  if(ally)select({id:ally.id,seq:turn.actionSequence})
 }
 const reason=match.result&&({'general-captured':'吃掉掌門',resignation:'投降',checkmate:'將死',stalemate:'困斃',repetition:'重複局面', 'perpetual-check':'長將', 'no-progress':'無進展'}[match.result.criterion])
 const outcome=turn.timeoutLoser?factionNames[turn.timeoutLoser]+'超時敗北':match.result?
  (match.result.winner==='DRAW'?'和棋':match.result.winner==='RED'?'紅勝':'黑勝')+' · '+reason:null
 const toggle=()=>labels(value=>!value)
 return <>{online?<ArenaToolbar hud={online} view={view} coordinates={coordinates} toggle={toggle} isMyTurn={enabled}
  status={outcome??(online.connection!=='已連線'?online.connection:side===view?'輪到你':'對手行棋')}/>:
  <div className="chess-toolbar"><strong role="status">{outcome??(factionNames[side]+(match.ruleset_version===legacyChessVersion&&inCheck(match.pieces,side)?'被將，必須應將':'行棋'))}</strong>
   <button aria-pressed={coordinates} onClick={toggle}>棋位標籤</button></div>}
 <div className="arena-layout"><ArenaBoard match={match} move={turn.actionSequence>joinedAt?lastMove:null} side={view} mine={enabled} actingSide={side}
 selected={piece?.id??''} choose={choose} targets={targets} targetKind="move" coordinates={coordinates}/>
 {online?<ArenaFoot turn={turn} piece={piece} count={targets.length} hint={piece&&movementHint[piece.type]} invalid={invalid} enabled={enabled} connection={online.connection} peak={online.peak}/>:
 <aside><p aria-live="polite">{piece?<>{classes[piece.type][1]}（{chessNames[piece.type][piece.faction]}）· {squareName(piece.position)} · {movementHint[piece.type]} · {targets.length===0?'目前無合法落點':invalid?'此處不能落子，請點選標示的位置':`可走 ${targets.length} 處`}</>:enabled?'點選己方修士':!match.result&&!turn.timeoutLoser&&'等待對手行棋'}</p>
 {lastMove&&<p>上一手 {squareName(lastMove.from)} → {squareName(lastMove.to)}{lastMove.capture?'（吃子）':''}</p>}</aside>}</div></>
}
