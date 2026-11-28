import { SkillEffects } from './SkillEffects'
import { CombatLabel } from './CombatLabel'
import { useFrame } from '@react-three/fiber'
import {PieceBatch,type Anchor} from '../cultivation/pieceBatch'
import { useRef,useContext,useLayoutEffect } from 'react'
import type { Group } from 'three'
import type { ReactNode } from 'react'
import { useGameStore,MOVE_MS,ANIMATION_MS } from '../../store/gameStore'
import { toWorld } from '../board'
import { maxHP,type Unit } from './unitStats'

export function CombatEffects({piece,children}:{piece:Unit;children:ReactNode}) {
  const body=useRef<Group>(null), impact=useRef<Group>(null), shot=useRef<Group>(null)
  const batch=useContext(PieceBatch),entry=useRef<Anchor|null>(null)
  useLayoutEffect(()=>{
    if(!body.current || !batch)return
    entry.current={piece,body:body.current,health:piece.hp/maxHP(piece)}
    const remove=batch.register(entry.current)
    return ()=>{remove();entry.current=null}
  },[piece,batch])
  const prior=useRef<Group>(null), current=useRef<Group>(null)
  const m=useGameStore(s=>s.match)
  const barHeight=m.rules==='CULTIVATION'?1.02:.9
  const barScale=m.rules==='CULTIVATION' ? .79 : 1
  const resolving=m.phase==='RESOLVING'
  const hits=resolving ? m.resolutionResults.flatMap(r=>r.hits??[]).filter(h=>h.targetId===piece.id):[]
  const amount=hits.reduce((n,r)=>n+(r.damage??0),0)
  const attack=resolving && m.resolutionResults.find(r=>r.damage && r.order.pieceId===piece.id)?.order
  const target=attack && attack.type!=='MOVE' && m.pieces.find(p=>p.id===attack.targetId)
  const cannon=piece.type==='CANNON'
  const [x,,z]=toWorld(piece.position)
  const [tx,,tz]=target?toWorld(target.position):[x,0,z]
  useFrame(()=>{
    if(!body.current) return
    const t=resolving?Math.max(0,Math.min(1,(performance.now()-useGameStore.getState().animationStart-MOVE_MS)/(ANIMATION_MS-MOVE_MS))):1
    const travel=Math.min(1,t/.45), hit=Math.max(0,(t-.45)/.55)
    const lunge=target && !cannon && t<.5 ? Math.sin(travel*Math.PI)*.18 : 0
    const len=Math.hypot(tx-x,tz-z)||1
    body.current.position.set(lunge*(tx-x)/len,0,lunge*(tz-z)/len)
    body.current.scale.setScalar(piece.alive?1:1-hit)
    if(entry.current)entry.current.health=((amount && t<.45?hits[0]?.previousHP:undefined)??piece.hp)/maxHP(piece)
    if(prior.current) prior.current.visible=t<.45
    if(current.current) current.current.visible=!amount || t>=.45
    if(impact.current) {
      impact.current.visible=t>=.45 && t<.99
      impact.current.position.y=.16+hit*.5
      const flash=impact.current.children[0]
      if(flash) flash.visible=Math.sin(hit*Math.PI*6)>-.25
    }
    if(shot.current) {
      shot.current.visible=t>0 && t<.45
      shot.current.position.set((tx-x)*travel,.48+Math.sin(Math.PI*travel)*.45,(tz-z)*travel)
    }
  },-1)
  return <>
    {resolving && <SkillEffects piece={piece}/>}
    <group ref={body}>{children}
      {!batch && <group position={[0,barHeight,0]} scale={barScale} ref={current}><CombatLabel ratio={piece.hp/maxHP(piece)}/></group>}
      {!batch && amount>0 && <group position={[0,barHeight,0]} scale={barScale} ref={prior}><CombatLabel ratio={(hits[0]?.previousHP??piece.hp)/maxHP(piece)}/></group>}
    </group>
    {target && cannon && <group ref={shot} visible={false}><mesh><sphereGeometry args={[.09,8,6]}/><meshBasicMaterial color="#ffd45a"/></mesh></group>}
    {amount>0 && <group ref={impact} visible={false}><mesh rotation={[-Math.PI/2,0,0]}><ringGeometry args={[.27,.47,16]}/><meshBasicMaterial color="#fff0a8"/></mesh>
      <group position={[0,.98,0]}><CombatLabel text={'−'+amount}/></group></group>}
  </>
}
