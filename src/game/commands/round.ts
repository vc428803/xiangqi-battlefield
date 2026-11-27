import type { Position } from '../board'
import { initialPieces,type Faction } from '../pieces'
import { movementError,same } from './movement'

import { enlist,type Unit } from './unitStats'
import { attackError,combat } from './combat'

export const ORDER_LIMIT=3
export type Phase='RED_PLANNING'|'BLACK_PLANNING'|'RESOLVING'|'ROUND_COMPLETE'
interface BaseOrder {
  id:string; pieceId:string; faction:Faction; from:Position; to:Position; roundNumber:number
}
export interface MoveOrder extends BaseOrder {type:'MOVE'}
export interface AttackOrder extends BaseOrder {type:'ATTACK';targetId:string}
export type Order=MoveOrder|AttackOrder
export interface Result { order:Order; error:string|null; previousHP?:number; damage?:number }
export interface Match {
  phase:Phase; roundNumber:number; pieces:readonly Unit[]; orders:Order[]
  submittedFactions:Faction[]; resolutionResults:Result[]
}
export const freshMatch=():Match=>({phase:'RED_PLANNING',roundNumber:1,pieces:initialPieces.map(enlist),
  orders:[],submittedFactions:[],resolutionResults:[]})
export const planner=(m:Match):Faction|null=>m.phase==='RED_PLANNING'?'red':m.phase==='BLACK_PLANNING'?'black':null

function validate(m:Match,o:Order) {
  const p=m.pieces.find(p=>p.id===o.pieceId)
  if(!p?.alive || p.faction!==o.faction) return '非己方棋子'
  if(o.roundNumber!==m.roundNumber || !same(p.position,o.from)) return '回合或起點已失效'
  return o.type==='ATTACK' ? attackError(m.pieces,p,m.pieces.find(d=>d.id===o.targetId)) : movementError(m.pieces,p,o.to)
}

export function deploy(m:Match,id:string,to:Position):Match {
  return queue(m,id,to)
}
export function deployAttack(m:Match,id:string,targetId:string) {
  const d=m.pieces.find(p=>p.id===targetId)
  return d ? queue(m,id,d.position,targetId) : m
}
function queue(m:Match,id:string,to:Position,targetId?:string):Match {
  const faction=planner(m), p=m.pieces.find(p=>p.id===id)
  if(!faction || !p || m.submittedFactions.includes(faction)) return m
  const orders=m.orders.filter(o=>o.pieceId!==id)
  const base={id:[m.roundNumber,id].join('/'),pieceId:id,faction,from:p.position,to,roundNumber:m.roundNumber}
  const order:Order=targetId!==undefined?{...base,type:'ATTACK',targetId}:{...base,type:'MOVE'}
  if(validate(m,order) || orders.filter(o=>o.faction===faction).length>=ORDER_LIMIT) return m
  return {...m,orders:[...orders,order]}
}

export function cancel(m:Match,id:string):Match {
  return {...m,orders:m.orders.filter(o=>o.id!==id || o.faction!==planner(m))}
}

export function resolveRound(m:Match):Match {
  if(m.phase!=='BLACK_PLANNING' || !(['red','black'] as const).every(f=>m.submittedFactions.includes(f))) return m
  const results=m.orders.slice().sort((a,b)=>a.id.localeCompare(b.id)).map(order=>{
    let error=validate(m,order)
    if(m.orders.filter(o=>o.faction===order.faction).length>ORDER_LIMIT) error='陣營指令超額'
    if(m.orders.filter(o=>o.pieceId===order.pieceId).length>1) error='棋子指令重複'
    return {order,error}
  })
  const valid=results.filter(r=>!r.error && r.order.type==='MOVE')
  for(const r of valid)
    if(valid.some(other=>other!==r && same(other.order.to,r.order.to))) r.error='目的地碰撞'
  const pieces=m.pieces.map(p=>{
    const move=valid.find(r=>!r.error && r.order.pieceId===p.id)
    return move ? {...p,position:move.order.to} : p
  })
  return {...m,phase:'RESOLVING',...combat(pieces,results)}
}
export function submit(m:Match,faction:Faction):Match {
  if(planner(m)!==faction || m.submittedFactions.includes(faction)) return m
  const locked={...m,submittedFactions:[...m.submittedFactions,faction]}
  return faction==='red'?{...locked,phase:'BLACK_PLANNING'}:resolveRound(locked)
}
export const finish=(m:Match):Match=>m.phase==='RESOLVING'?{...m,phase:'ROUND_COMPLETE'}:m
export const nextRound=(m:Match):Match=>m.phase==='ROUND_COMPLETE'
  ? {...freshMatch(),pieces:m.pieces,roundNumber:m.roundNumber+1}:m
