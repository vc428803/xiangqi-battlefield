import {matchConfig} from '../match/config'
import {bridges,river} from './strategy'
import type {Unit} from '../commands/unitStats'

export type Control='NEUTRAL'|'RED_CONTROLLED'|'BLACK_CONTROLLED'|'CONTESTED'
export const controlNames:Record<Control,string>={NEUTRAL:'中立',RED_CONTROLLED:'紅方控制',BLACK_CONTROLLED:'黑方控制',CONTESTED:'爭奪中'}
function initialObjectives(){
  return bridges.map(b=>({...b,objectiveType:'BRIDGE' as const,heads:[river.north,river.south].map(row=>({column:b.column,row})),
    controlStatus:'NEUTRAL' as Control,scorePerRound:matchConfig.bridgePoints}))
}
interface Change { round:number;name:string;from:Control;to:Control }
export const initialStrategy=()=>({objectives:initialObjectives(),score:{red:0,black:0},gain:{red:0,black:0},changes:[] as Change[],lastScoredRound:0})
export function scoreObjectives(previous:ReturnType<typeof initialStrategy>,pieces:readonly Unit[],round:number){
  if(round<=previous.lastScoredRound) return previous
  const gain={red:0,black:0},changes=[...previous.changes]
  const objectives=previous.objectives.map(o=>{
    const factions=new Set(pieces.filter(p=>p.alive && o.heads.some(h=>h.column===p.position.column && h.row===p.position.row)).map(p=>p.faction))
    const controlStatus:Control=factions.size===2?'CONTESTED':factions.has('red')?'RED_CONTROLLED':factions.has('black')?'BLACK_CONTROLLED':'NEUTRAL'
    if(controlStatus==='RED_CONTROLLED') gain.red+=o.scorePerRound
    if(controlStatus==='BLACK_CONTROLLED') gain.black+=o.scorePerRound
    if(controlStatus!==o.controlStatus) changes.push({round,name:o.name,from:o.controlStatus,to:controlStatus})
    return {...o,controlStatus}
  })
  return {objectives,gain,changes,lastScoredRound:round,score:{red:previous.score.red+gain.red,black:previous.score.black+gain.black}}
}
