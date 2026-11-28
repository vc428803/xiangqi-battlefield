import {useEffect,useRef,useState} from 'react'
import {useGameStore} from '../../store/gameStore'
import {factionNames} from '../pieces'
import {unitName,artName} from '../cultivation/classes'
import {binding} from '../cultivation/formations'
import {controlNames} from '../terrain/objectives'
import {GameGuide} from './GameGuide'
import type {Match} from '../commands/round'
import type {Statistics} from './records'
import type {MatchResult} from './victory'

const winnerNames={RED:'紅方勝利',BLACK:'黑方勝利',DRAW:'平局'}
const reasons={GENERAL_DEFEATED:'敵方將帥陣亡',MUTUAL_GENERAL_DEFEAT:'雙方將帥同輪陣亡',STRATEGIC_VICTORY:'戰略積分達標',ROUND_LIMIT:'持久戰回合上限'}
const criteria={general:'',score:'累積積分較高',survivors:'存活兵力較多',health:'剩餘總 HP 較高',equal:'積分、兵力及總 HP 均相同'}
const metrics:readonly [keyof Statistics['red'],string][]=[
  ['score','戰略積分'],['survivors','存活兵力'],['health','剩餘總 HP'],['kills','擊敗敵軍'],['losses','己方陣亡'],
  ['moves','成功移動'],['attacks','普通攻擊指令'],['skills','施放技能'],['hits','有效命中'],['dealt','實際造成傷害'],['taken','實際受到傷害'],['bridges','控制橋梁'],
]
function ResultSheet({result,match}:{result:MatchResult;match:Match}){
  return <><p>第 {result.completedRound} 回合 · {reasons[result.reason]} {criteria[result.criterion]}</p>
    <table><thead><tr><th>戰績</th><th>紅方</th><th>黑方</th></tr></thead>
      <tbody>{metrics.map(([key,title])=><tr key={key}><th>{title}</th><td>{result.statistics.red[key]}</td><td>{result.statistics.black[key]}</td></tr>)}</tbody></table>
    <p>{match.strategy.objectives.map(o=>o.name+' · '+controlNames[o.controlStatus]).join(' ／ ')}</p></>
}
function History({match}:{match:Match}){
  const name=(id:string)=>{
    const p=match.pieces.find(p=>p.id===id)
    return p?factionNames[p.faction]+unitName(match.rules,p.type,p.faction)+' ('+id+')':id
  }
  if(!match.history.length) return <p>首回合結算後，雙方指令與戰果會列在這裡。</p>
  return <>{[...match.history].reverse().map((h,i)=><details key={h.round} open={i===0}>
    <summary>第 {h.round} 回合 · 紅 {h.score.red} ／ 黑 {h.score.black}</summary>
    <p>本輪得分 · 紅 +{h.gain.red} ／ 黑 +{h.gain.black}</p>
    {h.results.length===0 && <p>雙方待命</p>}
    {h.results.map(r=>{
      const o=r.order, unit=match.pieces.find(p=>p.id===o.pieceId)!
      const action=o.type==='SKILL'?artName(match.rules,unit.type):o.type==='FORMATION'?binding.name:o.type==='MOVE'?'移動':'攻擊'
      return <p key={o.id}>{name(o.pieceId)} · {action} ({o.from.column},{o.from.row}) → ({o.to.column},{o.to.row})
        {o.type!=='MOVE' && o.targetId && ' · 目標 '+name(o.targetId)}
        {r.moved && ' · 移動成功'} {r.error??(o.type==='MOVE'?'':' · 成功')}
        {r.hits?.map(hit=>' · '+name(hit.targetId)+' 命中 '+hit.damage).join('')}
        {r.affected?.length?' · 作用 '+r.affected.map(name).join('、'):''}</p>
    })}
    {h.injuries.map(d=><p key={d.id}>{name(d.id)} · 實際 HP −{d.lost}{d.fallen?' · 陣亡':''}</p>)}
    {h.changes.map(c=><p key={c.name}>{c.name} · {controlNames[c.from]} → {controlNames[c.to]}</p>)}
  </details>)}</>
}
type View='guide'|'history'|'result'|null
export function MatchDesk({match}:{match:Match}){
  const ended=match.phase==='GAME_OVER'
  const [view,setView]=useState<View>(ended?'result':null)
  const dialog=useRef<HTMLDialogElement>(null)
  useEffect(()=>{
    if(view && !dialog.current?.open) dialog.current?.showModal()
    if(!view && dialog.current?.open) dialog.current.close()
  },[view])
  const title=view==='guide'?'遊戲說明':view==='history'?'戰鬥紀錄':match.result?winnerNames[match.result.winner]:'結算'
  return <><button onClick={()=>setView('guide')}>遊戲說明</button><button onClick={()=>setView('history')}>戰鬥紀錄</button>
    {ended && <button onClick={()=>setView('result')}>對局結算</button>}
    <dialog ref={dialog} aria-labelledby="desk-title" className="match-desk" onCancel={()=>setView(null)}>
      {view && <><header><h2 id="desk-title">{title}</h2><button autoFocus onClick={()=>setView(null)}>關閉</button></header>
        {view==='guide' && <GameGuide/>}{view==='history' && <History match={match}/>}
        {view==='result' && match.result && <ResultSheet match={match} result={match.result}/>}
        {ended && <footer><button onClick={()=>setView(null)}>檢視最終戰場</button>
          {view!=='history' && <button onClick={()=>setView('history')}>檢視戰鬥紀錄</button>}
          {view!=='result' && <button onClick={()=>setView('result')}>對局結算</button>}
          <button onClick={()=>useGameStore.getState().restart()}>開始新對局</button></footer>}</>}
    </dialog></>
}
