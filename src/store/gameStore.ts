import { create } from 'zustand'
import { freshMatch,deployFormation,deploy,deployAttack,deploySkill,cancel,submit,finish,nextRound,type Match } from '../game/commands/round'
import type { Position } from '../game/board'
import type { Faction } from '../game/pieces'

export const MOVE_MS=700
export const ANIMATION_MS=2100

import type { SkillSpec } from '../game/commands/skills'

import type {RulesMode} from '../game/cultivation/classes'

type Mode='FORMATION'|'MOVE'|'ATTACK'|'SKILL'
interface GameState {
  match:Match
  mode:Mode
  cast:(id:string,s:SkillSpec,to?:Position)=>void
  setMode:(mode:Mode)=>void
  strike:(id:string,target:string)=>void
  handoff:boolean
  animationStart:number
  plan:(id:string,to:Position)=>void
  revoke:(id:string)=>void
  commitOrders:(f:Faction)=>void
  acceptHandoff:()=>void
  complete:(start:number)=>void
  advance:()=>void
  form:(id:string,to:Position)=>void
  restart:(rules?:RulesMode)=>void
  selectedUnitId: string | null
  selectUnit: (unitId: string) => void
  clearSelection: () => void
}

export const useGameStore = create<GameState>((set) => ({
  match:freshMatch(),handoff:false,animationStart:0,mode:'MOVE',setMode:mode=>set({mode}),
  cast:(id,spec,to)=>set(s=>s.handoff?s:{match:deploySkill(s.match,id,spec,to)}),
  strike:(id,target)=>set(s=>s.handoff?s:{match:deployAttack(s.match,id,target)}),
  plan:(id,to)=>set(s=>s.handoff?s:{match:deploy(s.match,id,to)}),
  revoke:id=>set(s=>s.handoff?s:{match:cancel(s.match,id)}),
  commitOrders:f=>set(s=>{
    if(s.handoff) return s
    const match=submit(s.match,f)
    return match===s.match?s:{match,mode:'MOVE',handoff:f==='red',selectedUnitId:null,
      animationStart:match.phase==='RESOLVING'?performance.now():0}
  }),
  acceptHandoff:()=>set({handoff:false}),
  complete:start=>set(s=>s.match.phase==='RESOLVING' && start===s.animationStart && performance.now()-start>=ANIMATION_MS?{match:finish(s.match)}:s),
  advance:()=>set(s=>({match:nextRound(s.match),selectedUnitId:null})),
  form:(id,to)=>set(s=>s.handoff?s:{match:deployFormation(s.match,id,to)}),
  restart:rules=>set(s=>({mode:'MOVE',match:freshMatch(rules??s.match.rules),handoff:false,selectedUnitId:null,animationStart:0})),
  selectedUnitId: null,
  selectUnit: (unitId) => set({ selectedUnitId: unitId }),
  clearSelection: () => set({ selectedUnitId: null }),
}))

