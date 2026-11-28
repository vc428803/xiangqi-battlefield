import {board,isValid,type Position} from '../board'
import {same} from '../commands/movement'
import type {Unit} from '../commands/unitStats'
import type {Faction} from '../pieces'

export const binding={id:'FOUR_SYMBOLS_BINDING',name:'四象困靈陣',reach:2,radius:1,penalty:10} as const
export interface Formation {
  id:string; formationType:typeof binding.id; faction:Faction; casterId:string
  centerPosition:Position; nodePositions:Position[]; participantIds:string[]
  createdRound:number; status:'ACTIVE'|'BROKEN'; brokenRound?:number; brokenAfterDamage?:boolean
}
export function nodes({column,row}:Position){
  const d=binding.reach
  return [{column,row:row-d},{column:column+d,row},{column,row:row+d},{column:column-d,row}]
}
export function possibleCenter(center:Position){
  return isValid(center) && nodes(center).every(n=>isValid(n) && (center.row<board.rows/2)===(n.row<board.rows/2))
}
export function participants(units:readonly Unit[],caster:Unit,center:Position){
  if(!caster.alive || caster.type!=='ADVISOR' || !possibleCenter(center)) return null
  const ids=nodes(center).map(n=>units.find(u=>u.alive && u.faction===caster.faction && same(n,u.position))?.id)
  return ids.every((id):id is string=>id!==undefined) && ids.includes(caster.id)?ids:null
}
export function maintain(forms:readonly Formation[],units:readonly Unit[],round:number,afterDamage=false){
  return forms.map(f=>{
    if(f.status==='BROKEN') return f
    const caster=units.find(u=>u.id===f.casterId)
    const ids=caster && participants(units,caster,f.centerPosition)
    return ids && ids.every((id,i)=>id===f.participantIds[i])?f:
      {...f,status:'BROKEN' as const,brokenRound:round,brokenAfterDamage:afterDamage}
  })
}
export function bindingPenalty(unit:Unit,forms:readonly Formation[]){
  return unit.alive && forms.some(f=>f.status==='ACTIVE' && f.faction!==unit.faction &&
    Math.abs(unit.position.column-f.centerPosition.column)+Math.abs(unit.position.row-f.centerPosition.row)<=binding.radius)?binding.penalty:0
}
