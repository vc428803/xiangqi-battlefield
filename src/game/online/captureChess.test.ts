import {describe,it,expect} from 'vitest'
import type {Piece,PieceType,Faction} from '../pieces'
import {advanceChess,chessTargets,chessVersion,startChess,type ChessTurn} from './xiangqi'

const at=(column:number,row:number)=>({column,row})
const unit=(type:PieceType,faction:Faction,column:number,row:number):Piece=>({id:faction+type,type,faction,position:at(column,row)})
const red=unit('GENERAL','red',4,9),black=unit('GENERAL','black',3,0)
function position(...pieces:Piece[]){
 const t=startChess(0)
 t.match.pieces=pieces
 return t
}
function play(t:ChessTurn,p:Piece,column:number,row:number){
 const to=at(column,row)
 expect(chessTargets(t.match.pieces,p,t.match.ruleset_version)).toContainEqual(to)
 return advanceChess(t,t.side,{kind:'MOVE',pieceId:p.id,to},t.turnStartedAt+1)
}
describe(chessVersion,()=>{
 it('allows entering an attacked square and resolves the actual capture on the next turn',()=>{
  const rook=unit('CHARIOT','black',5,8)
  const exposed=play(position(red,black,rook),red,4,8)
  expect(exposed.match.result).toBeNull()
  const end=play(exposed,rook,4,8)
  expect(end.match.result).toEqual({winner:'BLACK',criterion:'general-captured'})
  expect(end.match.pieces).not.toContainEqual(expect.objectContaining({id:red.id}))
  expect(end.match.pieces.find(p=>p.id===rook.id)?.position).toEqual(at(4,8))
  expect(()=>advanceChess(end,'red',null,end.turnDeadlineAt)).toThrow()
 })
 it('allows ignoring a direct attack to move a different piece',()=>{
  const pawn=unit('SOLDIER','red',0,6),rook=unit('CHARIOT','black',4,3)
  const ignored=play(position(red,black,pawn,rook),pawn,0,5)
  expect(ignored.match.result).toBeNull()
  expect(play(ignored,rook,4,9).lastMove?.capture).toBe(red.id)
 })
 it('allows moving the only screen and flying general capture across the river',()=>{
  const opposing=unit('GENERAL','black',4,0),guard=unit('CHARIOT','red',4,5)
  const t=position(red,opposing,guard)
  expect(chessTargets(t.match.pieces,red,chessVersion)).not.toContainEqual(opposing.position)
  const open=play(t,guard,5,5)
  expect(open.match.result).toBeNull()
  expect(play(open,opposing,4,9).match.result?.winner).toBe('BLACK')
 })
 it('accepts resignation from either participant before the deadline and timeout at equality',()=>{
  for(const side of ['red','black'] as const)
   expect(advanceChess(startChess(0),side,{kind:'RESIGN'},1).match.result).toEqual({winner:side==='red'?'BLACK':'RED',criterion:'resignation'})
  expect(()=>advanceChess(startChess(0),'red',{kind:'RESIGN'},180000)).toThrow()
  expect(advanceChess(startChess(0),'red',null,180000,1).timeoutLoser).toBe('red')
 })
})
