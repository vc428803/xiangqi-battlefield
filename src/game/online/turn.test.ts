import {describe,expect,it} from 'vitest'
import {advance,startTurn,type Intent} from './turn'
import {enlist} from '../commands/unitStats'
import {type PieceType,type Faction} from '../pieces'

const unit=(id:string,type:PieceType,column:number,row:number,faction:Faction='red')=>
 enlist({id,type,position:{column,row},faction})
const scene=(...pieces:ReturnType<typeof unit>[])=>{
 const t=startTurn(0);t.match={...t.match,pieces};return t
}
const cast=(pieceId:string,targetId?:string,to?:Intent['to']):Intent=>({kind:'SKILL',pieceId,targetId,to})
describe('online turns',()=>{
 it('checks the side, piece, exact deadline and never mutates a rejected turn',()=>{
  const t=startTurn(0), move:Intent={kind:'MOVE',pieceId:'red-SOLDIER-0',to:{column:0,row:5}}
  expect(()=>advance(t,'black',move,1)).toThrow()
  expect(()=>advance(t,'red',{...move,pieceId:'black-SOLDIER-0'},1)).toThrow()
  expect(()=>advance(t,'red',move,30000)).toThrow()
  expect(advance(t,'red',null,30000).timeouts.red).toBe(1)
  const b=advance({...t,timeouts:{red:2,black:1}},'red',move,29999)
  expect(b).toMatchObject({side:'black',actionSequence:1,timeouts:{red:0,black:1},turnDeadlineAt:59999})
  expect(t.match.pieces.find(p=>p.id===move.pieceId)?.position.row).toBe(6)
 })
 it('applies aura to the next friendly attack across an enemy turn then expires it',()=>{
  const t=scene(unit('general','GENERAL',4,8),unit('c','CANNON',4,7),unit('screen','SOLDIER',4,4),unit('d','SOLDIER',4,1,'black'))
  const a=advance(t,'red',cast('general'),1)
  const b=advance(a,'black',null,a.turnDeadlineAt)
  const c=advance(b,'red',cast('c','d'),b.turnStartedAt+1)
  expect(c.match.resolutionResults[0]?.damage).toBe(50)
  expect(c.buffs).toEqual([])
  expect(c.match.nextAvailableRound.general).toBe(4)
 })
 it.each([['ADVISOR',20],['SOLDIER',15]] as const)('keeps %s defense through enemy action', (type,damage)=>{
  const t=scene(unit('d','SOLDIER',4,5),unit('a','ADVISOR',4,6),unit('enemy','HORSE',3,3,'black'))
  const a=advance(t,'red',type==='ADVISOR'?cast('a','d'):cast('d'),1)
  const b=advance(a,'black',{kind:'ATTACK',pieceId:'enemy',targetId:'d'},2)
  expect(b.match.resolutionResults[0]?.damage).toBe(damage)
  expect(b.buffs).toEqual([])
 })
 it('applies elephant adjacent AoE and cannon splash separately',()=>{
  const t=scene(unit('e','ELEPHANT',3,5),unit('d','SOLDIER',3,4,'black'),unit('s','SOLDIER',2,5,'black'))
  expect(advance(t,'red',cast('e'),1).match.resolutionResults[0]?.hits).toHaveLength(2)
  const c=scene(unit('c','CANNON',1,7),unit('screen','SOLDIER',1,4),unit('d','SOLDIER',1,1,'black'),unit('s','SOLDIER',2,1,'black'))
  expect(advance(c,'red',cast('c','d'),1).match.resolutionResults[0]?.hits?.map(h=>h.damage)).toEqual([40,15])
 })
 it('charges and strikes as one action, pierces armor and immediately ends on a fallen general',()=>{
  const t=scene(unit('h','HORSE',1,5),unit('e','CHARIOT',4,2,'black'))
  const b=advance(t,'red',cast('h','e',{column:2,row:3}),1)
  expect(b.match.resolutionResults[0]).toMatchObject({moved:true,damage:20})
  expect(b.actionSequence).toBe(1)
  const other=scene(unit('c','CHARIOT',4,6),{...unit('g','GENERAL',4,1,'black'),hp:1})
  expect(advance(other,'red',cast('c','g'),1).match.result?.winner).toBe('RED')
 })
 it('scores both bridges only on black completion and decides the round limit after both turns',()=>{
  const t=scene(unit('s','SOLDIER',1,5),unit('b','SOLDIER',7,4,'black'))
  t.match.roundNumber=30
  const a=advance(t,'red',cast('s'),1)
  expect(a.match.result).toBe(null);expect(a.match.statistics.red.bridges).toBe(1)
  expect(a.match.strategy.score).toEqual({red:0,black:0})
  const b=advance(a,'black',cast('b'),2)
  expect(b.match.result).toMatchObject({winner:'DRAW',reason:'ROUND_LIMIT',finalScores:{red:1,black:1}})
 })
 it('activates a formation and breaks it when a recorded participant leaves',()=>{
  const t=scene(unit('a','ADVISOR',4,9),unit('n','SOLDIER',4,5),unit('e','HORSE',6,7),unit('w','HORSE',2,7))
  const a=advance(t,'red',{kind:'FORMATION',pieceId:'a',to:{column:4,row:7}},1)
  const b=advance(a,'black',null,a.turnDeadlineAt)
  expect(b.match.formations[0]?.status).toBe('ACTIVE')
  const c=advance(b,'red',{kind:'MOVE',pieceId:'e',to:{column:7,row:5}},b.turnStartedAt+1)
  expect(c.match.formations[0]?.status).toBe('BROKEN')
 })
})
