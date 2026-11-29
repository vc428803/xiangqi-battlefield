import type { Position } from '../board'
import { initialPieces,type Faction } from '../pieces'
import { movementError,same } from './movement'

import { balance,skillError,type SkillSpec } from './skills'
import { enlist,type Unit } from './unitStats'
import { attackError,combat } from './combat'

import {initialStrategy,scoreObjectives} from '../terrain/objectives'

import {matchConfig} from '../match/config'
import {armyStats,recordRound,type Statistics,type RoundHistory} from '../match/records'
import {decideVictory,type MatchResult} from '../match/victory'

import type {RulesMode} from '../cultivation/classes'
import {binding,maintain,nodes,participants,type Formation} from '../cultivation/formations'

export const ORDER_LIMIT=matchConfig.ordersPerSide
export type Phase='RED_PLANNING'|'BLACK_PLANNING'|'RESOLVING'|'ROUND_COMPLETE'|'GAME_OVER'
interface BaseOrder {
  id:string; pieceId:string; faction:Faction; from:Position; to:Position; roundNumber:number
}
export interface MoveOrder extends BaseOrder {type:'MOVE'}
export interface AttackOrder extends BaseOrder {type:'ATTACK';targetId:string}
export interface SkillOrder extends BaseOrder,SkillSpec {type:'SKILL'}
export interface FormationOrder extends BaseOrder {type:'FORMATION';formationType:typeof binding.id;participantIds:string[];targetId?:never}
export type Order=MoveOrder|AttackOrder|SkillOrder|FormationOrder
export interface Hit {targetId:string; damage:number; previousHP:number}
export interface Result { order:Order; error:string|null; accepted?:boolean; moved?:boolean; affected?:string[]; hits?:Hit[]; previousHP?:number; damage?:number }
export interface Match {
  ruleset_version:'offline-sync-v1'|'online-turn-v1'; rules:RulesMode; formations:Formation[]
  phase:Phase; roundNumber:number; pieces:readonly Unit[]; orders:Order[]
  result:MatchResult|null; statistics:Statistics; history:readonly RoundHistory[]
  strategy:ReturnType<typeof initialStrategy>
  nextAvailableRound:Record<string,number>
  submittedFactions:Faction[]; resolutionResults:Result[]
}
export function freshMatch(rules:RulesMode='CLASSIC_WAR'):Match {
  const pieces=initialPieces.map(enlist)
  return {ruleset_version:'offline-sync-v1',rules,formations:[],phase:'RED_PLANNING',roundNumber:1,pieces,result:null,history:[],statistics:{red:armyStats(pieces,'red'),black:armyStats(pieces,'black')},
  strategy:initialStrategy(),nextAvailableRound:{},orders:[],submittedFactions:[],resolutionResults:[]}
}
export const planner=(m:Match):Faction|null=>m.phase==='RED_PLANNING'?'red':m.phase==='BLACK_PLANNING'?'black':null

function validate(m:Match,o:Order) {
  const p=m.pieces.find(p=>p.id===o.pieceId)
  if(!p?.alive || p.faction!==o.faction) return '非己方棋子'
  if(o.roundNumber!==m.roundNumber || !same(p.position,o.from)) return '回合或起點已失效'
  if(o.type==='FORMATION'){
    if(m.rules!=='CULTIVATION' || o.formationType!==binding.id) return '僅修仙模式可布陣'
    if(m.formations.some(f=>f.faction===p.faction && f.status==='ACTIVE')) return '己方已有有效陣法'
    if((m.nextAvailableRound[p.id]??0)>m.roundNumber) return '布陣與功法共用冷卻'
    const ids=participants(m.pieces,p,o.to)
    return ids && ids.length===o.participantIds.length && ids.every((id,i)=>id===o.participantIds[i])?null:'四陣眼條件未齊'
  }
  if(o.type==='SKILL') return (m.nextAvailableRound[p.id]??0)>m.roundNumber?'技能冷卻中':skillError(m.pieces,p,o,o.to,true)
  return o.type==='ATTACK' ? attackError(m.pieces,p,m.pieces.find(d=>d.id===o.targetId)) : movementError(m.pieces,p,o.to)
}

