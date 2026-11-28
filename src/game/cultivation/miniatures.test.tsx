import {expect,it} from 'vitest'
import {cultivatorModel} from './cultivatorModels'
import {labels,type PieceType} from '../pieces'
import {pieceSize} from '../board'
import {PieceModel} from '../PieceModel'
import {Cultivator} from './CultivatorStudio'
import {ClassicPiece} from '../ClassicPiece'
import {cultivatorStatus} from './status'
import {skillMarkers} from './skillMarkers'
import {freshMatch,deploySkill,submit,nextRound,finish} from '../commands/round'

it('builds fourteen coloured recipes inside one intersection and under the health bar',()=>{
  for(const faction of ['red','black'] as const){
    const shapes=new Set<number>()
    for(const type of Object.keys(labels) as PieceType[]){
      const model=cultivatorModel(type,faction)
      shapes.add(model.body.getAttribute('position').count)
      for(const part of [model.body,model.base,model.ornament]){
        if(!part)continue
        const vertices=part.getAttribute('position')
        expect(part.getAttribute('color').count).toBe(vertices.count)
        let radius=0,height=0,bottom=Infinity
        for(let i=0;i<vertices.count;i++){
          radius=Math.max(radius,Math.hypot(vertices.getX(i),vertices.getZ(i)))
          height=Math.max(height,vertices.getY(i));bottom=Math.min(bottom,vertices.getY(i))
        }
        expect(radius).toBeLessThan(pieceSize.radius)
        expect(bottom).toBeGreaterThanOrEqual(-.0001)
        expect(height+.015).toBeLessThan(1.02)
        part.dispose()
      }
    }
    expect(shapes.size).toBe(7)
  }
})
it('routes all 32 battlefield and portrait appearances to the same sculptor and preserves match data',()=>{
  const match=freshMatch('CULTIVATION'),before=structuredClone(match)
  expect(match.pieces).toHaveLength(32)
  for(const piece of match.pieces){
    expect(PieceModel({piece,rules:match.rules}).type).toBe(Cultivator)
    expect(PieceModel({piece,rules:match.rules,portrait:true}).type).toBe(Cultivator)
    expect(PieceModel({piece,rules:'CLASSIC_WAR'}).type).not.toBe(Cultivator)
    expect(PieceModel({piece,rules:match.rules,classic:true}).type).toBe(ClassicPiece)
  }
  expect(match).toEqual(before)
})
it('does not reveal private skills and only shows public temporary buffs during resolution',()=>{
  const m=freshMatch('CULTIVATION'),general=m.pieces.find(p=>p.id==='red-GENERAL-4')!
  const advisor=m.pieces.find(p=>p.id==='red-ADVISOR-3')!
  const plan=deploySkill(m,general.id,{skillId:'COMMAND_AURA'})
  expect(skillMarkers(plan).has(advisor.id)).toBe(true)
  const locked=submit(plan,'red')
  expect(skillMarkers(locked).size).toBe(0)
  expect(cultivatorStatus(locked,advisor).buffs).toEqual([])
  const resolved=submit(locked,'black')
  expect(cultivatorStatus(resolved,advisor).buffs).toEqual(['聚靈號令'])
  expect(cultivatorStatus(resolved,general).cooldown).toBe(2)
  expect(cultivatorStatus(nextRound(finish(resolved)),advisor).buffs).toEqual([])
  expect(cultivatorStatus(freshMatch('CULTIVATION'),general).cooldown).toBe(0)
})
it('distinguishes caster, participants and trapped enemies only while the formation is active',()=>{
  const m=freshMatch('CULTIVATION'),caster=m.pieces.find(p=>p.id==='red-ADVISOR-3')!,other=m.pieces.find(p=>p.id==='red-CANNON-1')!
  const foe={...m.pieces.find(p=>p.id==='black-CHARIOT-0')!,position:{column:3,row:7}}
  m.formations=[{id:'f',formationType:'FOUR_SYMBOLS_BINDING',faction:'red',casterId:caster.id,centerPosition:foe.position,
    nodePositions:[caster.position,other.position],participantIds:[caster.id,other.id],createdRound:1,status:'ACTIVE'}]
  expect(cultivatorStatus(m,caster).node).toBe('主陣陣眼')
  expect(cultivatorStatus(m,other).node).toBe('陣眼')
  expect(cultivatorStatus(m,foe).bound).toBe(true)
  m.formations[0]!.status='BROKEN'
  expect(cultivatorStatus(m,caster).node).toBe('')
  expect(cultivatorStatus(m,foe).bound).toBe(false)
})
