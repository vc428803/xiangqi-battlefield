import type {Position} from '../../game/board'
import {advanceChess,chessTargets,chessVersion,startChess} from '../../game/online/xiangqi'
import type {Faction,Piece,PieceType} from '../../game/pieces'

type Square=readonly [column:number,row:number]
interface Plan {
 from:Square
 goal:Square
 support?:Square
 bounds:readonly [left:number,top:number,columns:number,rows:number]
 color:string
 note:string
}

const plans:Record<PieceType,Plan>={
 GENERAL:{from:[4,8],goal:[4,7],bounds:[2,6,5,4],color:'#e7bc73',note:'兩帥同線且中間無子時，可飛將吃子。'},
 ADVISOR:{from:[3,9],goal:[4,8],bounds:[2,6,5,4],color:'#d8b481',note:'沿九宮斜線走，每次只走一格。'},
 ELEPHANT:{from:[2,9],goal:[4,7],support:[1,8],bounds:[0,5,6,5],color:'#dfa77e',note:'左側象眼被擋，右側仍可斜走。'},
 CHARIOT:{from:[2,7],goal:[5,7],support:[2,6],bounds:[1,5,6,5],color:'#ffe3a0',note:'前方被同伴擋住，仍可沿空列橫走。'},
 HORSE:{from:[3,6],goal:[4,4],support:[2,6],bounds:[1,3,5,5],color:'#a6dfd9',note:'左側馬腿被擋，仍可先向前踏再斜走。'},
 CANNON:{from:[1,7],goal:[5,7],support:[3,7],bounds:[0,5,7,5],color:'#d8b7ff',note:'中間的棋子是炮架，吃子後留在原位。'},
 SOLDIER:{from:[4,4],goal:[5,4],bounds:[2,2,5,5],color:'#c9d48b',note:'這枚兵已過河，可以橫走一格。'},
}
export const practiceAccent=(type:PieceType)=>plans[type].color

export function practiceLesson(type:PieceType,faction:Faction){
 const plan=plans[type]
 const [left,top,columns,rows]=plan.bounds
 const rowForView=(row:number)=>faction==='red'?row:9-row
 const square=([column,row]:Square):Position=>({column,row:rowForView(row)})
 const goal=square(plan.goal)
 const actor:Piece={id:'practice-actor',type,faction,position:square(plan.from)}
 const opponent:Piece={id:'practice-opponent',type:'SOLDIER',faction:faction==='red'?'black':'red',position:goal}
 const support:Piece|undefined=plan.support&&{id:'practice-support',type:'SOLDIER',faction,position:square(plan.support)}
 const pieces=support?[actor,opponent,support]:[actor,opponent]
 const targets=chessTargets(pieces,actor,chessVersion)
 const cells=Array.from({length:columns*rows},(_,i)=>square([left+i%columns,top+Math.floor(i/columns)]))
 const cell=({column,row}:Position)=>[column-left,rowForView(row)-top] as const
 const turn=startChess(0)
 const play=(to:Position)=>advanceChess({...turn,side:faction,history:[],match:{...turn.match,pieces}},faction,
  {kind:'MOVE',pieceId:actor.id,to},0)
 return {actor,support,pieces,goal,targets,cells,cell,columns,rows,color:plan.color,note:plan.note,play}
}
