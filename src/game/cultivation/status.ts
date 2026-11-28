import type {Match} from '../commands/round'
import type {Unit} from '../commands/unitStats'
import {bindingPenalty} from './formations'
import {artName} from './classes'

const supports=new Set(['COMMAND_AURA','IRON_GUARD','DEFENSIVE_FORMATION'])
export function cultivatorStatus(m:Match,p:Unit){
  const formation=m.formations.find(f=>f.status==='ACTIVE' && f.participantIds.includes(p.id))
  const buffs=new Set<string>()
  if(m.phase==='RESOLVING')for(const r of m.resolutionResults){
    if(!r.error && r.order.type==='SKILL' && supports.has(r.order.skillId) && r.affected?.includes(p.id)){
      const caster=m.pieces.find(u=>u.id===r.order.pieceId)
      if(caster)buffs.add(artName(m.rules,caster.type))
    }
  }
  return {node:formation?.casterId===p.id?'主陣陣眼':formation?'陣眼':'',bound:bindingPenalty(p,m.formations)>0,
    cooldown:Math.max(0,(m.nextAvailableRound[p.id]??0)-m.roundNumber-(m.phase.endsWith('_PLANNING')?0:1)),buffs:[...buffs]}
}
