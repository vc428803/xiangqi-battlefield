import type { Match, Result } from '../commands/round'
import type { Unit } from '../commands/unitStats'
import type { Faction } from '../pieces'
import type { initialStrategy } from '../terrain/objectives'

type Strategy = ReturnType<typeof initialStrategy>
export function armyStats(pieces:readonly Unit[], side:Faction){
  const alive=pieces.filter(p=>p.alive && p.faction===side)
  return {rounds:0,score:0,moves:0,attacks:0,skills:0,hits:0,dealt:0,taken:0,kills:0,losses:0,
    survivors:alive.length,health:alive.reduce((sum,p)=>sum+p.hp,0),bridges:0}
}
export type Statistics=Record<Faction,ReturnType<typeof armyStats>>
export interface RoundHistory {
  round:number
  results:readonly Result[]
  injuries:{id:string;lost:number;fallen:boolean}[]
  changes:Strategy['changes']
  gain:Strategy['gain']
  score:Strategy['score']
}
export function recordRound(before:Match,pieces:readonly Unit[],results:Result[],strategy:Strategy,
  cooldowns:Match['nextAvailableRound']){
  const round=before.roundNumber
  const old=new Map(before.pieces.map(p=>[p.id,p]))
  const injuries=pieces.flatMap(p=>{
    const previous=old.get(p.id)!
    return previous.hp>p.hp?[{id:p.id,side:p.faction,lost:previous.hp-p.hp,fallen:previous.alive && !p.alive}]:[]
  })
  const entry:RoundHistory={round,results,injuries,changes:strategy.changes.filter(c=>c.round===round),
    gain:{...strategy.gain},score:{...strategy.score}}
  function totals(side:Faction){
    const prior=before.statistics[side],own=results.filter(r=>r.order.faction===side)
    const damage=(friendly:boolean)=>injuries.filter(h=>(h.side===side)===friendly)
    const allies=damage(true),enemies=damage(false)
    const live=armyStats(pieces,side)
    return {...live,rounds:round,score:strategy.score[side],moves:prior.moves+own.filter(r=>r.moved).length,
      attacks:prior.attacks+own.filter(r=>r.order.type==='ATTACK' && r.accepted).length,
      skills:prior.skills+own.filter(r=>r.order.type==='SKILL' && cooldowns[r.order.pieceId]!==before.nextAvailableRound[r.order.pieceId]).length,
      hits:prior.hits+own.reduce((sum,r)=>sum+(r.hits?.length??0),0),
      dealt:prior.dealt+enemies.reduce((sum,h)=>sum+h.lost,0),taken:prior.taken+allies.reduce((sum,h)=>sum+h.lost,0),
      kills:prior.kills+enemies.filter(h=>h.fallen).length,losses:prior.losses+allies.filter(h=>h.fallen).length,
      bridges:strategy.objectives.filter(o=>o.controlStatus===(side==='red'?'RED_CONTROLLED':'BLACK_CONTROLLED')).length}
  }
  return {history:[...before.history,entry],statistics:{red:totals('red'),black:totals('black')}}
}
