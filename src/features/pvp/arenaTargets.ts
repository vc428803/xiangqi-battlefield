import {positions,type Position} from '../../game/board'
import {participants} from '../../game/cultivation/formations'
import {attackError} from '../../game/commands/combat'
import {destinations} from '../../game/commands/movement'
import type {Match} from '../../game/commands/round'
import {skillError,skills} from '../../game/commands/skills'
import type {Unit} from '../../game/commands/unitStats'
import type {Intent} from '../../game/online/turn'

export const squareName=({column,row}:Position)=>String.fromCharCode(65+column)+(row+1)

export function arenaTargets(m:Match,p:Unit|undefined,mode:Intent['kind'],landing:Position|null):Position[]{
  if(!p?.alive)return []
  if(mode==='MOVE')return destinations(m.pieces,p)
  if(mode==='ATTACK')return m.pieces.filter(d=>!attackError(m.pieces,p,d)).map(d=>d.position)
  if((m.nextAvailableRound[p.id]??0)>m.roundNumber)return []
  if(mode==='FORMATION'){
    if(p.type!=='ADVISOR'||m.formations.some(f=>f.faction===p.faction&&f.status==='ACTIVE'))return []
    return positions.filter(pos=>participants(m.pieces,p,pos))
  }
  const skill=skills[p.type]
  if(skill.target==='none')return []
  const eligible=(d:Unit,to:Position)=>!skillError(m.pieces,p,{skillId:skill.id,targetId:d.id},to,true)
  if(skill.target==='charge'&&!landing)return destinations(m.pieces,p).filter(to=>m.pieces.some(d=>eligible(d,to)))
  return m.pieces.filter(d=>eligible(d,landing??p.position)).map(d=>d.position)
}
