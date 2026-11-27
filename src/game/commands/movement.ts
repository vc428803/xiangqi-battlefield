import { isValid,positions,type Position } from '../board'
import type { Piece,PieceType } from '../pieces'

export const same = (a:Position,b:Position) => a.column===b.column && a.row===b.row
type Step = {piece:Piece; to:Position; dx:number; dy:number; blocked:(x:number,y:number)=>boolean}
const palace = ({piece,to}:Step) => to.column>=3 && to.column<=5 &&
  (piece.faction==='red' ? to.row>=7 : to.row<=2)
const straight = ({dx,dy,blocked}:Step) => {
  if(dx && dy) return false
  for(let n=1;n<Math.max(Math.abs(dx),Math.abs(dy));n++)
    if(blocked(n*Math.sign(dx),n*Math.sign(dy))) return false
  return true
}
const rules:Record<PieceType,(s:Step)=>boolean> = {
  GENERAL:s=>palace(s) && Math.abs(s.dx)+Math.abs(s.dy)===1,
  ADVISOR:s=>palace(s) && Math.abs(s.dx)===1 && Math.abs(s.dy)===1,
  ELEPHANT:({piece,to,dx,dy,blocked})=>Math.abs(dx)===2 && Math.abs(dy)===2 &&
    (piece.faction==='red' ? to.row>=5 : to.row<=4) && !blocked(dx/2,dy/2),
  CHARIOT:straight, CANNON:straight,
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
  if(pieces.some(p=>same(p.position,to))) return '回合開始時目的地已被佔用'
  const {column,row}=piece.position
  const blocked=(x:number,y:number)=>pieces.some(p=>p.position.column===column+x && p.position.row===row+y)
  return rules[piece.type]({piece,to,dx:to.column-column,dy:to.row-row,blocked})
    ? null : '不符合兵種走法或路徑受阻'
}
export const destinations=(pieces:readonly Piece[],piece:Piece)=>positions.filter(to=>!movementError(pieces,piece,to))
