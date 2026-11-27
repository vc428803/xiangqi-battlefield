import { useEffect } from 'react'
import { ANIMATION_MS,useGameStore } from '../../store/gameStore'
import { factionNames,labels } from '../pieces'
import { ORDER_LIMIT,planner } from './round'
import { destinations } from './movement'
import type { Position } from '../board'

const coord=(p:Position)=>`(${p.column}, ${p.row})`
export function CommandPanel({gallery}:{gallery:boolean}) {
  const s=useGameStore(), m=s.match, f=planner(m)
  useEffect(()=>{
    if(m.phase!=='RESOLVING') return
    const timer=window.setTimeout(s.complete,Math.max(0,s.animationStart+ANIMATION_MS-performance.now())+20)
    return ()=>window.clearTimeout(timer)
  },[m.phase,s.complete,s.animationStart])
  if(s.handoff) return <div className="handoff" role="dialog" aria-modal="true">
    <h2>請交給黑方玩家</h2><button autoFocus onClick={s.acceptHandoff}>開始黑方部署</button></div>
  if(gallery) return null
  const own=m.orders.filter(o=>o.faction===f)
  const selected=m.pieces.find(p=>p.id===s.selectedUnitId)
  const name=(id:string)=>{
    const p=m.pieces.find(p=>p.id===id)
    return p ? factionNames[p.faction]+labels[p.type][p.faction] : id
  }
  const canPlan=f && selected?.faction===f && (own.length<ORDER_LIMIT || own.some(o=>o.pieceId===selected.id))
  return <aside className="command-panel" aria-label="作戰指令">
    <strong>第 {m.roundNumber} 回合 · {f ? factionNames[f]+'部署' : m.phase==='RESOLVING'?'同步結算中':'結算完成'}</strong>
    {f ? <>
      <p>剩餘 {ORDER_LIMIT-own.length} 道指令</p>
      {canPlan && selected && <label>目的地 <select value="" onChange={e=>{
        const target=destinations(m.pieces,selected).find(p=>coord(p)===e.target.value)
        if(target) s.plan(selected.id,target)
      }}><option value="">選擇交叉點</option>{destinations(m.pieces,selected).map(p=><option key={coord(p)}>{coord(p)}</option>)}</select></label>}
      {own.map(o=><div key={o.id}>{name(o.pieceId)} {coord(o.from)} → {coord(o.to)} <button onClick={()=>s.revoke(o.id)}>取消</button></div>)}
      <button onClick={()=>s.commitOrders(f)}>提交{factionNames[f]}指令</button>
    </> : <>
      {m.resolutionResults.length===0 && <p>雙方待命</p>}
      {m.resolutionResults.map(({order:o,error})=><div key={o.id}>{name(o.pieceId)} {coord(o.from)} → {coord(o.to)} · {error ?? '移動成功'}</div>)}
      {m.phase==='ROUND_COMPLETE' && <button onClick={s.advance}>下一回合</button>}
    </>}
    <button disabled={m.phase==='RESOLVING'} onClick={()=>{if(window.confirm('重新開始對局並清除目前指令？')) s.restart()}}>重新開局</button>
  </aside>
}
