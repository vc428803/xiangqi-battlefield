import { isValid,positions,type Position } from '../board'
import type { Piece,PieceType } from '../pieces'

import {passageAllowed,river,riverMessage} from '../terrain/strategy'

export const same = (a:Position,b:Position) => a.column===b.column && a.row===b.row
type Step = {piece:Piece; to:Position; dx:number; dy:number; blocked:(x:number,y:number)=>boolean}
const palace = ({piece,to}:Step) => to.column>=3 && to.column<=5 &&
  (piece.faction==='red' ? to.row>=7 : to.row<=2)
function screens({dx,dy,blocked}:Step) {
  let count=0
  if((dx && dy) || (!dx && !dy)) return Infinity
  for(let n=1;n<Math.max(Math.abs(dx),Math.abs(dy));n++)
    if(blocked(n*Math.sign(dx),n*Math.sign(dy))) count++
  return count
}
const rules:Record<PieceType,(s:Step)=>boolean> = {
  GENERAL:s=>palace(s) && Math.abs(s.dx)+Math.abs(s.dy)===1,
  ADVISOR:s=>palace(s) && Math.abs(s.dx)===1 && Math.abs(s.dy)===1,
  ELEPHANT:({piece,to,dx,dy,blocked})=>Math.abs(dx)===2 && Math.abs(dy)===2 &&
    (piece.faction==='red' ? to.row>=5 : to.row<=4) && !blocked(dx/2,dy/2),
  CHARIOT:s=>screens(s)===0, CANNON:s=>screens(s)===0,
  HORSE:({dx,dy,blocked})=>Math.abs(dx*dy)===2 &&
    !blocked(Math.trunc(dx/2),Math.trunc(dy/2)),
  SOLDIER:({piece,dx,dy})=>{
    const red=piece.faction==='red'
    return (dx===0 && dy===(red?-1:1)) || (dy===0 && Math.abs(dx)===1 &&
      (red ? piece.position.row<=4 : piece.position.row>=5))
  },
}

export function movementError(pieces:readonly Piece[],piece:Piece,to:Position) {
  if(!isValid(to)) return '目的地超出棋盤'
  if('alive' in piece && !piece.alive) return '棋子已陣亡'
  if(pieces.some(p=>!('alive' in p && !p.alive) && same(p.position,to))) return '回合開始時目的地已被佔用'
  if(!inRange(pieces,piece,to,false)) return '不符合兵種走法或路徑受阻'
  return passageAllowed(piece,to)?null:riverMessage
}
export function inRange(pieces:readonly Piece[],piece:Piece,to:Position,attack:boolean) {
  const {column,row}=piece.position
  const blocked=(x:number,y:number)=>pieces.some(p=>!('alive' in p && !p.alive) && p.position.column===column+x && p.position.row===row+y)
  const step={piece,to,dx:to.column-column,dy:to.row-row,blocked}
  if(!attack && piece.type==='SOLDIER' && row===(piece.faction==='red'?river.south:river.north) && step.dy===0 && Math.abs(step.dx)===1) return true
  return attack && piece.type==='CANNON' ? screens(step)===1 : rules[piece.type](step)
}
export const destinations=(pieces:readonly Piece[],piece:Piece)=>positions.filter(to=>!movementError(pieces,piece,to))
