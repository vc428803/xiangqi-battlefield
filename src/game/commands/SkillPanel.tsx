import {useState,useContext,useEffect} from 'react'
import {useGameStore} from '../../store/gameStore'
import {destinations} from './movement'
import {skills,skillError} from './skills'
import {previewOrder} from './preview'
import {artName,classes,unitName} from '../cultivation/classes'
import type {Unit} from './unitStats'
import {riverMessage} from '../terrain/strategy'

import {SkillHintContext} from '../cultivation/SkillHints'

export function SkillPanel({p}:{p:Unit}) {
  const {match:m,cast}=useGameStore()
  const {setDraft}=useContext(SkillHintContext)
  useEffect(()=>()=>setDraft(null),[setDraft])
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
  const preview=ready?previewOrder(m,p,d?.id,spec,to):undefined
  return <div className="skill-panel"><strong>{artName(m.rules,p.type)}</strong> · {m.rules==='CULTIVATION' && classes[p.type][3]} {def.description}
    {def.target==='charge' && <label>衝鋒目的地 <select value={square} onChange={e=>{const value=e.target.value
        setSquare(value);setTarget('')
        const destination=moves.find(v=>coords(v)===value)
        setDraft(destination && m.rules==='CULTIVATION'?{match:m,pieceId:p.id,destination}:null)}}>
      <option value="">選擇座標</option>{moves.map(v=><option key={coords(v)}>{coords(v)}</option>)}</select></label>}
    {needsTarget && <label>技能目標 <select value={d?.id??''} onChange={e=>setTarget(e.target.value)}>
      <option value="">選擇棋子</option>{targets.map(u=><option key={u.id} value={u.id}>{unitName(m.rules,u.type,u.faction)} ({coords(u.position)})</option>)}</select></label>}
    {def.target==='charge' && <small>{riverMessage}</small>}
    {preview && <small>預估：{preview.error??(preview.hits?preview.hits.map(h=>{
      const unit=m.pieces.find(u=>u.id===h.targetId)!
      return unitName(m.rules,unit.type,unit.faction)+' −'+h.damage
    }).join('、') || '無目標':(preview.affected?.length??0)+' 名受益')}</small>}
    <small>已計地形與己方指令，同步移動與未知敵方指令可能改變結果。</small>
    <button disabled={!ready} onClick={()=>cast(p.id,spec,to)}>部署技能</button></div>
}
