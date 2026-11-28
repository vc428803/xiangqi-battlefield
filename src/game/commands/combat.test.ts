import { it,expect } from 'vitest'
import { attackError } from './combat'
import { stats,enlist,damage,type Unit } from './unitStats'
import { freshMatch,deploy,deployAttack,submit,nextRound,finish } from './round'
import type { PieceType,Faction } from '../pieces'

function unit(id:string,type:PieceType,column:number,row:number,faction:Faction='red'):Unit {
  return enlist({id,type,faction,position:{column,row}})
}
const board=(...pieces:Unit[])=>({...freshMatch(),pieces})
const a=unit('a','CHARIOT',0,0), b=unit('b','CHARIOT',0,4,'black')
const end=(m:ReturnType<typeof freshMatch>)=>submit(m,'black')
it('uses identical faction stats for all seven types',()=>{
  expect(Object.values(stats).map(s=>[s.hp,s.attack,s.defense])).toEqual([
    [150,30,25],[120,20,30],[180,35,35],[140,45,20],[100,40,15],[80,50,10],[80,25,10]])
  for(const p of freshMatch().pieces) expect(p).toMatchObject({alive:true,hp:stats[p.type].hp})
  expect(damage(unit('s','SOLDIER',0,0),unit('e','ELEPHANT',0,1))).toBe(5)
})
it.each<[PieceType,number,number,number,number]>([
 ['GENERAL',4,8,4,7],['ADVISOR',4,8,3,7],['ELEPHANT',2,7,4,5],
 ['CHARIOT',0,0,0,4],['HORSE',0,0,2,1],['SOLDIER',0,6,0,5],
])('%s uses its own attack geometry',(type,x,y,tx,ty)=>{
  const p=unit('a',type,x,y), d=unit('d','HORSE',tx,ty,'black')
  expect(attackError([p,d],p,d)).toBeNull()
  expect(attackError([p,d],p,{...d,position:{column:8,row:9}})).toBeTruthy()
})
it('blocks elephant eyes, horse legs and chariot lines; counts exactly one live cannon screen',()=>{
  for(const [type,x,y,tx,ty,bx,by] of [
    ['ELEPHANT',2,7,4,5,3,6],['HORSE',0,0,2,1,1,0],['CHARIOT',0,0,0,3,0,1]
  ] as const){
    const p=unit('a',type,x,y), d=unit('d','SOLDIER',tx,ty,'black')
    expect(attackError([p,d,unit('q','SOLDIER',bx,by)],p,d)).toBeTruthy()
  }
  const gun={...a,type:'CANNON' as const}, screen=unit('q','SOLDIER',0,1)
  expect(attackError([gun,b],gun,b)).toBeTruthy()
  expect(attackError([gun,b,screen],gun,b)).toBeNull()
  expect(attackError([gun,b,screen,unit('w','HORSE',0,2)],gun,b)).toBeTruthy()
  expect(attackError([gun,b,{...screen,alive:false}],gun,b)).toBeTruthy()
})
it('aggregates focus fire and allows mutual kills on the same snapshot',()=>{
  const flank=unit('f','CHARIOT',4,4)
  const m=board({...a,hp:20},{...b,hp:45},flank)
  const snapshot=structuredClone(m)
  const red=deployAttack(deployAttack(m,'a','b'),'f','b')
  const black=deployAttack(submit(red,'red'),'b','a')
  const done=end(black)
  expect(m).toEqual(snapshot)
  expect(done.pieces.map(p=>[p.hp,p.alive])).toEqual([[0,false],[0,false],[140,true]])
  expect(done.resolutionResults.map(r=>r.damage)).toEqual([25,25,25])
  expect(end({...black,orders:[...black.orders].reverse()}).pieces).toEqual(done.pieces)
  const next=nextRound(finish(done))
  expect(deploy(next,'f',b.position).orders).toHaveLength(1)
  expect(deployAttack(next,'a','b')).toBe(next)
  expect(deployAttack(next,'f','b')).toBe(next)
})
it('revalidates by ID, including target escape, continued range and newly blocked path',()=>{
  const red=submit(deployAttack(board(a,b),'a','b'),'red')
  expect(end(deploy(red,'b',{column:2,row:4})).pieces[1]?.hp).toBe(140)
  expect(end(deploy(red,'b',{column:0,row:1})).pieces[1]?.hp).toBe(115)
  const m=submit(deployAttack(board(a,b,unit('q','CHARIOT',1,2,'black')),'a','b'),'red')
  const blocked=end(deploy(m,'q',{column:0,row:2}))
  expect(blocked.resolutionResults.find(r=>r.order.type==='ATTACK')?.error).toBeTruthy()
  expect(blocked.pieces[1]?.hp).toBe(140)
})
it('shares one order slot per unit and three per faction across both types',()=>{
  const m=board(a,b,unit('q','CHARIOT',1,0),unit('s','CHARIOT',2,0),unit('t','CHARIOT',3,0))
  expect(deployAttack(m,'a','q')).toBe(m)
  expect(deployAttack(m,'a','missing')).toBe(m)
  let orders=deployAttack(deploy(m,'a',{column:0,row:1}),'a','b')
  expect(orders.orders.map(o=>o.type)).toEqual(['ATTACK'])
  orders=deploy(deploy(orders,'q',{column:1,row:1}),'s',{column:2,row:1})
  expect(deploy(orders,'t',{column:3,row:1})).toBe(orders)
  expect(deploy(orders,'a',{column:0,row:1}).orders.every(o=>o.type==='MOVE')).toBe(true)
})
