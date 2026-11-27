import { inRange } from './movement'
import { damage,maxHP,type Unit } from './unitStats'
import type { Result } from './round'

export function attackError(units:readonly Unit[],a:Unit|undefined,d:Unit|undefined) {
  if(!a?.alive || !d?.alive) return '攻擊者或目標已陣亡或不存在'
  if(a.faction===d.faction) return '不能攻擊友軍'
  return inRange(units,a,d.position,true) ? null : '目標超出射程或攻擊路徑不符'
}

// Revalidate against the same post-movement snapshot for every attacker.
export function combat(units:readonly Unit[],results:Result[]) {
  const hits=new Map<string,number>()
  const resolved=results.map(r=>{
    if(r.error || r.order.type!=='ATTACK') return r
    const order=r.order
    const a=units.find(p=>p.id===order.pieceId), d=units.find(p=>p.id===order.targetId)
    const error=attackError(units,a,d)
    if(error || !a || !d) return {...r,error}
    const amount=damage(a,d)
    hits.set(d.id,(hits.get(d.id)??0)+amount)
    return {...r,damage:amount,previousHP:d.hp}
  })
  const pieces=units.map(p=>{
    if(!hits.has(p.id)) return p
    const hp=Math.max(0,Math.min(maxHP(p),p.hp-(hits.get(p.id)??0)))
    return {...p,hp,alive:hp>0}
  })
  return {pieces,resolutionResults:resolved}
}
