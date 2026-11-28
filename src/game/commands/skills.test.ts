import {expect,it} from 'vitest'
import {cancel,deploy,deployAttack,deploySkill,freshMatch,nextRound,finish,submit,type Match} from './round'
import {skills,type SkillSpec} from './skills'
import {enlist} from './unitStats'
import type {PieceType} from '../pieces'
const pos=(column:number,row:number)=>({column,row})
function u(id:string,type:PieceType,x:number,y:number,black=false) {
  return enlist({id,type,position:pos(x,y),faction:black?'black':'red'})
}
const scene=(...pieces:Match['pieces'])=>({...freshMatch(),pieces})
function cast(m:Match,id:string,targetId?:string,to?:ReturnType<typeof pos>){
  const spec:SkillSpec={skillId:skills[m.pieces.find(p=>p.id===id)!.type].id,targetId}
  return deploySkill(m,id,spec,to)
}
const red=(m:Match)=>submit(m,'red'), end=(m:Match)=>submit(m,'black')
const pass=(m:Match)=>nextRound(finish(end(red(m))))
it.each(Object.keys(skills) as PieceType[])('%s rejects mismatched, dead and cooling casters',type=>{
  const m=scene(u('p',type,1,1))
  expect(deploySkill(m,'p',{skillId:type==='SOLDIER'?'COMMAND_AURA':'DEFENSIVE_FORMATION'})).toBe(m)
  expect(cast({...m,pieces:[{...m.pieces[0]!,alive:false}]},'p').orders).toEqual([])
  expect(cast({...m,nextAvailableRound:{p:4}},'p').orders).toEqual([])
})
it('shares slots, replacement, cancellation and two complete cooldown rounds',()=>{
  let m=scene(...[0,1,2,3].map(x=>u(String(x),'SOLDIER',x,6)))
  m=cast(cast(deploy(m,'0',pos(0,5)),'0'),'1')
  m=deploy(m,'2',pos(2,5))
  expect(cast(m,'3')).toBe(m)
  m=cancel(m,m.orders.find(o=>o.pieceId==='1')!.id)
  m=deploy(cast(m,'3'),'3',pos(3,5))
  m=pass(m)
  expect(m.nextAvailableRound).toEqual({'0':4})
  expect(cast(m,'0')).toBe(m);m=pass(m);expect(cast(m,'0')).toBe(m)
  m=pass(m);expect(cast(m,'0').orders).toHaveLength(1)
  expect(freshMatch().nextAvailableRound).toEqual({})
})
it('aura, bombardment, guard and formation use one damage snapshot',()=>{
  const m=scene(u('g','GENERAL',4,8),u('c','CANNON',4,7),u('screen','SOLDIER',4,4),
    u('target','SOLDIER',4,1,true),u('guard','ADVISOR',3,1,true),u('ally','HORSE',5,1),u('far','HORSE',8,0))
  const before=structuredClone(m)
  const planned=cast(cast(red(cast(cast(m,'g'),'c','target')),'guard','target'),'target')
  const done=end(planned)
  expect(done.resolutionResults.find(r=>r.order.pieceId==='g')?.affected).toEqual(['c'])
  expect(done.resolutionResults.find(r=>r.order.pieceId==='c')?.hits?.map(h=>[h.targetId,h.damage])).toEqual([['target',25],['guard',5]])
  expect(end({...planned,orders:[...planned.orders].reverse()}).resolutionResults).toEqual(done.resolutionResults)
  expect(m).toEqual(before)
  const next=nextRound(finish(done))
  expect(end(red(deployAttack(next,'c','target'))).resolutionResults[0]?.damage).toBe(40)
  expect(cast({...m,pieces:m.pieces.filter(p=>p.id!=='screen')},'c','target').orders).toEqual([])
})
it('stomp and piercing respect orthogonal targets, formation then armor halving',()=>{
  const m=scene(u('e','ELEPHANT',2,3),u('r','CHARIOT',0,4),u('a','SOLDIER',2,4,true),u('b','HORSE',3,3,true),u('friend','SOLDIER',2,2))
  const done=end(cast(red(cast(cast(m,'e'),'r','a')),'a'))
  expect(done.resolutionResults.find(r=>r.order.pieceId==='r')?.damage).toBe(33)
  expect(done.resolutionResults.find(r=>r.order.pieceId==='e')?.hits?.map(h=>h.damage)).toEqual([10,20])
})
it('guard cannot stack, can reduce damage to zero and survives the caster death',()=>{
  const m=scene(u('a','ADVISOR',2,5),{...u('b','ADVISOR',3,4),hp:1},u('d','ELEPHANT',2,4),u('r','CHARIOT',2,0,true),u('s','CHARIOT',3,0,true))
  let b=red(cast(cast(m,'a','d'),'b','d'))
  b=deployAttack(deployAttack(b,'r','d'),'s','b')
  const done=end(b)
  expect(done.pieces.find(p=>p.id==='b')?.alive).toBe(false)
  expect(done.resolutionResults.find(r=>r.order.pieceId==='r')?.damage).toBe(0)
  const lighter=scene(...m.pieces.map(p=>p.id==='d'?u('d','HORSE',2,4):p))
  const guarded=red(cast(cast(lighter,'a','d'),'b','d'))
  expect(end(deployAttack(guarded,'r','d')).resolutionResults.find(r=>r.order.pieceId==='r')?.damage).toBe(20)
  expect(cast(m,'a','b')).toBe(m)
})
it('charge moves, collides, or misses without reversing a successful move',()=>{
  const m=scene(u('h','HORSE',0,5),u('t','CHARIOT',3,2,true),u('r','CHARIOT',1,0,true))
  const locked=red(cast(m,'h','t',pos(1,3)))
  expect(end(locked).resolutionResults[0]).toMatchObject({moved:true,damage:20})
  const collision=end(deploy(locked,'r',pos(1,3)))
  expect(collision.pieces).toEqual(m.pieces)
  expect(collision.nextAvailableRound.h).toBe(4)
  const miss=end(deploy(locked,'t',pos(4,2)))
  expect(miss.pieces[0]?.position).toEqual(pos(1,3))
  expect(miss.resolutionResults.find(r=>r.order.pieceId==='h')).toMatchObject({moved:true,error:'目標超出射程或路徑受阻'})
  expect(cast(m,'h','r',pos(1,3))).toBe(m)
})
