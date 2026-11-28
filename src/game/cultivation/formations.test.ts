import {describe,it,expect} from 'vitest'
import {freshMatch,adjudicateOrders,deploy,deploySkill,deployFormation,cancel,submit,finish,nextRound,type Match} from '../commands/round'
import {unitName,classes,artName} from './classes'
import {bindingPenalty,nodes,possibleCenter,participants,maintain} from './formations'
import {effectiveStats} from '../commands/skillResolution'
import {bonusAt} from '../terrain/strategy'
import {stats} from '../commands/unitStats'
import {labels,type PieceType} from '../pieces'

const pos=(column:number,row:number)=>({column,row})
const center=pos(3,7),caster='red-ADVISOR-3',west='red-CANNON-1',soldier='red-SOLDIER-2'
const round=(m:Match)=>nextRound(finish(submit(submit(m,'red'),'black')))
function ready(){
  const start=freshMatch('CULTIVATION')
  const first=deploy(deploy(start,'red-CANNON-7',pos(5,7)),soldier,pos(2,5))
  expect(first.orders).toHaveLength(2)
  const second=deploy(round(first),soldier,pos(3,5))
  expect(second.orders).toHaveLength(1)
  return round(second)
}
const planned=()=>deployFormation(ready(),caster,center)
describe('修仙對局',()=>{
  it('preserves the seven combat types and classic names',()=>{
    expect(Object.values(classes).map(c=>c[0])).toEqual(['SECT_MASTER','FORMATION_MASTER','BODY_CULTIVATOR','SWORD_CULTIVATOR','ESCAPE_CULTIVATOR','SPELL_CULTIVATOR','WANDERING_CULTIVATOR'])
    for(const t of Object.keys(classes) as PieceType[]){
      expect(unitName('CLASSIC_WAR',t,'red')).toBe(labels[t].red)
      expect(unitName('CULTIVATION',t,'black')).toBe(classes[t][1])
      expect(artName('CULTIVATION',t)).not.toBe(artName('CLASSIC_WAR',t))
    }
    expect(freshMatch().pieces).toEqual(freshMatch('CULTIVATION').pieces)
    expect(freshMatch().pieces).toHaveLength(32)
  })
  it('restricts the four eyes to valid coordinates on one bank',()=>{
    expect(nodes(center)).toEqual([pos(3,5),pos(5,7),pos(3,9),pos(1,7)])
    expect(possibleCenter(pos(1,7))).toBe(false)
    expect(possibleCenter(pos(3,6))).toBe(false)
    expect(possibleCenter(pos(3,2))).toBe(true)
  })
  it('requires cultivation, four living allies and a participating advisor',()=>{
    const m=ready(),classic={...m,rules:'CLASSIC_WAR' as const}
    expect(deployFormation(classic,caster,center)).toBe(classic)
    for(const id of ['red-ADVISOR-5',west,'black-ADVISOR-3']) expect(deployFormation(m,id,center)).toBe(m)
    const incomplete={...m,pieces:m.pieces.map(p=>p.id===west?{...p,alive:false}:p)}
    expect(deployFormation(incomplete,caster,center)).toBe(incomplete)
  })
  it('shares order slots, replaces and cancels before submission',()=>{
    const m=planned(),second=deploySkill(m,caster,{skillId:'IRON_GUARD',targetId:'red-GENERAL-4'})
    expect(second.orders.map(o=>o.type)).toEqual(['SKILL'])
    expect(cancel(m,m.orders[0]!.id).nextAvailableRound).toEqual({})
    const full=deploy(deploy(m,west,pos(1,8)),soldier,pos(2,5))
    expect(full.orders).toHaveLength(3)
    expect(deploy(full,'red-CANNON-7',pos(5,8))).toBe(full)
    const locked=submit(m,'red')
    expect(deployFormation(locked,caster,center)).toBe(locked)
  })
  it('activates in round three of the normal opening and survives idle rounds',()=>{
    const m=round(planned()),f=m.formations[0]!
    expect(f).toMatchObject({status:'ACTIVE',casterId:caster,createdRound:3,centerPosition:center})
    expect(f.participantIds).toHaveLength(4)
    expect(round(m).formations).toEqual(m.formations)
    expect(deployFormation(m,caster,center)).toBe(m)
    expect(freshMatch(m.rules).formations).toEqual([])
  })
  it('moving a node invalidates a locked plan and consumes shared cooldown',()=>{
    const m=round(deploy(planned(),west,pos(1,8)))
    expect(m.formations).toHaveLength(0)
    expect(m.nextAvailableRound[caster]).toBe(6)
    const skill={skillId:'IRON_GUARD' as const,targetId:'red-GENERAL-4'}
    expect(deploySkill(m,caster,skill)).toBe(m)
    expect(deploySkill(round(round(m)),caster,skill).orders).toHaveLength(1)
  })
  it('does not restore a broken formation when the participant returns',()=>{
    const m=round(planned()),broken=round(deploy(m,west,pos(1,8)))
    expect(broken.formations[0]?.status).toBe('BROKEN')
    expect(round(deploy(broken,west,pos(1,7))).formations).toEqual(broken.formations)
    const replacement=m.pieces.map(p=>p.id===west?{...p,id:'substitute'}:p)
    expect(maintain(m.formations,replacement,5)[0]?.status).toBe('BROKEN')
  })
  it('applies only to enemies in the central cross after adding terrain and support',()=>{
    const m=round(planned()),enemy=m.pieces.find(p=>p.id==='black-CHARIOT-0')!
    const inside={...enemy,position:pos(2,7)},outside={...enemy,position:pos(2,6)}
    expect(bindingPenalty(inside,m.formations)).toBe(10)
    expect(bindingPenalty(outside,m.formations)).toBe(0)
    expect(bindingPenalty({...inside,faction:'red'},m.formations)).toBe(0)
    const tile=bonusAt(inside.position)
    expect(effectiveStats(inside,m.formations,10,15)).toEqual({attack:stats.CHARIOT.attack+tile.attack,defense:stats.CHARIOT.defense+tile.defense+5})
  })
  it('activates both factions from one snapshot in either command order',()=>{
    const m=planned()
    m.pieces=m.pieces.map(p=>p.id==='black-CANNON-7'?{...p,position:pos(5,2)}:
      p.id==='black-SOLDIER-2'?{...p,position:pos(3,4)}:p)
    const both=deployFormation(submit(m,'red'),'black-ADVISOR-3',pos(3,2))
    const r=adjudicateOrders(both)
    expect(r.formations.map(f=>[f.faction,f.status])).toEqual([['black','ACTIVE'],['red','ACTIVE']])
    expect(adjudicateOrders({...both,orders:[...both.orders].reverse()})).toEqual(r)
  })
  it('keeps debuff for a lethal hit then breaks without mutating input or depending on order',()=>{
    const m=planned()
    const enemy=m.pieces.find(p=>p.id==='black-CHARIOT-0')!
    m.pieces=m.pieces.map(p=>p.id===enemy.id?{...p,position:pos(2,7)}:p.id===west?{...p,hp:1}:p)
    m.orders.push({type:'ATTACK',id:'black-hit',roundNumber:3,faction:'black',pieceId:enemy.id,targetId:west,from:pos(2,7),to:pos(1,7)})
    const before=structuredClone(m)
    const r=adjudicateOrders(m)
    expect(r.formations[0]).toMatchObject({status:'BROKEN',brokenAfterDamage:true})
    expect(r.resolutionResults.find(x=>x.order.id==='black-hit')?.damage).toBe(35)
    expect(r.pieces.find(p=>p.id===west)?.alive).toBe(false)
    expect(adjudicateOrders({...m,orders:[...m.orders].reverse(),pieces:[...m.pieces]})).toEqual(r)
    expect(m).toEqual(before)
    expect(participants(r.pieces,r.pieces.find(p=>p.id===caster)!,center)).toBeNull()
  })
})
