import type { Position } from '../board'
import { movementError,inRange } from './movement'
import type { Unit } from './unitStats'
import type { PieceType } from '../pieces'

export const balance={cooldown:2,auraRadius:2,attackBonus:10,guard:10,defenseBonus:15,pierce:.5,splash:.5,adjacent:1}
export const skills={
  GENERAL:{id:'COMMAND_AURA',name:'三軍號令',target:'none',description:'距離兩點內其他友軍本輪攻擊 +10'},
  ADVISOR:{id:'IRON_GUARD',name:'鐵壁守護',target:'ally',description:'相鄰其他友軍每次受傷 −10，最低為零'},
  ELEPHANT:{id:'HEAVY_STOMP',name:'重裝踐踏',target:'none',description:'以正常攻擊力打擊上下左右敵軍'},
  CHARIOT:{id:'ARMOR_BREAK',name:'破陣突擊',target:'enemy',description:'直線攻擊，目標有效防禦減半取整'},
  HORSE:{id:'CAVALRY_CHARGE',name:'騎兵衝鋒',target:'charge',description:'先跳至空位，再以馬步攻擊指定敵軍'},
  CANNON:{id:'AREA_BOMBARDMENT',name:'範圍轟擊',target:'enemy',description:'隔一子轟擊；主目標四鄰敵軍受半攻擊力濺射'},
  SOLDIER:{id:'DEFENSIVE_FORMATION',name:'列陣防守',target:'none',description:'自身本輪防禦 +15'},
} as const satisfies Record<PieceType,{id:string;name:string;target:string;description:string}>
export type SkillId=(typeof skills)[PieceType]['id']
export interface SkillSpec { skillId:SkillId;targetId?:string }
export const distance=(a:Unit,b:Unit)=>Math.abs(a.position.column-b.position.column)+Math.abs(a.position.row-b.position.row)
export function skillError(units:readonly Unit[],p:Unit,s:SkillSpec,to:Position,planning:boolean) {
  const def=skills[p.type]
  if(!p.alive || def.id!==s.skillId) return '施放者或兵種不符'
  if(def.target==='none') return s.targetId===undefined?null:'此技能無須指定目標'
  const d=units.find(u=>u.id===s.targetId && u.alive)
  if(!d || d.id===p.id) return '目標無效'
  if(def.target==='ally') return d.faction===p.faction && distance(p,d)===balance.adjacent?null:'友軍已離開守護範圍'
  if(d.faction===p.faction) return '需要敵軍目標'
  if(def.target==='charge' && planning) {
    const error=movementError(units,p,to)
    if(error) return error
    const moved={...p,position:to}
    return inRange(units.map(u=>u.id===p.id?moved:u),moved,d.position,true)?null:'衝鋒後無法攻擊目標'
  }
  return inRange(units,p,d.position,true)?null:'目標超出射程或路徑受阻'
}
