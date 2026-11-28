import {useState} from 'react'
import {positions} from '../board'
import {useGameStore} from '../../store/gameStore'
import {bonusAt} from './strategy'
import {controlNames} from './objectives'

export function ObjectivePanel({inspect}:{inspect:boolean}){
  const s=useGameStore(state=>state.match.strategy)
  const [index,setIndex]=useState(0)
  const tile=bonusAt(positions[index]!)
  return <section className="objective-panel" aria-label="戰略據點">
    <strong>戰略積分 · 紅 {s.score.red} ／ 黑 {s.score.black}</strong>
    <div>{s.objectives.map(o=>o.name+'・'+controlNames[o.controlStatus]).join('　')}</div>
    {s.lastScoredRound>0 && <small>第 {s.lastScoredRound} 回合 · 紅 +{s.gain.red} ／ 黑 +{s.gain.black}</small>}
    {s.changes.length>0 && <details><summary>控制權紀錄</summary>{s.changes.map(c=><div key={c.round+c.name}>第 {c.round} 回合 {c.name} {controlNames[c.from]} → {controlNames[c.to]}</div>)}</details>}
    {inspect && <label>查看地形 <select aria-label="查看地形" value={index} onChange={e=>setIndex(Number(e.target.value))}>
      {positions.map((p,i)=><option key={i} value={i}>{p.column},{p.row} · {bonusAt(p).name}</option>)}</select>
      <small> ATK +{tile.attack} ／ DEF +{tile.defense}</small></label>}
  </section>
}
