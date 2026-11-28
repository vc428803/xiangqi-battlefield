import {deployAttack,deploySkill,resolveRound,type Match} from './round'
import type {Position} from '../board'
import type {Unit} from './unitStats'
import type {SkillSpec} from './skills'

export function projectedSupport(m:Match,faction:Unit['faction']){
  const visible=m.orders.filter(o=>o.faction===faction)
  if(!visible.some(o=>o.type==='SKILL')) return []
  return resolveRound({...m,orders:visible,phase:'BLACK_PLANNING',submittedFactions:['red','black']}).resolutionResults
}

// Exclude the other player's sealed orders before any preview calculation.
export function previewOrder(m:Match,p:Unit,target?:string,spec?:SkillSpec,to?:Position){
  const visible={...m,orders:m.orders.filter(o=>o.faction===p.faction)}
  const candidate=spec?deploySkill(visible,p.id,spec,to):deployAttack(visible,p.id,target??'')
  if(candidate===visible) return
  return resolveRound({...candidate,phase:'BLACK_PLANNING',submittedFactions:['red','black']})
    .resolutionResults.find(r=>r.order.pieceId===p.id)
}
