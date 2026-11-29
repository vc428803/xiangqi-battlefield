import {describe,it,expect} from 'vitest'
import {initialPieces,type Piece,type PieceType,type Faction} from '../pieces'
import {classes} from '../cultivation/classes'
import {advanceChess,chessTargets as targets,inCheck,startChess as start,legacyChessVersion,type ChessTurn} from './xiangqi'

// Replays of saved casual-v1 games must retain the original check and mate rules.
const startChess=(now:number)=>start(now,180_000,legacyChessVersion)
const chessTargets=(pieces:readonly Piece[],p:Piece)=>targets(pieces,p,legacyChessVersion)

const pos=(column:number,row:number)=>({column,row})
const unit=(type:PieceType,column:number,row:number,faction:Faction='red'):Piece=>({
 id:[faction,type,column,row].join('-'),faction,type,position:pos(column,row)})
const generals=[unit('GENERAL',4,9),unit('GENERAL',3,0,'black')]
function custom(...pieces:Piece[]):ChessTurn{
 const t=startChess(0)
 return {...t,match:{...t.match,pieces:[...generals,...pieces]}}
}
const move=(t:ChessTurn,id:string,x:number,y:number)=>advanceChess(t,t.side,{kind:'MOVE',pieceId:id,to:pos(x,y)},t.turnStartedAt+1)
describe('xiangqi-casual-v1',()=>{
 const captures:readonly [PieceType,string,number,number,number,number][]=[
  ['GENERAL','掌門',4,9,4,8],['ADVISOR','陣法師',3,9,4,8],
  ['ELEPHANT','體修',2,9,4,7],['HORSE','遁修',1,9,2,7],
  ['CHARIOT','劍修',0,9,0,5],['CANNON','法修',1,7,1,2],['SOLDIER','散修',2,6,2,5],
 ]
 it.each(captures)('%s uses its mapped character %s for legal captures on both sides',(type,name,x,y,tx,ty)=>{
  expect(classes[type][1]).toBe(name)
  for(const side of ['red','black'] as const){
   const row=(r:number)=>side==='red'?r:9-r
   const enemy=side==='red'?'black':'red'
   const mover=unit(type,x,row(y),side),victim=unit('SOLDIER',tx,row(ty),enemy)
   const pieces=[mover,victim,unit('GENERAL',3,row(0),enemy)]
   if(type!=='GENERAL')pieces.push(unit('GENERAL',4,row(9),side))
   if(type==='CANNON')pieces.push(unit('SOLDIER',1,row(5),side))
   const t=startChess(0)
   t.match={...t.match,pieces};t.side=side
   expect(chessTargets(pieces,mover)).toContainEqual(victim.position)
   const after=move(t,mover.id,tx,row(ty))
   expect(after.match.pieces.filter(p=>p.position.column===tx&&p.position.row===row(ty)).map(p=>p.id)).toEqual([mover.id])
   expect(after.match.pieces.some(p=>p.id===victim.id)).toBe(false)
   expect(after.side).toBe(enemy)
  }
 })
 it('has the standard 32-piece opening and 44 legal moves (1,920 replies)',()=>{
  const t=startChess(0)
  const branches=initialPieces.filter(p=>p.faction==='red').flatMap(p=>chessTargets(initialPieces,p).map(to=>move(t,p.id,to.column,to.row)))
  expect(t.match.pieces).toHaveLength(32);expect(branches).toHaveLength(44)
  expect(branches.reduce((n,b)=>n+b.match.pieces.filter(p=>p.faction==='black').reduce((s,p)=>s+chessTargets(b.match.pieces,p).length,0),0)).toBe(1920)
 })
 it('captures a horse in one cannon move with exactly one screen',()=>{
  const t=startChess(0),after=move(t,'red-CANNON-1',1,0)
  expect(after.actionSequence).toBe(1);expect(after.side).toBe('black')
  expect(after.match.pieces).toHaveLength(31);expect(after.lastMove?.capture).toBe('black-HORSE-1')
  expect(after.match.pieces.find(p=>p.id==='red-CANNON-1')?.position).toEqual(pos(1,0))
  expect(after.match.pieces.find(p=>p.id==='black-CANNON-1')?.position).toEqual(pos(1,2))
  expect(after.match.pieces.some(p=>p.id==='black-HORSE-1')).toBe(false)
  expect(()=>move(t,'red-CANNON-1',1,2)).toThrow();expect(()=>move(t,'red-CANNON-1',1,1)).toThrow()
  const cannon=unit('CANNON',0,9)
  expect(()=>move(custom(cannon,unit('SOLDIER',0,7),unit('SOLDIER',0,5),unit('HORSE',0,1,'black')),cannon.id,0,1)).toThrow()
 })
 it('enforces palace, elephant eye, own riverbank, horse leg and chariot path',()=>{
  const valid=(p:Piece,...blockers:Piece[])=>chessTargets([...generals,p,...blockers],p)
  expect(valid(unit('ADVISOR',3,9))).toEqual([pos(4,8)])
  expect(chessTargets(generals,generals[0]!)).not.toContainEqual(pos(3,9))
  expect(valid(unit('ELEPHANT',2,5))).not.toContainEqual(pos(4,3))
  expect(valid(unit('ELEPHANT',2,9),unit('SOLDIER',3,8))).not.toContainEqual(pos(4,7))
  expect(valid(unit('HORSE',1,9),unit('SOLDIER',1,8))).not.toContainEqual(pos(2,7))
  expect(valid(unit('CHARIOT',0,9),unit('SOLDIER',0,8))).not.toContainEqual(pos(0,5))
 })
 it('allows soldiers to move sideways only after crossing, never backward',()=>{
  for(const [y,expected] of [[5,1],[4,3]] as const){
   const p=unit('SOLDIER',1,y),targets=chessTargets([...generals,p],p)
   expect(targets).toHaveLength(expected);expect(targets).not.toContainEqual(pos(1,y+1))
  }
 })
 it('forbids exposing facing generals and requires an answer to check',()=>{
  const guard=unit('CHARIOT',4,5),pieces=[generals[0]!,unit('GENERAL',4,0,'black'),guard]
  expect(chessTargets(pieces,guard)).not.toContainEqual(pos(3,5))
  const t=custom(unit('CHARIOT',4,1,'black'),unit('SOLDIER',0,5))
  expect(inCheck(t.match.pieces,'red')).toBe(true)
  expect(()=>move(t,t.match.pieces[3]!.id,0,4)).toThrow()
  expect(()=>move(t,generals[0]!.id,5,9)).not.toThrow()
 })
 it.each([[0,'checkmate'],[1,'stalemate']] as const)('awards victory when black has no reply, row %s', (row,criterion)=>{
  const rook=unit('CHARIOT',0,3)
  const t=custom(rook,unit('CHARIOT',1,1))
  const after=move(t,rook.id,row===0?3:2,3)
  expect(after.match.result).toEqual({winner:'RED',criterion})
 })
 it('rejects RPG actions, stale sides and out-of-board destinations',()=>{
  const t=startChess(0),p='red-CANNON-1'
  for(const kind of ['SKILL','FORMATION','ATTACK'])expect(()=>advanceChess(t,'red',{kind,pieceId:p,to:pos(1,0)},1)).toThrow()
  expect(()=>advanceChess(t,'black',{kind:'MOVE',pieceId:p,to:pos(1,0)},1)).toThrow()
  expect(()=>move(t,p,-1,0)).toThrow()
 })
 it('draws on the third identical position including side to move',()=>{
  let t=startChess(0)
  for(let i=0;i<8;i++){
   const home=t.side==='red'?9:0,back=i%4>=2
   t=move(t,t.side+'-HORSE-1',back?1:2,back?home:t.side==='red'?7:2)
  }
  expect(t.match.result).toEqual({winner:'DRAW',criterion:'repetition'})
 })
 it('penalizes the sole perpetual checker even when the defender closes the cycle',()=>{
  let t=startChess(0)
  const rook=unit('CHARIOT',5,2),black=unit('GENERAL',4,0,'black')
  t.match={...t.match,pieces:[unit('GENERAL',3,9),black,rook]}
  t.history=[]
  for(let i=0;!t.match.result&&i<12;i++){
   const x=i%4<2?4:5
   t=i%2===0?move(t,rook.id,x,2):move(t,black.id,x===4?5:4,0)
  }
  expect(t.match.result).toEqual({winner:'BLACK',criterion:'perpetual-check'})
 })
})
