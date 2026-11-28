import type {Unit} from '../commands/unitStats'
import {matchConfig} from './config'
import type {Statistics} from './records'

type Winner='RED'|'BLACK'|'DRAW'
type Reason='GENERAL_DEFEATED'|'MUTUAL_GENERAL_DEFEAT'|'STRATEGIC_VICTORY'|'ROUND_LIMIT'
type Criterion='general'|'score'|'survivors'|'health'|'equal'
export interface MatchResult {
  winner:Winner
  reason:Reason
  criterion:Criterion
  completedRound:number
  finalScores:Pair
  survivingUnits:Pair
  remainingHealth:Pair
  statistics:Statistics
}
type Pair={red:number;black:number}
export function decideVictory(pieces:readonly Unit[],statistics:Statistics,round:number):MatchResult|null{
  const pair=(key:'score'|'survivors'|'health')=>({red:statistics.red[key],black:statistics.black[key]})
  const finalScores=pair('score'),survivingUnits=pair('survivors'),remainingHealth=pair('health')
  function result(winner:Winner,reason:Reason,criterion:Criterion):MatchResult{
    return {winner,reason,criterion,completedRound:round,finalScores,survivingUnits,remainingHealth,statistics}
  }
  const fallen=pieces.filter(p=>p.type==='GENERAL' && !p.alive)
  if(fallen.some(p=>p.faction==='red') && fallen.some(p=>p.faction==='black')) return result('DRAW','MUTUAL_GENERAL_DEFEAT','general')
  if(fallen.length) return result(fallen[0]!.faction==='red'?'BLACK':'RED','GENERAL_DEFEATED','general')
  const strategic=Math.max(finalScores.red,finalScores.black)>=matchConfig.scoreTarget
  if(!strategic && round<matchConfig.roundLimit) return null
  const reason=strategic?'STRATEGIC_VICTORY':'ROUND_LIMIT'
  for(const key of ['score','survivors','health'] as const){
    const {red,black}=pair(key)
    if(red!==black) return result(red>black?'RED':'BLACK',reason,key)
  }
  return result('DRAW',reason,'equal')
}
