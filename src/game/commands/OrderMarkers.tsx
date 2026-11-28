import { useGameStore } from '../../store/gameStore'
import { planner,ORDER_LIMIT } from './round'
import { destinations,same } from './movement'
import { attackError } from './combat'
import { toWorld } from '../board'

import {Rune} from '../cultivation/Rune'
import {useContext} from 'react'
import {SkillHintContext} from '../cultivation/SkillHints'
import {skillMarkers} from '../cultivation/skillMarkers'

export function OrderMarkers() {
  const {match:m,handoff,selectedUnitId,plan,mode,strike}=useGameStore()
  const {draft}=useContext(SkillHintContext)
  const f=planner(m)
  if(handoff || !f) return null
  const own=m.orders.filter(o=>o.faction===f)
  const p=m.pieces.find(p=>p.id===selectedUnitId && p.faction===f)
  const available=p && (own.length<ORDER_LIMIT || own.some(o=>o.pieceId===p.id))
  const moves=available && mode==='MOVE' ? destinations(m.pieces,p) : []
  const targets=available && mode==='ATTACK' ? m.pieces.filter(d=>!attackError(m.pieces,p,d)):[]
  const cultivation=m.rules==='CULTIVATION'
  const destination=draft?.match===m && draft.pieceId===p?.id?draft.destination:undefined
  const highlights=skillMarkers(m,available && mode==='SKILL'?p:undefined,destination)
  return <group>
    {m.pieces.filter(u=>highlights.has(u.id)).map(u=><group key={'skill'+u.id} position={toWorld(u.position)}><Rune kind="skill"/></group>)}
    {cultivation && targets.map(u=><group key={'target'+u.id} position={toWorld(u.position)}><Rune kind="attack"/></group>)}
    {cultivation && moves.map(to=><group key={'move'+to.column+','+to.row} position={toWorld(to)}><Rune kind="move" radius={.31}/></group>)}
    {targets.map(d=>{const [x,,z]=toWorld(d.position);return <mesh key={d.id} position={[x,.09,z]} rotation={[-Math.PI/2,0,0]} onClick={e=>{e.stopPropagation();if(p)strike(p.id,d.id)}}>
      <ringGeometry args={[.38,.5,32]}/><meshBasicMaterial color="#ff6556"/></mesh>})}
    {moves.map(to=>{
      const [x,,z]=toWorld(to)
      return <mesh key={[x,z].join()} position={[x,.075,z]} rotation={[-Math.PI/2,0,0]} onClick={e=>{e.stopPropagation(); if(p) plan(p.id,to)}}>
        <circleGeometry args={[.29,32]}/><meshBasicMaterial color="#a2fbe2" transparent opacity={cultivation?.16:.7} depthWrite={false}/>
      </mesh>
    })}
    {own.filter((o,i)=>own.findIndex(a=>same(a.to,o.to))===i).map(o=>{
      const [x,,z]=toWorld(o.to)
      return <mesh key={o.id} position={[x,.08,z]} rotation={[-Math.PI/2,0,0]}>
        <ringGeometry args={[.21,.36,32]}/><meshBasicMaterial color="#ffd454"/>
      </mesh>
    })}
  </group>
}