export function deploy(m:Match,id:string,to:Position):Match {
  return queue(m,id,to)
}
export function deployAttack(m:Match,id:string,targetId:string) {
  const d=m.pieces.find(p=>p.id===targetId)
  return d ? queue(m,id,d.position,targetId) : m
}
export function deploySkill(m:Match,id:string,spec:SkillSpec,destination?:Position) {
  const p=m.pieces.find(u=>u.id===id)
  if(!p || (spec.skillId==='CAVALRY_CHARGE' && !destination)) return m
  return queue(m,id,destination??m.pieces.find(u=>u.id===spec.targetId)?.position??p.position,undefined,spec)
}
export function deployFormation(m:Match,id:string,to:Position){
  const caster=m.pieces.find(p=>p.id===id)
  const ids=caster && participants(m.pieces,caster,to)
  if(!ids || m.orders.some(o=>o.type==='FORMATION' && o.faction===caster?.faction && o.pieceId!==id)) return m
  return queue(m,id,to,undefined,undefined,ids)
}
function queue(m:Match,id:string,to:Position,targetId?:string,spec?:SkillSpec,participantIds?:string[]):Match {
  const faction=planner(m), p=m.pieces.find(p=>p.id===id)
  if(!faction || !p || m.submittedFactions.includes(faction)) return m
  const orders=m.orders.filter(o=>o.pieceId!==id)
  const base={id:[m.roundNumber,id].join('/'),pieceId:id,faction,from:p.position,to,roundNumber:m.roundNumber}
  const order:Order=participantIds?{...base,type:'FORMATION',formationType:binding.id,participantIds}:spec?{...base,...spec,type:'SKILL'}:targetId!==undefined?{...base,type:'ATTACK',targetId}:{...base,type:'MOVE'}
  if(validate(m,order) || orders.filter(o=>o.faction===faction).length>=ORDER_LIMIT) return m
  return {...m,orders:[...orders,order]}
}

export function cancel(m:Match,id:string):Match {
  if(!planner(m)) return m
  return {...m,orders:m.orders.filter(o=>o.id!==id || o.faction!==planner(m))}
}

export function adjudicateOrders(m:Match,effects?:Parameters<typeof combat>[3]) {
  const results:Result[]=m.orders.slice().sort((a,b)=>a.id.localeCompare(b.id)).map(order=>{
    let error=validate(m,order)
    if(m.orders.filter(o=>o.faction===order.faction).length>ORDER_LIMIT) error='陣營指令超額'
    if(m.orders.filter(o=>o.pieceId===order.pieceId).length>1) error='棋子指令重複'
    if(order.type==='FORMATION' && m.orders.filter(o=>o.faction===order.faction && o.type==='FORMATION').length>1) error='每方限一座陣法'
    return {order,error,accepted:!error}
  })
  const nextAvailableRound={...m.nextAvailableRound}
  for(const {order,error} of results) if(!error && (order.type==='SKILL' || order.type==='FORMATION'))
    nextAvailableRound[order.pieceId]=m.roundNumber+balance.cooldown+1
  const valid=results.filter(r=>!r.error && (r.order.type==='MOVE' || (r.order.type==='SKILL' && r.order.skillId==='CAVALRY_CHARGE')))
  for(const r of valid)
    if(valid.some(other=>other!==r && same(other.order.to,r.order.to))) r.error='目的地碰撞'
  const pieces=m.pieces.map(p=>{
    const move=valid.find(r=>!r.error && r.order.pieceId===p.id)
    if(move) move.moved=true
    return move ? {...p,position:move.order.to} : p
  })
  const active=maintain(m.formations,pieces,m.roundNumber)
  for(const r of results){
    const o=r.order
    if(r.error || o.type!=='FORMATION') continue
    const ids=participants(pieces,pieces.find(p=>p.id===o.pieceId)!,o.to)
    if(!ids || ids.some((id,i)=>id!==o.participantIds[i])) { r.error='陣眼修士已離位'; continue }
    active.push({id:o.id,formationType:o.formationType,faction:o.faction,casterId:o.pieceId,centerPosition:o.to,
      nodePositions:nodes(o.to),participantIds:ids,createdRound:m.roundNumber,status:'ACTIVE'})
  }
  const outcome=combat(pieces,results,active,effects)
  return {...outcome,formations:maintain(active,outcome.pieces,m.roundNumber,true),nextAvailableRound}
}
export function resolveRound(m:Match):Match {
  if(m.ruleset_version!=='offline-sync-v1' || m.result || m.phase!=='BLACK_PLANNING' || !(['red','black'] as const).every(f=>m.submittedFactions.includes(f))) return m
  const outcome=adjudicateOrders(m)
  const strategy=scoreObjectives(m.strategy,outcome.pieces,m.roundNumber)
  const record=recordRound(m,outcome.pieces,outcome.resolutionResults,strategy,outcome.nextAvailableRound)
  const result=decideVictory(outcome.pieces,record.statistics,m.roundNumber)
  return {...m,phase:'RESOLVING',...outcome,strategy,...record,result}
}
export function submit(m:Match,faction:Faction):Match {
  if(m.ruleset_version!=='offline-sync-v1' || planner(m)!==faction || m.submittedFactions.includes(faction)) return m
  const locked={...m,submittedFactions:[...m.submittedFactions,faction]}
  return faction==='red'?{...locked,phase:'BLACK_PLANNING'}:resolveRound(locked)
}
export const finish=(m:Match):Match=>m.phase==='RESOLVING'?{...m,phase:m.result?'GAME_OVER':'ROUND_COMPLETE'}:m
export const nextRound=(m:Match):Match=>m.phase==='ROUND_COMPLETE'
  ? {...m,phase:'RED_PLANNING',orders:[],submittedFactions:[],resolutionResults:[],roundNumber:m.roundNumber+1}:m
