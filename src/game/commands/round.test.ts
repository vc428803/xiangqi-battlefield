import { describe,it,expect } from 'vitest'
import type { Piece,PieceType } from '../pieces'
import { movementError } from './movement'
import { freshMatch,deploy,cancel,submit,resolveRound,nextRound,finish,type Match } from './round'

const pos=(column:number,row:number)=>({column,row})
function allowed(type:PieceType,x:number,y:number,a:number,b:number,block?:[number,number],faction:Piece['faction']='red') {
  const piece:Piece={id:'p',type,faction,position:pos(x,y)}
  const pieces=block?[piece,{...piece,id:'q',position:pos(...block)}]:[piece]
  return movementError(pieces,piece,pos(a,b))===null
}
describe('暫定走法',()=>{
  it('九宮與將士',()=>{
    expect(allowed('GENERAL',4,8,4,7)).toBe(true)
    expect(allowed('GENERAL',3,8,2,8)).toBe(false)
    expect(allowed('ADVISOR',4,8,3,7)).toBe(true)
    expect(allowed('ADVISOR',3,7,2,6)).toBe(false)
  })
  it('象眼與河界',()=>{
    expect(allowed('ELEPHANT',2,7,4,5)).toBe(true)
    expect(allowed('ELEPHANT',2,7,4,5,[3,6])).toBe(false)
    expect(allowed('ELEPHANT',4,5,6,3)).toBe(false)
  })
  it.each(['CHARIOT','CANNON'] as const)('%s 空直線',type=>{
    expect(allowed(type,0,0,0,9)).toBe(true)
    expect(allowed(type,0,0,0,9,[0,8])).toBe(false)
    expect(allowed(type,0,0,1,1)).toBe(false)
    expect(allowed(type,0,0,-1,0)).toBe(false)
  })
  it('馬腿與日字',()=>{
    expect(allowed('HORSE',2,5,3,3)).toBe(true)
    expect(allowed('HORSE',2,5,3,3,[2,4])).toBe(false)
    expect(allowed('HORSE',2,5,4,7)).toBe(false)
  })
  it('雙方兵卒方向',()=>{
    expect(allowed('SOLDIER',4,5,4,4)).toBe(true)
    expect(allowed('SOLDIER',4,5,3,5)).toBe(false)
    expect(allowed('SOLDIER',4,4,3,4)).toBe(true)
    expect(allowed('SOLDIER',4,4,4,5)).toBe(false)
    expect(allowed('SOLDIER',4,4,4,5,undefined,'black')).toBe(true)
  })
})
const cannon='red-CANNON-1', black='black-CANNON-1'
const settle=(m:Match)=>submit(m,'black')
it('limits, replaces, cancels and locks orders',()=>{
  let m=freshMatch()
  expect(deploy(m,black,pos(1,4))).toBe(m)
  for(const x of [0,2,4]) m=deploy(m,'red-SOLDIER-'+x,pos(x,5))
  expect(m.orders).toHaveLength(3)
  expect(deploy(m,cannon,pos(1,4))).toBe(m)
  m=cancel(m,m.orders[0]!.id)
  m=deploy(deploy(m,cannon,pos(1,4)),cannon,pos(1,5))
  expect(m.orders).toHaveLength(3)
  expect(m.orders.at(-1)?.to).toEqual(pos(1,5))
  expect(m.pieces).toEqual(freshMatch().pieces)
  m=submit(m,'red')
  expect(resolveRound(m)).toBe(m)
  expect(deploy(m,cannon,pos(1,4))).toBe(m)
  expect(cancel(m,m.orders[0]!.id).orders).toEqual(m.orders)
})
it('settles both armies from one snapshot and starts the next round',()=>{
  const m=deploy(submit(deploy(freshMatch(),cannon,pos(1,5)),'red'),black,pos(1,4))
  const done=settle(m)
  expect(done.resolutionResults.map(r=>r.error)).toEqual([null,null])
  expect(done.pieces.find(p=>p.id===black)?.position).toEqual(pos(1,4))
  expect(done.pieces.find(p=>p.id===cannon)?.position).toEqual(pos(1,5))
  expect(nextRound(done)).toBe(done)
  expect(submit(done,'black')).toBe(done)
  expect(nextRound(finish(done))).toMatchObject({roundNumber:2,orders:[],submittedFactions:[],pieces:done.pieces})
})
it('cancels collisions independent of input order',()=>{
  const m=deploy(submit(deploy(freshMatch(),cannon,pos(1,4)),'red'),black,pos(1,4))
  const result=settle(m)
  expect(result.pieces).toEqual(freshMatch().pieces)
  expect(result.resolutionResults.map(r=>r.error)).toEqual(['目的地碰撞','目的地碰撞'])
  const reverse=settle({...m,orders:[...m.orders].reverse()})
  expect(reverse.resolutionResults).toEqual(result.resolutionResults)
  expect(reverse.pieces).toEqual(result.pieces)
  expect(new Set(result.pieces.map(p=>JSON.stringify(p.position))).size).toBe(32)
})
it('rejects snapshot occupation even if the blocking piece moves away',()=>{
  const m=deploy(submit(deploy(freshMatch(),cannon,pos(1,4)),'red'),black,pos(1,5))
  const orders=m.orders.map(o=>o.pieceId===black?{...o,to:pos(1,7)}:o)
  expect(settle({...m,orders}).resolutionResults.find(r=>r.order.pieceId===black)?.error).toMatch(/佔用/)
})
it('accepts two standby submissions',()=>{
  expect(settle(submit(freshMatch(),'red'))).toMatchObject({phase:'RESOLVING',resolutionResults:[]})
})
