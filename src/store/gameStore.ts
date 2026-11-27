import { create } from 'zustand'
import { freshMatch,deploy,cancel,submit,finish,nextRound,type Match } from '../game/commands/round'
import type { Position } from '../game/board'
import type { Faction } from '../game/pieces'

export const ANIMATION_MS=1000

interface GameState {
  match:Match
  handoff:boolean
  animationStart:number
  plan:(id:string,to:Position)=>void
  revoke:(id:string)=>void
  commitOrders:(f:Faction)=>void
  acceptHandoff:()=>void
  complete:()=>void
  advance:()=>void
  restart:()=>void
  selectedUnitId: string | null
  selectUnit: (unitId: string) => void
  clearSelection: () => void
}

export const useGameStore = create<GameState>((set) => ({
  match:freshMatch(),handoff:false,animationStart:0,
  plan:(id,to)=>set(s=>s.handoff?s:{match:deploy(s.match,id,to)}),
  revoke:id=>set(s=>s.handoff?s:{match:cancel(s.match,id)}),
  commitOrders:f=>set(s=>{
    if(s.handoff) return s
    const match=submit(s.match,f)
    return match===s.match?s:{match,handoff:f==='red',selectedUnitId:null,
      animationStart:match.phase==='RESOLVING'?performance.now():0}
  }),
  acceptHandoff:()=>set({handoff:false}),
  complete:()=>set(s=>performance.now()-s.animationStart>=ANIMATION_MS?{match:finish(s.match)}:s),
  advance:()=>set(s=>({match:nextRound(s.match),selectedUnitId:null})),
  restart:()=>set({match:freshMatch(),handoff:false,selectedUnitId:null,animationStart:0}),
  selectedUnitId: null,
  selectUnit: (unitId) => set({ selectedUnitId: unitId }),
  clearSelection: () => set({ selectedUnitId: null }),
}))

