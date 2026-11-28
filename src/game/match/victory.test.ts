import {expect,it} from 'vitest'
import {freshMatch,deployAttack,deploySkill,deploy,submit,finish,nextRound,cancel,resolveRound,type Match} from '../commands/round'
import {enlist} from '../commands/unitStats'
import type {PieceType,Faction} from '../pieces'
import {matchConfig} from './config'

const close=(m:Match)=>submit(submit(m,'red'),'black')
function ranked(round:number,rs:number,bs:number,men=0,hp=0){
  const m=freshMatch()
  return {...m,roundNumber:round,strategy:{...m.strategy,score:{red:rs,black:bs}},
    pieces:m.pieces.map(p=>p.id==='black-SOLDIER-0' && men?{...p,hp:0,alive:false}:
      p.id==='red-SOLDIER-0'?{...p,hp:p.hp+hp}:p)}
}
it.each([
  [1,15,0,0,0,'RED','score'],[1,0,15,0,0,'BLACK','score'],[1,15,16,0,0,'BLACK','score'],
  [1,15,15,1,0,'RED','survivors'],[1,15,15,0,-1,'BLACK','health'],[1,15,15,0,0,'DRAW','equal'],
  [30,0,1,0,0,'BLACK','score'],[30,0,0,1,0,'RED','survivors'],[30,1,1,0,-1,'BLACK','health'],
  [30,0,0,0,0,'DRAW','equal'],
] as const)('round %i scores %i:%i army difference %i HP adjustment %i', (round,r,b,n,h,winner,criterion)=>{
  const done=close(ranked(round,r,b,n,h))
  expect(done.result).toMatchObject({winner,criterion,completedRound:round,reason:round===30?'ROUND_LIMIT':'STRATEGIC_VICTORY'})
  expect(nextRound(finish(done)).phase).toBe('GAME_OVER')
})
function unit(id:string,type:PieceType,faction:Faction,column:number,row:number,hp:number){
  return {...enlist({id,type,faction,position:{column,row}}),hp}
}
it.each([[1,150,'BLACK'],[150,1,'RED'],[1,1,'DRAW']] as const)('red HP %i and black HP %i resolve together',(rh,bh,winner)=>{
  const m=ranked(30,15,0)
  m.pieces=[unit('rg','GENERAL','red',4,8,rh),unit('bg','GENERAL','black',4,1,bh),
    unit('rr','CHARIOT','red',0,1,140),unit('br','CHARIOT','black',0,8,140)]
  const locked=deployAttack(submit(deployAttack(m,'rr','bg'),'red'),'br','rg')
  const snapshot=structuredClone(locked)
  const final=submit(locked,'black')
  expect(final.resolutionResults.filter(r=>r.hits?.length)).toHaveLength(2)
  expect(final.result).toMatchObject({winner,reason:winner==='DRAW'?'MUTUAL_GENERAL_DEFEAT':'GENERAL_DEFEATED'})
  expect(submit({...locked,orders:[...locked.orders].reverse()},'black').result).toEqual(final.result)
  expect(locked).toEqual(snapshot)
  for(const state of [final,finish(final)]){
    expect(deploy(state,'rr',{column:1,row:1})).toBe(state)
    expect(deployAttack(state,'rr','bg')).toBe(state)
    expect(deploySkill(state,'rr',{skillId:'ARMOR_BREAK',targetId:'bg'})).toBe(state)
    expect(cancel(state,state.orders[0]!.id)).toBe(state)
    expect(submit(state,'black')).toBe(state)
    expect(resolveRound(state)).toBe(state)
    expect(nextRound(state)).toBe(state)
  }
})
it('counts focus fire by HP actually lost, records one death and retains published history',()=>{
  const m=freshMatch()
  const pieces=[unit('a','CHARIOT','red',0,1,140),unit('b','CHARIOT','red',2,2,140),unit('c','SOLDIER','black',2,1,3)]
  const plan=deployAttack(deploySkill({...m,pieces},'a',{skillId:'ARMOR_BREAK',targetId:'c'}),'b','c')
  expect(submit(plan,'red').history).toHaveLength(0)
  const done=close(plan)
  expect(done.statistics.red).toMatchObject({hits:2,attacks:1,skills:1,dealt:3,kills:1})
  expect(done.statistics.black).toMatchObject({taken:3,losses:1})
  expect(done.history[0]?.results).toEqual(done.resolutionResults)
  expect(done.history[0]?.injuries).toMatchObject([{id:'c',lost:3,fallen:true}])
  const later=close(nextRound(finish(done)))
  expect(later.statistics.red).toMatchObject({hits:2,skills:1,dealt:3,kills:1})
  expect(later.history).toHaveLength(2)
})
it('finishes round 29 and counts movement and bridge points on the final round',()=>{
  const next=nextRound(finish(close(ranked(matchConfig.roundLimit-1,0,0))))
  expect(next.roundNumber).toBe(30)
  const final=close(deploy(next,'red-CANNON-1',{column:1,row:5}))
  expect(final.result).toMatchObject({winner:'RED',reason:'ROUND_LIMIT',finalScores:{red:1,black:0}})
  expect(final.statistics.red).toMatchObject({rounds:30,moves:1,bridges:1})
})
