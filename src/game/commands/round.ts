import type { Position } from '../board'
import { initialPieces,type Faction } from '../pieces'
import { movementError,same } from './movement'

import { balance,skillError,type SkillSpec } from './skills'
import { enlist,type Unit } from './unitStats'
import { attackError,combat } from './combat'

import {initialStrategy,scoreObjectives} from '../terrain/objectives'

export const ORDER_LIMIT=3
export type Phase='RED_PLANNING'|'BLACK_PLANNING'|'RESOLVING'|'ROUND_COMPLETE'
interface BaseOrder {
  id:string; pieceId:string; faction:Faction; from:Position; to:Position; roundNumber:number
}
export interface MoveOrder extends BaseOrder {type:'MOVE'}
export interface AttackOrder extends BaseOrder {type:'ATTACK';targetId:string}
export interface SkillOrder extends BaseOrder,SkillSpec {type:'SKILL'}
export type Order=MoveOrder|AttackOrder|SkillOrder
export interface Hit {targetId:string; damage:number; previousHP:number}
export interface Result { order:Order; error:string|null; moved?:boolean; affected?:string[]; hits?:Hit[]; previousHP?:number; damage?:number }
export interface Match {
  phase:Phase; roundNumber:number; pieces:readonly Unit[]; orders:Order[]
  strategy:ReturnType<typeof initialStrategy>
  nextAvailableRound:Record<string,number>
  submittedFactions:Faction[]; resolutionResults:Result[]
}
export const freshMatch=():Match=>({phase:'RED_PLANNING',roundNumber:1,pieces:initialPieces.map(enlist),
  strategy:initialStrategy(),nextAvailableRound:{},orders:[],submittedFactions:[],resolutionResults:[]})
export const planner=(m:Match):Faction|null=>m.phase==='RED_PLANNING'?'red':m.phase==='BLACK_PLANNING'?'black':null

function validate(m:Match,o:Order) {
  const p=m.pieces.find(p=>p.id===o.pieceId)
  if(!p?.alive || p.faction!==o.faction) return '非己方棋子'
  if(o.roundNumber!==m.roundNumber || !same(p.position,o.from)) return '回合或起點已失效'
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
function queue(m:Match,id:string,to:Position,targetId?:string,spec?:SkillSpec):Match {
  const faction=planner(m), p=m.pieces.find(p=>p.id===id)
  if(!faction || !p || m.submittedFactions.includes(faction)) return m
  const orders=m.orders.filter(o=>o.pieceId!==id)
  const base={id:[m.roundNumber,id].join('/'),pieceId:id,faction,from:p.position,to,roundNumber:m.roundNumber}
  const order:Order=spec?{...base,...spec,type:'SKILL'}:targetId!==undefined?{...base,type:'ATTACK',targetId}:{...base,type:'MOVE'}
  if(validate(m,order) || orders.filter(o=>o.faction===faction).length>=ORDER_LIMIT) return m
  return {...m,orders:[...orders,order]}
}

export function cancel(m:Match,id:string):Match {
  return {...m,orders:m.orders.filter(o=>o.id!==id || o.faction!==planner(m))}
}

export function resolveRound(m:Match):Match {
  if(m.phase!=='BLACK_PLANNING' || !(['red','black'] as const).every(f=>m.submittedFactions.includes(f))) return m
  const results:Result[]=m.orders.slice().sort((a,b)=>a.id.localeCompare(b.id)).map(order=>{
    let error=validate(m,order)
    if(m.orders.filter(o=>o.faction===order.faction).length>ORDER_LIMIT) error='陣營指令超額'
    if(m.orders.filter(o=>o.pieceId===order.pieceId).length>1) error='棋子指令重複'
    return {order,error}
  })
  const nextAvailableRound={...m.nextAvailableRound}
  for(const {order,error} of results) if(!error && order.type==='SKILL')
    nextAvailableRound[order.pieceId]=m.roundNumber+balance.cooldown+1
  const valid=results.filter(r=>!r.error && (r.order.type==='MOVE' || (r.order.type==='SKILL' && r.order.skillId==='CAVALRY_CHARGE')))
  for(const r of valid)
    if(valid.some(other=>other!==r && same(other.order.to,r.order.to))) r.error='目的地碰撞'
  const pieces=m.pieces.map(p=>{
    const move=valid.find(r=>!r.error && r.order.pieceId===p.id)
    if(move) move.moved=true
    return move ? {...p,position:move.order.to} : p
  })
  const outcome=combat(pieces,results)
  return {...m,phase:'RESOLVING',nextAvailableRound,...outcome,strategy:scoreObjectives(m.strategy,outcome.pieces,m.roundNumber)}
}
export function submit(m:Match,faction:Faction):Match {
  if(planner(m)!==faction || m.submittedFactions.includes(faction)) return m
  const locked={...m,submittedFactions:[...m.submittedFactions,faction]}
  return faction==='red'?{...locked,phase:'BLACK_PLANNING'}:resolveRound(locked)
}
export const finish=(m:Match):Match=>m.phase==='RESOLVING'?{...m,phase:'ROUND_COMPLETE'}:m
export const nextRound=(m:Match):Match=>m.phase==='ROUND_COMPLETE'
  ? {...freshMatch(),pieces:m.pieces,strategy:m.strategy,nextAvailableRound:m.nextAvailableRound,roundNumber:m.roundNumber+1}:m
