import { useEffect } from 'react'
import { ANIMATION_MS,useGameStore } from '../../store/gameStore'
import { factionNames } from '../pieces'
import { ORDER_LIMIT,planner } from './round'
import { attackError } from './combat'
import { stats,maxHP } from './unitStats'
import { SkillPanel } from './SkillPanel'
import { balance } from './skills'
import {MovePicker} from './MovePicker'
import type { Position } from '../board'

import {bonusAt} from '../terrain/strategy'
import {previewOrder,projectedSupport} from './preview'

import {GameGuide} from '../match/GameGuide'

import {artName,classes,unitName} from '../cultivation/classes'
import {binding,bindingPenalty} from '../cultivation/formations'
import {effectiveStats} from './skillResolution'
import {cultivatorStatus} from '../cultivation/status'
import {FormationPanel} from '../cultivation/FormationPanel'

const coord=(p:Position)=>`(${p.column}, ${p.row})`
export function CommandPanel({gallery}:{gallery:boolean}) {
  const s=useGameStore(), m=s.match, f=planner(m)
  const {complete,animationStart}=s
  useEffect(()=>{
    if(m.phase!=='RESOLVING') return
    const timer=window.setTimeout(()=>complete(animationStart),Math.max(0,animationStart+ANIMATION_MS-performance.now())+20)
    return ()=>window.clearTimeout(timer)
  },[m.phase,complete,animationStart])
  if(s.handoff) return <div className="handoff" role="dialog" aria-modal="true">
    <h2>請交給黑方玩家</h2><button autoFocus onClick={s.acceptHandoff}>開始黑方部署</button><details className="handoff-guide"><summary>遊戲說明</summary><GameGuide/></details></div>
  if(gallery) return null
  const own=m.orders.filter(o=>o.faction===f)
  const selected=m.pieces.find(p=>p.id===s.selectedUnitId)
  const name=(id:string)=>{
    const p=m.pieces.find(p=>p.id===id)
    return p ? factionNames[p.faction]+unitName(m.rules,p.type,p.faction) : id
  }
  const canPlan=f && selected?.faction===f && (own.length<ORDER_LIMIT || own.some(o=>o.pieceId===selected.id))
  const tile=selected && bonusAt(selected.position)
  const effects=selected && f===selected.faction?projectedSupport(m,f).filter(r=>r.affected?.includes(selected.id)).map(r=>r.order):[]
  const skillAtk=effects.some(o=>o.type==='SKILL' && o.skillId==='COMMAND_AURA')?balance.attackBonus:0
  const skillDef=effects.some(o=>o.type==='SKILL' && o.skillId==='DEFENSIVE_FORMATION')?balance.defenseBonus:0
  const estimate=(id:string,target:string)=>previewOrder(m,m.pieces.find(p=>p.id===id)!,target)?.damage??'—'
  const remaining=selected?Math.max(0,(m.nextAvailableRound[selected.id]??0)-m.roundNumber):0
  const skillName=(id:string)=>artName(m.rules,m.pieces.find(p=>p.id===id)!.type)
  const status=selected && m.rules==='CULTIVATION'?cultivatorStatus(m,selected):null
  const effective=selected && effectiveStats(selected,m.formations,skillAtk,skillDef)
  const canForm=selected?.type==='ADVISOR' && m.rules==='CULTIVATION' && !m.formations.some(v=>v.status==='ACTIVE' && v.faction===f)
  return <aside className="command-panel" aria-label="作戰指令">
    <strong>第 {m.roundNumber} 回合 · {f ? factionNames[f]+'部署' : m.phase==='RESOLVING'?'同步結算中':m.phase==='GAME_OVER'?'對局結束':'結算完成'}</strong>
    <div>存活 · 紅 {m.pieces.filter(p=>p.alive && p.faction==='red').length} ／ 黑 {m.pieces.filter(p=>p.alive && p.faction==='black').length}</div>
    {selected && <div>HP {selected.hp}/{maxHP(selected)} · ATK {stats[selected.type].attack} · DEF {stats[selected.type].defense}</div>}
    {selected && m.rules==='CULTIVATION' && <div className="cultivation-art">{classes[selected.type][1]} · {classes[selected.type][3]} {bindingPenalty(selected,m.formations)>0 && '受困 · 攻防 −'+binding.penalty}</div>}
    {m.formations.filter(v=>v.status==='ACTIVE' || v.brokenRound===m.roundNumber).map(v=><div key={v.id}>{factionNames[v.faction]} · {binding.name} {coord(v.centerPosition)} · {v.status==='ACTIVE'?'啟動中':'已破陣'}</div>)}
    {status && <div>{[status.node,status.cooldown?'功法冷卻 '+status.cooldown+' 回合':'',...status.buffs].filter(Boolean).join(' · ')}</div>}
    {selected && tile && effective && <div>{tile.name} · 地形 ATK +{tile.attack} ／ DEF +{tile.defense}<br/>己方預定技能 ATK +{skillAtk} ／ DEF +{skillDef}<br/>預估有效 ATK {effective.attack} ／ DEF {effective.defense}</div>}
    {m.pieces.some(p=>!p.alive) && <details><summary>陣亡紀錄</summary>{m.pieces.filter(p=>!p.alive).map(p=><div key={p.id}>{name(p.id)} {coord(p.position)}</div>)}</details>}
    {f ? <>
      <p>剩餘 {ORDER_LIMIT-own.length} 道指令</p>
      {canPlan && selected && <div><button aria-pressed={s.mode==='MOVE'} onClick={()=>s.setMode('MOVE')}>移動</button>
        <button aria-pressed={s.mode==='ATTACK'} onClick={()=>s.setMode('ATTACK')}>攻擊</button>
        <button disabled={remaining>0} aria-pressed={s.mode==='SKILL'} onClick={()=>s.setMode('SKILL')}>{skillName(selected.id)} · {remaining?'冷卻 '+remaining:'可用'}</button>{canForm && <button disabled={remaining>0} aria-pressed={s.mode==='FORMATION'} onClick={()=>s.setMode('FORMATION')}>布陣</button>}</div>}
      {canPlan && canForm && selected && remaining===0 && s.mode==='FORMATION' && <FormationPanel caster={selected}/>}
      {canPlan && selected && s.mode==='SKILL' && remaining===0 && <SkillPanel key={selected.id} p={selected}/>}
      {selected && !canPlan && <small>{skillName(selected.id)} · {remaining?'冷卻 '+remaining:'可用'}</small>}
      {canPlan && selected && s.mode==='ATTACK' && <label>攻擊目標 <select value="" onChange={e=>s.strike(selected.id,e.target.value)}>
        <option value="">點選敵軍</option>{m.pieces.filter(p=>!attackError(m.pieces,selected,p)).map(p=><option key={p.id} value={p.id}>{name(p.id)} {coord(p.position)} · 預估 {estimate(selected.id,p.id)}</option>)}
      </select><small> 含己方已部署效果，敵方指令與同步移動可能改變結果</small></label>}
      {canPlan && selected && s.mode==='MOVE' && <MovePicker key={selected.id} piece={selected}/>}
      {own.map(o=><div key={o.id}>{name(o.pieceId)} {o.type==='FORMATION'?binding.name:o.type==='MOVE'?'移動':o.type==='ATTACK'?'攻擊 '+name(o.targetId):skillName(o.pieceId)+(o.targetId?' → '+name(o.targetId):'')} {coord(o.from)} → {coord(o.to)} {o.type==='ATTACK' && '預估 '+estimate(o.pieceId,o.targetId)} <button onClick={()=>s.revoke(o.id)}>取消</button></div>)}
      <button onClick={()=>s.commitOrders(f)}>提交{factionNames[f]}指令</button>
    </> : <>
      {m.resolutionResults.length===0 && <p>雙方待命</p>}
      {m.resolutionResults.map(({order:o,error,damage:hit,hits,affected,moved})=><div key={o.id}>{name(o.pieceId)} {coord(o.from)} → {coord(o.to)} · {o.type==='FORMATION'?(error??'四象困靈陣啟動'):o.type==='ATTACK'?name(o.targetId)+' · '+(error??'傷害 '+hit):o.type==='SKILL'?skillName(o.pieceId)+' · '+(error?(moved?'移動成功，':'')+error:(hits?(hits.map(h=>name(h.targetId)+' −'+h.damage).join('、') || '範圍內無敵軍'):(affected?.length??0)+' 名受益')):(error??'移動成功')}</div>)}
      {m.phase==='ROUND_COMPLETE' && <button onClick={s.advance}>下一回合</button>}
    </>}
    <button disabled={m.phase==='RESOLVING'} onClick={()=>{if(m.phase==='GAME_OVER' || window.confirm('重新開始對局並清除目前指令？')) s.restart()}}>重新開局</button>
  </aside>
}
