import type {Formation} from '../cultivation/formations'
import { inRange } from './movement'
import { emptyEffects,hitList,skillPlan } from './skillResolution'
import { maxHP,type Unit } from './unitStats'
import type { Result } from './round'

export function attackError(units:readonly Unit[],a:Unit|undefined,d:Unit|undefined) {
  if(!a?.alive || !d?.alive) return '攻擊者或目標已陣亡或不存在'
  if(a.faction===d.faction) return '不能攻擊友軍'
  return inRange(units,a,d.position,true) ? null : '目標超出射程或攻擊路徑不符'
}

// Revalidate against the same post-movement snapshot for every attacker.
export function combat(units:readonly Unit[],results:Result[],formations:readonly Formation[]=[]) {
  const hits=new Map<string,number>()
  const resolved=results.map(r=>({...r}))
  const effects=emptyEffects()
  const attacks=resolved.flatMap(r=>{
    const o=r.order, p=units.find(u=>u.id===o.pieceId)
    if(!p || r.error || o.type==='MOVE' || o.type==='FORMATION') return []
    const target=units.find(u=>u.id===o.targetId)
    if(o.type==='ATTACK') r.error=attackError(units,p,target)
    const plan=o.type==='SKILL'?skillPlan(units,p,r):{recipients:target?[target]:[]}
    if(r.error || !plan) return []
    if(plan.support) {
      for(const d of plan.recipients) effects[plan.support].add(d.id)
      return []
    }
    return [{p,r,plan}]
  })
  for(const {p,r,plan} of attacks) {
    r.hits=hitList(p,plan,effects,formations)
    r.damage=r.hits.reduce((n,h)=>n+h.damage,0)
    for(const h of r.hits) hits.set(h.targetId,(hits.get(h.targetId)??0)+h.damage)
  }
  const pieces=units.map(p=>{
    if(!hits.has(p.id)) return p
    const hp=Math.max(0,Math.min(maxHP(p),p.hp-(hits.get(p.id)??0)))
    return {...p,hp,alive:hp>0}
  })
  return {pieces,resolutionResults:resolved}
}
