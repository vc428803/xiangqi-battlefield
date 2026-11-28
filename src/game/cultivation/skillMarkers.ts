import {skills,skillError} from '../commands/skills'
import {previewOrder,projectedSupport} from '../commands/preview'
import {planner,type Match} from '../commands/round'
import type {Unit} from '../commands/unitStats'
import type {Position} from '../board'

export function skillMarkers(m:Match,selected?:Unit,destination?:Position){
  const ids=new Set<string>(),side=planner(m)
  if(!side || m.rules!=='CULTIVATION')return ids
  for(const r of projectedSupport(m,side)){
    if(r.order.type==='SKILL' && !r.error)for(const id of r.affected??[])ids.add(id)
  }
  if(!selected || selected.faction!==side || (m.nextAvailableRound[selected.id]??0)>m.roundNumber)return ids
  const def=skills[selected.type],spec={skillId:def.id}
  if(def.target==='none'){
    for(const id of previewOrder(m,selected,undefined,spec)?.affected??[])ids.add(id)
  }else if(def.target!=='charge' || destination){
    for(const d of m.pieces)if(!skillError(m.pieces,selected,{...spec,targetId:d.id},destination??selected.position,true))ids.add(d.id)
  }
  return ids
}
