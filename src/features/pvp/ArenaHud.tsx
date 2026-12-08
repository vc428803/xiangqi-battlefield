import type {BoardTurn} from './useArena'
import {useState,type ReactNode,type RefObject} from 'react'
import './arena-hud.css'
import {initialPieces, factionNames, labels, type Faction, type Piece} from '../../game/pieces'
import {classes} from '../../game/cultivation/classes'
import {useCountdown} from '../../lib/useCountdown'
import {squareName} from './arenaTargets'

export interface OnlineHud {
  peak?:boolean
  mountain?:string
  connection:string
  notice?:string
  clock?:ReactNode
  info:ReactNode
  conclusion?:ReactNode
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

export function ArenaToolbar({hud,view,side,status,playing,isMyTurn}:{hud:OnlineHud;view:Faction;side:Faction;status:string;playing:boolean;isMyTurn:boolean}){
  return <div className="arena-top">
    <div className="arena-toolbar">
      <div className="arena-venue"><img src={import.meta.env.BASE_URL+'avatars/peak.svg'} alt=""/>
        <div><small>{hud.peak?'山峰對決':'真人對戰'}</small><strong>{hud.peak?(hud.mountain??'山峰戰場'):'好友切磋'}</strong></div>
      </div>
      <div className={hud.peak?'hud-turn peak-turn-plaque':'hud-turn'} data-own-turn={isMyTurn}>
        <strong role="status">{status}</strong>{hud.clock}
      </div>
      <div className="hud-seats" aria-label="對弈雙方">
        {(['red','black'] as const).map(faction=><span key={faction} className={'hud-side '+faction}
          data-active={playing&&side===faction}>{factionNames[faction]}<small>{view===faction?'你':'對手'}</small></span>)}
      </div>
    </div>
    {hud.notice&&<p className="arena-notice" role="status">{hud.notice}</p>}
  </div>
}

const initialById=new Map(initialPieces.map(piece=>[piece.id,piece]))

function describeMove(move:NonNullable<BoardTurn['lastMove']>,sequence:number){
  const actor=initialById.get(move.id)
  const victim=move.capture?initialById.get(move.capture):undefined
  return {sequence,faction:actor?.faction,
    title:(actor?classes[actor.type][1]:'修士')+(victim?'吃'+classes[victim.type][1]:'移動'),
    squares:squareName(move.from)+' → '+squareName(move.to)}
}

export function ArenaMoveLog({turn,open,close}:{turn:BoardTurn;open:boolean;close:()=>void}){
  const {actionSequence,lastMove}=turn
  const current=lastMove?describeMove(lastMove,actionSequence):null
  // Each snapshot contains only its last move. Preserve observed moves without filling sequence gaps.
  const [record,setRecord]=useState(()=>({through:actionSequence,moves:current?[current]:[]}))
  if(record.through!==actionSequence){
    const moves=actionSequence>record.through?record.moves:[]
    setRecord({through:actionSequence,moves:current?[current,...moves].slice(0,24):moves})
  }
  return <aside id="arena-move-log" className="arena-log" aria-labelledby="arena-log-title" hidden={!open}
    onKeyDown={event=>{if(event.key==='Escape')close()}}>
    <div className="arena-log-header"><h2 id="arena-log-title">棋譜</h2><button className="hud-button" type="button" onClick={close}>收起棋譜</button></div>
    <p>本頁收到的最近 24 手</p>
    {record.moves.length?<ol>
      {record.moves.map(move=><li key={move.sequence}>
        <span className="log-sequence">第 {move.sequence} 手</span>
        <strong>{move.faction&&factionNames[move.faction]+' · '}{move.title}</strong>
        <span className="log-squares">{move.squares}</span>
      </li>)}
    </ol>:<p>尚未收到棋步</p>}
  </aside>
}

export function TacticalViewButton({active,toggle}:{active:boolean;toggle:()=>void}){
  return <button className="hud-button" type="button" aria-label="俯視視角" aria-pressed={active} onClick={toggle}>俯視</button>
}

export function ArenaControls({hud,coordinates,toggle,resetCamera,tactical,toggleTactical,logOpen,toggleLog,logButton}:{
  hud:OnlineHud;coordinates:boolean;toggle:()=>void;resetCamera:()=>void;logOpen:boolean;toggleLog:()=>void;
  logButton:RefObject<HTMLButtonElement|null>;tactical:boolean;toggleTactical:()=>void
}){
  return <nav className="hud-controls" aria-label="棋盤操作">
    <button className="hud-button" type="button" onClick={resetCamera}>重置鏡頭</button>
    <TacticalViewButton active={tactical} toggle={toggleTactical}/>
    <button className="hud-button" type="button" aria-label="棋位標籤" aria-pressed={coordinates} onClick={toggle}>棋位標籤</button>
    <button className="hud-button" type="button" ref={logButton} aria-controls="arena-move-log" aria-expanded={logOpen} onClick={toggleLog}>棋譜</button>
    {hud.info}{hud.conclusion}
  </nav>
}

export function ArenaFoot({turn,piece,count,hint,invalid,enabled,connection,children}:{turn:BoardTurn;piece?:Piece;count:number;hint?:string;invalid:boolean;enabled:boolean;connection:string;children?:ReactNode}){
  const {lastMove,match,actionSequence}=turn
  const move=lastMove&&describeMove(lastMove,actionSequence)
  const stateTitle=match.result||turn.timeoutLoser?'對局已結束':connection!=='已連線'?'等待連線恢復':enabled?'點選己方修士':'等待對手行棋'
  const countLabel=invalid?'此處不能落子':count?count+' 處可走':'目前無合法落點'
  return <footer className="arena-foot" aria-label="棋局動態">
    <div className="hud-previous" role="group" aria-label="上一手" aria-live="polite">
      <div><small>{move?.faction?'上一手 · '+factionNames[move.faction]:'上一手'}</small>
        <strong>{move?.title??(actionSequence?'這手未落子':'尚未行棋')}</strong>{move&&<span className="hud-square">{move.squares}</span>}
      </div>
    </div>
    <div className="hud-context" aria-live="polite">
      {piece?<div className="hud-selection">
        <div className="hud-selection-heading">
          <strong>{classes[piece.type][1]} · {labels[piece.type][piece.faction]}</strong>
          <span className="hud-count" data-invalid={invalid}>{countLabel}</span>
        </div>
        {hint&&<small className="hud-movement-hint">{hint}</small>}
      </div>:<div>
        <small>{actionSequence?'已走 '+actionSequence+' 手':'第 1 手'}</small>
        <strong>{stateTitle}</strong>
      </div>}
    </div>
    {children}
  </footer>
}
