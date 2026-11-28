import {expect,it} from 'vitest'
import {positions} from '../board'
import {terrainAt,bonusAt,bridges,boundaryAt,riverMessage} from './strategy'
import {initialStrategy,scoreObjectives} from './objectives'
import {deploy,deploySkill,deployAttack,submit,finish,nextRound,freshMatch,type Match} from '../commands/round'
import {movementError} from '../commands/movement'
import {attackError} from '../commands/combat'
import {previewOrder} from '../commands/preview'
import {enlist} from '../commands/unitStats'
import type {PieceType,Faction} from '../pieces'
const at=(column:number,row:number)=>({column,row})
function unit(id:string,type:PieceType,x:number,y:number,faction:Faction='red'){
  return enlist({id,type,faction,position:at(x,y)})
}
const endWithOrder=(m:Match)=>submit({...m,orders:[...m.orders].reverse()},'black')
const play=(m:Match)=>submit(submit(m,'red'),'black')
const advance=(m:Match)=>nextRound(finish(m))
it('defines one stable mirrored terrain for every intersection and two separate crossings',()=>{
  expect(positions).toHaveLength(90)
  for(const p of positions) expect(terrainAt(p)).toBe(terrainAt(at(8-p.column,9-p.row)))
  expect(bonusAt(at(0,6))).toMatchObject({attack:0,defense:10})
  expect(bonusAt(at(2,2))).toMatchObject({attack:10,defense:5})
  expect(bonusAt(at(3,0))).toMatchObject({attack:0,defense:15})
  expect(boundaryAt(1.25)).toBe('BRIDGE')
  expect(boundaryAt(1.5)).toBe('RIVER')
})
it.each(['red','black'] as const)('%s soldier can reach and cross a bridge from its normal opening',f=>{
  let m=freshMatch()
  const id=f+'-SOLDIER-0', bank=f==='red'?5:4
  for(const to of [at(0,bank),at(1,bank),at(1,9-bank)]){
    let planned=f==='red'?m:submit(m,'red')
    planned=deploy(planned,id,to)
    expect(planned.orders).toHaveLength(1)
    m=advance(f==='red'?play(planned):submit(planned,'black'))
    expect(m.pieces.find(p=>p.id===id)?.position).toEqual(to)
  }
  expect(m.strategy.score[f]).toBe(2)
})
it('checks bridge width along horse legs and keeps river and bank exceptions out of attack rules',()=>{
  const h=unit('h','HORSE',1,5), target=unit('b','HORSE',4,2,'black')
  const open={...freshMatch(),pieces:[h,target]}
  const spec={skillId:'CAVALRY_CHARGE' as const,targetId:'b'}
  expect(deploySkill(open,h.id,spec,at(2,3)).orders).toHaveLength(1)
  const closed={...h,position:at(0,5)}
  expect(movementError([closed],closed,at(1,3))).toBe(riverMessage)
  expect(deploySkill({...open,pieces:[closed,target]},h.id,spec,at(1,3)).orders).toHaveLength(0)
  const rook=unit('r','CHARIOT',4,7)
  expect(movementError([rook],rook,at(4,3))).toBe(riverMessage)
  expect(attackError([rook,target],rook,target)).toBeNull()
  const s=unit('s','SOLDIER',3,5),side=unit('n','HORSE',2,5,'black')
  expect(movementError([s],s,side.position)).toBeNull()
  expect(attackError([s,side],s,side)).toBeTruthy()
})
it('revalidates terrain after movement and uses new defense before pierce and guard',()=>{
  const rook=unit('r','CHARIOT',2,7),enemy=unit('e','CHARIOT',0,7,'black')
  const ally=unit('g','GENERAL',3,7),guard=unit('d','ADVISOR',0,5,'black')
  const start={...freshMatch(),pieces:[rook,ally,enemy,guard]}
  const red=deploySkill(deploySkill(start,'g',{skillId:'COMMAND_AURA'}),'r',{skillId:'ARMOR_BREAK',targetId:'e'})
  expect(previewOrder(red,rook,enemy.id,{skillId:'ARMOR_BREAK',targetId:'e'})?.damage).toBe(55)
  const forest={...start,pieces:[{...rook,position:at(0,2)},ally,{...enemy,position:at(0,4)},guard].filter(p=>p.id!=='d')}
  const moved=deploy(submit(deployAttack(forest,'r','e'),'red'),'e',at(0,3))
  expect(submit(moved,'black').resolutionResults.find(r=>r.order.pieceId==='r')?.damage).toBe(15)
  const target={...enemy,position:at(0,6)}
  const armored={...start,pieces:[{...rook,position:at(0,7)},target,guard]}
  const order=deploySkill(armored,'r',{skillId:'ARMOR_BREAK',targetId:'e'})
  const done=submit(deploySkill(submit(order,'red'),'d',{skillId:'IRON_GUARD',targetId:'e'}),'black')
  expect(done.resolutionResults.find(r=>r.order.pieceId==='r')?.damage).toBe(20)
})
it('computes terrain separately for artillery splash and excludes sealed enemy orders from previews',()=>{
  const c=unit('c','CANNON',2,2),g=unit('g','GENERAL',3,2),screen=unit('s','HORSE',2,4)
  const t=unit('t','SOLDIER',2,7,'black'),forest=unit('f','SOLDIER',2,8,'black')
  const m={...freshMatch(),pieces:[c,g,screen,t,forest]}
  const red=deploySkill(deploySkill(m,'g',{skillId:'COMMAND_AURA'}),'c',{skillId:'AREA_BOMBARDMENT',targetId:'t'})
  const sealed=deploySkill(submit(red,'red'),'t',{skillId:'DEFENSIVE_FORMATION'})
  const done=submit(sealed,'black')
  expect(done.resolutionResults.find(r=>r.order.pieceId==='c')?.hits?.map(h=>h.damage)).toEqual([40,25])
  const blackRook=unit('b','CHARIOT',0,2,'black')
  const defending={...freshMatch(),pieces:[blackRook,{...t,faction:'red' as const,position:at(0,4)}]}
  const hidden=submit(deploySkill(defending,'t',{skillId:'DEFENSIVE_FORMATION'}),'red')
  expect(previewOrder(hidden,blackRook,'t')?.damage).toBe(35)
  expect(submit(deployAttack(hidden,'b','t'),'black').resolutionResults.find(r=>r.order.pieceId==='b')?.damage).toBe(20)
  expect(endWithOrder(sealed)).toMatchObject({pieces:done.pieces,resolutionResults:done.resolutionResults,
    strategy:done.strategy,nextAvailableRound:done.nextAvailableRound})
  expect(previewOrder(sealed,t,undefined,{skillId:'DEFENSIVE_FORMATION'})?.affected).toEqual(['t'])
})
it('scores surviving occupants once, relinquishes empty bridges and carries gains over standby',()=>{
  const red=unit('r','SOLDIER',1,5),black=unit('b','SOLDIER',1,4,'black')
  const layout=structuredClone(bridges), snapshot={...freshMatch(),pieces:[red,{...black,hp:5}]}
  const copy=structuredClone(snapshot)
  const contested=play(snapshot)
  expect(contested.strategy.objectives[0]?.controlStatus).toBe('CONTESTED')
  expect(contested.strategy.score.red).toBe(0)
  const victory=play(deployAttack(advance(contested),'r','b'))
  expect(victory.strategy.score.red).toBe(1)
  expect(victory.strategy.changes.at(-1)?.from).toBe('CONTESTED')
  expect(scoreObjectives(victory.strategy,victory.pieces,2)).toBe(victory.strategy)
  expect(play(advance(victory)).strategy.score.red).toBe(2)
  const empty=scoreObjectives(victory.strategy,[],3)
  expect(empty.objectives[0]?.controlStatus).toBe('NEUTRAL')
  const occupied=scoreObjectives(initialStrategy(),[black,{...black,id:'c',position:red.position}],1)
  expect(occupied.gain.black).toBe(1)
  expect(occupied.objectives[0]?.controlStatus).toBe('BLACK_CONTROLLED')
  expect(snapshot).toEqual(copy)
  expect(bridges).toEqual(layout)
})
