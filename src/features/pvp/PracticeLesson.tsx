import {useMemo,useState,type CSSProperties} from 'react'
import type {Position} from '../../game/board'
import {classes} from '../../game/cultivation/classes'
import type {ChessTurn} from '../../game/online/xiangqi'
import {labels,type Faction,type PieceType} from '../../game/pieces'
import {movementHint,squareName} from './arenaTargets'
import {practiceLesson} from './practiceLessons'

export type PracticeCue='arrival'|'move'|'capture'
const same=(a:Position,b:Position)=>a.column===b.column&&a.row===b.row

function Grid({columns,rows,palace}:{columns:number;rows:number;palace:boolean}){
 const vertical=Array.from({length:columns},(_,i)=>'M'+(i+.5)+' .5V'+(rows-.5)).join(' ')
 const horizontal=Array.from({length:rows},(_,i)=>'M.5 '+(i+.5)+'H'+(columns-.5)).join(' ')
 return <svg aria-hidden="true" viewBox={`0 0 ${columns} ${rows}`} preserveAspectRatio="none" className="practice-grid-lines">
  <path d={vertical+' '+horizontal}/>
  {palace&&<path className="practice-palace" d="M1.5 1.5L3.5 3.5M3.5 1.5L1.5 3.5"/>}
 </svg>
}

export function PracticeLesson({type,faction,onCue}:{type:PieceType;faction:Faction;onCue:(cue:PracticeCue)=>void}){
 const lesson=useMemo(()=>practiceLesson(type,faction),[type,faction])
 const [result,setResult]=useState<ChessTurn|null>(null)
 const lastMove=result?.lastMove
 const pieces=result?.match.pieces??lesson.pieces
 const title=classes[type][1]+' · '+labels[type][faction]
 function move(to:Position){
  if(result||!lesson.targets.some(target=>same(target,to)))return
  const next=lesson.play(to)
  setResult(next)
  onCue(next.lastMove?.capture?'capture':'move')
 }
 const [fromX,fromY]=lesson.cell(lesson.actor.position)
 const [toX,toY]=lesson.cell(lastMove?.to??lesson.goal)
 const shift={'--travel-x':(fromX-toX)*100+'%','--travel-y':(fromY-toY)*100+'%'} as CSSProperties
 return <section className="practice-guide" aria-labelledby="practice-piece-title">
  <div className="practice-guide-title">
   <h2 id="practice-piece-title">{title}</h2>
   <p>{type==='CANNON'?'吃子須恰隔一子。':movementHint[type]}</p>
  </div>
  <div className="practice-diagram" role="group" aria-label={title+'走法棋盤'} data-played={!!lastMove}
    style={{gridTemplateColumns:`repeat(${lesson.columns},1fr)`,gridTemplateRows:`repeat(${lesson.rows},1fr)`,
     aspectRatio:`${lesson.columns}/${lesson.rows}`}}>
   <Grid columns={lesson.columns} rows={lesson.rows} palace={type==='GENERAL'||type==='ADVISOR'}/>
   {type==='CANNON'&&!lastMove&&<svg aria-hidden="true" viewBox={`0 0 ${lesson.columns} ${lesson.rows}`}
    preserveAspectRatio="none" className="practice-grid-lines practice-cannon-line">
    <path d={`M${fromX+.5} ${fromY+.5}H${toX+.5}`}/>
   </svg>}
   {lastMove&&<svg aria-hidden="true" viewBox={`0 0 ${lesson.columns} ${lesson.rows}`} preserveAspectRatio="none"
    className="practice-grid-lines practice-travel" data-capture={!!lastMove.capture} style={{color:lesson.color}}>
    <path d={`M${fromX+.5} ${fromY+.5}L${toX+.5} ${toY+.5}`} pathLength="1"/>
   </svg>}
   {lesson.cells.map(cell=>{
    const piece=pieces.find(candidate=>same(candidate.position,cell))
    const legal=!result&&lesson.targets.some(target=>same(target,cell))
    const screen=type==='CANNON'&&piece?.id===lesson.support?.id
    const actor=piece?.id===lesson.actor.id
    const label=piece?screen?'炮架':labels[piece.type][piece.faction]:null
    const name=squareName(cell)
    const token=label&&<span className="practice-token" data-faction={piece?.faction} data-actor={actor} data-screen={screen}>{screen?'架':label}</span>
    return legal?<button key={name} type="button" className="practice-cell practice-target"
     aria-label={(piece?'吃子 ':'移動到 ')+name} onClick={()=>move(cell)}>{token}</button>
     :<span key={name} className="practice-cell" aria-label={label?label+' '+name:undefined}
       data-traveller={!!lastMove&&actor} style={lastMove&&actor?shift:undefined}>{token}</span>
   })}
  </div>
  <p className="practice-lesson-note">{type==='SOLDIER'&&faction==='black'?'這枚卒已過河，可以橫走一格。':lesson.note}</p>
  <p className="practice-lesson-result" role="status">{lastMove?
   (lastMove.capture?'吃子完成':'移動完成')+' · '+squareName(lastMove.from)+' → '+squareName(lastMove.to):''}</p>
  <button className="practice-demo" type="button" onClick={()=>result?setResult(null):move(lesson.goal)}>{result?'重設示範':'走法示範'}</button>
 </section>
}
