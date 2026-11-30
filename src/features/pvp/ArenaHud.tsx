import type {BoardTurn} from './useArena'
import type {ReactNode} from 'react'
import './arena-hud.css'
import {initialPieces, factionNames, labels, type Faction, type Piece} from '../../game/pieces'
import {classes} from '../../game/cultivation/classes'
import {useCountdown} from '../../lib/useCountdown'
import {squareName} from './arenaTargets'

export interface OnlineHud {
  peak?:boolean
  mountain?:string
  connection:string
  clock?:ReactNode
  info:ReactNode
}

export function ArenaHeading({peak=false}:{peak?:boolean}){
  return <header className="arena-heading"><div className="arena-venue"><img src={import.meta.env.BASE_URL+'avatars/peak.svg'} alt=""/>
    <div><small>真人對戰</small><h1>{peak?'山峰對決':'好友切磋'}</h1></div></div><a href="#world">← 返回世界地圖</a></header>
}

export function ArenaClock({start,deadline,offset}:{start:number;deadline:number;offset:number}){
  const seconds=useCountdown(deadline-offset,start-offset)
  const duration=Math.max(1,(deadline-start)/1000)
  const display=[Math.floor(seconds/60),seconds%60].map(n=>String(n).padStart(2,'0')).join(':')
  return <div className="hud-clock" data-urgent={seconds<=10}>
    <time role="timer" aria-label={`本手剩餘 ${seconds} 秒`}>{display}</time>
    <span aria-hidden="true"><i style={{width:Math.min(100,100*seconds/duration)+'%'}}/></span>
  </div>
}

export function ArenaToolbar({hud,view,status,coordinates,toggle,isMyTurn}:{hud:OnlineHud;view:Faction;status:string;coordinates:boolean;toggle:()=>void;isMyTurn:boolean}){
  return <div className="arena-toolbar">
    <div className="arena-venue"><img src={import.meta.env.BASE_URL+'avatars/peak.svg'} alt=""/>
      <div><small>{hud.peak?'山峰對決':'真人對戰'}</small><strong>{hud.peak?(hud.mountain??'山峰戰場'):'好友切磋'}</strong></div>
    </div>
    <div className={hud.peak?'hud-turn peak-turn-plaque':'hud-turn'} data-own-turn={isMyTurn}>
      <div><small className={'hud-side '+view}>你是{factionNames[view]}</small><strong role="status">{status}</strong></div>{hud.clock}
    </div>
    <div className="hud-controls"><button className="hud-button" type="button" aria-label="棋位標籤" title="棋位標籤" aria-pressed={coordinates} onClick={toggle}>
      <i aria-hidden="true" className="hud-grid-icon"/><span>棋位標籤</span></button>{hud.info}</div>
  </div>
}

export function ArenaFoot({turn,piece,count,hint,invalid,enabled,connection,peak=false}:{turn:BoardTurn;piece?:Piece;count:number;hint?:string;invalid:boolean;enabled:boolean;connection:string;peak?:boolean}){
  const {lastMove,match,actionSequence}=turn
  const actor=lastMove&&match.pieces.find(p=>p.id===lastMove.id)
  const victim=lastMove?.capture&&initialPieces.find(p=>p.id===lastMove.capture)
  const moveTitle=actor&&classes[actor.type][1]+(victim?'吃'+classes[victim.type][1]:'移動')
  const moveSquares=lastMove&&squareName(lastMove.from)+' → '+squareName(lastMove.to)
  const stateTitle=match.result||turn.timeoutLoser?'對局已結束':connection!=='已連線'?'等待連線恢復':enabled?'點選己方修士':'等待對手行棋'
  const unit=piece??(peak?null:actor)
  const moveLabel=actor?'上一手 · '+factionNames[actor.faction]:'上一手'
  const countLabel=invalid?'此處不能落子':count?count+' 處可走':'目前無合法落點'
  const square=piece?squareName(piece.position):peak?null:moveSquares
  return <aside className={'arena-foot'+(peak?' peak-move-strip':'')} aria-label="棋局動態">
    {peak&&<div className="hud-previous" role="group" aria-label="上一手" aria-live="polite">
      {actor&&<span aria-hidden="true" className={'hud-seal '+actor.faction}>{labels[actor.type][actor.faction]}</span>}
      <div><small>{moveLabel}</small>
        <strong>{moveTitle??'尚未行棋'}</strong>{moveSquares&&<span className="hud-square">{moveSquares}</span>}
      </div>
    </div>}
    <div className="hud-context" aria-live="polite" title={piece&&peak?hint:undefined}>
      {unit&&<span aria-hidden="true" className={'hud-seal '+(piece?unit.faction:'history')}>{labels[unit.type][unit.faction]}</span>}
      <div><small>{piece?'已選修士':!peak&&actor?moveLabel:'棋局'}</small>
        <strong>{piece?classes[piece.type][1]:peak?stateTitle:moveTitle??stateTitle}</strong>
        {square&&<span className="hud-square">{square}</span>}
      </div>
      {piece&&(peak
        ?<span className="hud-count" data-invalid={invalid} role="status">{countLabel}</span>
        :<span className="hud-note">{hint}</span>)}
    </div>
    <div className="hud-tail">
      {!peak&&piece&&<span className="hud-count" role="status">{countLabel}</span>}
      <span>{piece||!actionSequence?'第 '+(actionSequence+1)+' 手':'已走 '+actionSequence+' 手'}</span>
    </div>
  </aside>
}
