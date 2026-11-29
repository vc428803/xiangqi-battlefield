import {isValid,type Position} from '../board'
import type {Faction} from '../pieces'
import {freshMatch,deploy,deployAttack,deploySkill,deployFormation,adjudicateOrders,type Match} from '../commands/round'
import {emptyEffects} from '../commands/skillResolution'
import {skills} from '../commands/skills'
import {recordRound} from '../match/records'
import {decideVictory} from '../match/victory'
import {scoreObjectives} from '../terrain/objectives'

import {advanceChess,type ChessTurn} from './xiangqi'
export {startChess,advanceChess,chessVersion,isChessVersion} from './xiangqi'
export function resolveTurn(t:Turn|ChessTurn,side:Faction,intent:Intent|{kind:'RESIGN'}|null,now:number,limit?:number,duration?:number){
 if('history' in t)return advanceChess(t,side,intent,now,limit,duration)
 if(intent?.kind==='RESIGN')throw Error('本規則版本不支援投降')
 return advance(t,side,intent,now,limit,duration)
}
export const turnDuration=30_000
export type Intent={kind:'MOVE'|'ATTACK'|'SKILL'|'FORMATION';pieceId:string;to?:Position;targetId?:string}
type Effect=keyof ReturnType<typeof emptyEffects>
interface Buff {effect:Effect; recipients:string[]; until:number}
export interface Turn {
  match:Match; side:Faction; actionSequence:number; turnStartedAt:number; turnDeadlineAt:number
  buffs:Buff[]; timeouts:Record<Faction,number>; timeoutLoser:Faction|null
}
export function startTurn(now:number,duration=turnDuration):Turn {
  return {match:{...freshMatch('CULTIVATION'),ruleset_version:'online-turn-v1'},side:'red',actionSequence:0,turnStartedAt:now,
    turnDeadlineAt:now+duration,buffs:[],timeouts:{red:0,black:0},timeoutLoser:null}
}
export function finished(t:Turn){return Boolean(t.match.result||t.timeoutLoser)}
function enqueue(m:Match,i:Intent){
  const p=m.pieces.find(p=>p.id===i.pieceId)
  if(!p|| (i.to!==undefined && (!i.to||!isValid(i.to))))return m
  if(i.kind!=='SKILL' && (i.kind==='ATTACK'?i.to!==undefined:i.targetId!==undefined))return m
  if(i.kind==='SKILL' && (skills[p.type].target==='charge')!==(i.to!==undefined))return m
  if(i.kind==='MOVE' && i.to)return deploy(m,p.id,i.to)
  if(i.kind==='FORMATION' && i.to)return deployFormation(m,p.id,i.to)
  if(i.kind==='ATTACK' && i.targetId)return deployAttack(m,p.id,i.targetId)
  if(i.kind==='SKILL')return deploySkill(m,p.id,{skillId:skills[p.type].id,targetId:i.targetId},i.to)
  return m
}
export function advance(t:Turn,actor:Faction,intent:Intent|null,now:number,timeoutLimit=3,duration=turnDuration):Turn {
  if(t.match.ruleset_version!=='online-turn-v1')throw Error('Unsupported online ruleset')
  if(finished(t)||actor!==t.side)throw Error('目前無法行動')
  if((intent===null)!==(now>=t.turnDeadlineAt))throw Error('行動期限不符')
  const seq=t.actionSequence+1
  const before=t.match
  const queued=intent?enqueue(before,intent):before
  if(intent&&queued.orders.length!==1)throw Error('不合法的行動')
  const effects=emptyEffects()
  for(const b of t.buffs)if(b.until>=seq)for(const id of b.recipients)effects[b.effect].add(id)
  const outcome=adjudicateOrders(queued,effects)
  let buffs=t.buffs.filter(b=>b.until>seq)
  const resolution=outcome.resolutionResults[0]
  if(resolution?.order.type==='SKILL'&&resolution.affected){
    const support:Partial<Record<typeof resolution.order.skillId,Effect>>={
      COMMAND_AURA:'aura',IRON_GUARD:'guard',DEFENSIVE_FORMATION:'formation'}
    const effect=support[resolution.order.skillId]
    if(effect)buffs=[...buffs,{effect,recipients:resolution.affected,until:seq+(effect==='aura'?2:1)}]
  }
  const endRound=actor==='black'
  const scored=scoreObjectives(before.strategy,outcome.pieces,before.roundNumber)
  const strategy=endRound?scored:{...before.strategy,objectives:scored.objectives,gain:{red:0,black:0},changes:scored.changes}
  const {statistics}=recordRound(before,outcome.pieces,outcome.resolutionResults,strategy,outcome.nextAvailableRound)
  statistics.red.rounds=statistics.black.rounds=before.roundNumber-(endRound?0:1)
  const timeouts={...t.timeouts,[actor]:intent?0:t.timeouts[actor]+1}
  const timeoutLoser=timeouts[actor]>=timeoutLimit?actor:null
  const adjudication=decideVictory(outcome.pieces,statistics,before.roundNumber)
  const result=!timeoutLoser&&(endRound||adjudication?.criterion==='general')?adjudication:null
  const side=actor==='red'?'black':'red'
  const match:Match={...before,...outcome,orders:[],statistics,strategy,result,
    roundNumber:before.roundNumber+(endRound&&!result&&!timeoutLoser?1:0),
    phase:result||timeoutLoser?'GAME_OVER':side==='red'?'RED_PLANNING':'BLACK_PLANNING'}
  return {match,side,buffs,timeouts,timeoutLoser,actionSequence:seq,turnStartedAt:now,turnDeadlineAt:now+duration}
}
