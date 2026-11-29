import {expect,it} from 'vitest'
import {advance,startTurn} from '../../game/online/turn'
import {arenaTargets,squareName} from './arenaTargets'

it('offers board targets accepted by the authoritative opening position',()=>{
 const turn=startTurn(0)
 const cannon=turn.match.pieces.find(p=>squareName(p.position)==='B8')!
 for(const kind of ['MOVE','ATTACK','SKILL'] as const){
  const targets=arenaTargets(turn.match,cannon,kind,null)
  expect(targets.map(squareName)).toContain(kind==='MOVE'?'B6':'B1')
  for(const to of targets){
   const target=turn.match.pieces.find(p=>squareName(p.position)===squareName(to))
   const action=kind==='MOVE'?{kind,to,pieceId:cannon.id}:{kind,pieceId:cannon.id,targetId:target!.id}
   expect(advance(turn,'red',action,1).actionSequence).toBe(1)
  }
 }
})

it('never offers a friendly attack or a cooldown skill target',()=>{
 const {match}=startTurn(0)
 const cannon=match.pieces.find(p=>squareName(p.position)==='B8')!
 const friendly=match.pieces.filter(p=>p.faction===cannon.faction).map(p=>squareName(p.position))
 expect(arenaTargets(match,cannon,'ATTACK',null).some(p=>friendly.includes(squareName(p)))).toBe(false)
 expect(arenaTargets({...match,nextAvailableRound:{[cannon.id]:match.roundNumber+1}},cannon,'SKILL',null)).toEqual([])
})
