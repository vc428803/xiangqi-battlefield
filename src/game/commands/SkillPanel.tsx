import {useState} from 'react'
import {useGameStore} from '../../store/gameStore'
import {destinations} from './movement'
import {skills,skillError} from './skills'
import {hitList,emptyEffects,skillPlan} from './skillResolution'
import {labels} from '../pieces'
import type {Unit} from './unitStats'
import type {Result} from './round'

export function SkillPanel({p}:{p:Unit}) {
  const {match:m,cast}=useGameStore()
  const def=skills[p.type]
  const [square,setSquare]=useState(''),[target,setTarget]=useState('')
  const coords=(u:{column:number;row:number})=>[u.column,u.row].join(',')
  const moves=def.target==='charge'?destinations(m.pieces,p):[]
  const to=moves.find(v=>coords(v)===square)
  const needsTarget=def.target!=='none'
  const targets=m.pieces.filter(d=>needsTarget && (def.target!=='charge'||to) &&
    !skillError(m.pieces,p,{skillId:def.id,targetId:d.id},to??p.position,true))
  const d=targets.find(u=>u.id===target)
  const ready=(!needsTarget || !!d) && (def.target!=='charge'||!!to)
  const spec={skillId:def.id,targetId:d?.id}
  const moved=to?{...p,position:to}:p
  const preview:Result={order:{id:'preview',pieceId:p.id,faction:p.faction,from:p.position,to:to??p.position,
    roundNumber:m.roundNumber,type:'SKILL',...spec},error:null}
  const plan=ready?skillPlan(m.pieces.map(u=>u.id===p.id?moved:u),moved,preview):undefined
  return <div className="skill-panel"><strong>{def.name}</strong> · {def.description}
    {def.target==='charge' && <label>衝鋒目的地 <select value={square} onChange={e=>{setSquare(e.target.value);setTarget('')}}>
      <option value="">選擇座標</option>{moves.map(v=><option key={coords(v)}>{coords(v)}</option>)}</select></label>}
    {needsTarget && <label>技能目標 <select value={d?.id??''} onChange={e=>setTarget(e.target.value)}>
      <option value="">選擇棋子</option>{targets.map(u=><option key={u.id} value={u.id}>{labels[u.type][u.faction]} ({coords(u.position)})</option>)}</select></label>}
    {plan && <small>預估：{plan.support?plan.recipients.length+' 名受益':hitList(moved,plan,emptyEffects()).map(h=>labels[m.pieces.find(u=>u.id===h.targetId)!.type][m.pieces.find(u=>u.id===h.targetId)!.faction]+' −'+h.damage).join('、') || '無目標'}</small>}
    <small>依目前盤面估算，同步移動與支援可能改變結果。</small>
    <button disabled={!ready} onClick={()=>cast(p.id,spec,to)}>部署技能</button></div>
}
