import {balance,distance,skillError,type SkillId} from './skills'
import {stats,type Unit} from './unitStats'
import type { Result,Hit } from './round'

import {bonusAt} from '../terrain/strategy'

interface Effects { aura:Set<string>; guard:Set<string>; formation:Set<string> }
type Plan={support?:keyof Effects; recipients:Unit[]; splash?:boolean; pierce?:boolean}
type Handler=(units:readonly Unit[],p:Unit,d:Unit|undefined)=>Plan
const single=(d:Unit|undefined)=>d?[d]:[]
const handlers:Record<SkillId,Handler>={
  COMMAND_AURA:(units,p)=>({support:'aura',recipients:units.filter(d=>d.alive && d.faction===p.faction && d.id!==p.id && distance(d,p)<=balance.auraRadius)}),
  IRON_GUARD:(_u,_p,d)=>({support:'guard',recipients:single(d)}),
  DEFENSIVE_FORMATION:(_u,p)=>({support:'formation',recipients:[p]}),
  HEAVY_STOMP:(units,p)=>({recipients:units.filter(d=>d.alive && d.faction!==p.faction && distance(d,p)===balance.adjacent)}),
  ARMOR_BREAK:(_u,_p,d)=>({recipients:single(d),pierce:true}),
  CAVALRY_CHARGE:(_u,_p,d)=>({recipients:single(d)}),
  AREA_BOMBARDMENT:(units,p,d)=>({splash:true,recipients:d?[d,...units.filter(u=>u.alive && u.faction!==p.faction && distance(u,d)===balance.adjacent)]:[]}),
}

export function skillPlan(units:readonly Unit[],p:Unit,r:Result):Plan|undefined {
  const o=r.order
  if(o.type!=='SKILL') return
  r.error=skillError(units,p,o,o.to,false)
  if(r.error) return
  const plan=handlers[o.skillId](units,p,units.find(d=>d.id===o.targetId))
  r.affected=plan.recipients.map(d=>d.id)
  return plan
}
export const emptyEffects=():Effects=>({aura:new Set(),guard:new Set(),formation:new Set()})
export function hitList(p:Unit,plan:Plan,e:Effects):Hit[] {
  const atk=stats[p.type].attack+bonusAt(p.position).attack+(e.aura.has(p.id)?balance.attackBonus:0)
  return plan.recipients.map((d,index)=>{
    const def=stats[d.type].defense+bonusAt(d.position).defense+(e.formation.has(d.id)?balance.defenseBonus:0)
    const base=Math.max(5,Math.floor(atk*(plan.splash && index>0?balance.splash:1))-Math.floor(def*(plan.pierce?balance.pierce:1)))
    return {targetId:d.id,previousHP:d.hp,damage:Math.max(0,base-(e.guard.has(d.id)?balance.guard:0))}
  })
}
