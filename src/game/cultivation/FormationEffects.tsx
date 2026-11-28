import {useEffect,useMemo,useRef} from 'react'
import {useFrame} from '@react-three/fiber'
import type {Group,MeshBasicMaterial} from 'three'
import {toWorld,board,positions} from '../board'
import {makeTexture} from '../texture'
import {binding,bindingPenalty,participants,type Formation} from './formations'
import {useGameStore,MOVE_MS,ANIMATION_MS} from '../../store/gameStore'
import {deployFormation} from '../commands/round'

const ignore=()=>null
function Sigil({formation:f}:{formation:Formation}){
  const root=useRef<Group>(null),ink=useRef<MeshBasicMaterial>(null)
  const texture=useMemo(()=>makeTexture(512,512,ctx=>{
    ctx.translate(256,256);ctx.strokeStyle='#fff';ctx.fillStyle='#fff';ctx.lineWidth=3
    for(const r of [101,110,193]){ctx.beginPath();ctx.arc(0,0,r,0,Math.PI*2);ctx.stroke()}
    ctx.beginPath();ctx.moveTo(0,-215);ctx.lineTo(215,0);ctx.lineTo(0,215);ctx.lineTo(-215,0);ctx.closePath();ctx.stroke()
    ctx.textAlign='center';ctx.textBaseline='middle';ctx.font='bold 33px serif'
    for(const glyph of ['玄','青','朱','白']){ctx.fillText(glyph,0,-143);ctx.rotate(Math.PI/2)}
  }),[])
  useEffect(()=>()=>texture.dispose(),[texture])
  const color=f.faction==='red'?'#ffe392':'#86efff'
  const [x,,z]=toWorld(f.centerPosition)
  useFrame(()=>{
    if(!root.current || !ink.current) return
    const {match,animationStart}=useGameStore.getState()
    const t=performance.now()-animationStart
    const resolving=match.phase==='RESOLVING'
    const born=resolving && f.createdRound===match.roundNumber
    const growth=born?Math.min(1,Math.max(0,(t-MOVE_MS)/350)):1
    const breakTime=f.brokenAfterDamage?ANIMATION_MS-520:MOVE_MS
    const fade=f.status==='BROKEN'?Math.max(0,1-Math.max(0,t-breakTime)/500):1
    root.current.scale.setScalar(Math.max(.001,growth*fade))
    ink.current.opacity=.78*fade
  })
  return <group position={[x,.065,z]} ref={root}>
    <mesh rotation={[-Math.PI/2,0,0]} raycast={ignore}><planeGeometry args={[binding.reach*board.spacing*2.38,binding.reach*board.spacing*2.38]}/>
      <meshBasicMaterial ref={ink} map={texture} color={color} transparent depthWrite={false} toneMapped={false}/></mesh>
    {f.nodePositions.map(n=>{const [a,,b]=toWorld(n);return <mesh raycast={ignore} key={a+','+b} position={[a-x,.55,b-z]}>
      <cylinderGeometry args={[.16,.43,1.1,8,1,true]}/><meshBasicMaterial color={color} transparent opacity={.28} depthWrite={false}/></mesh>})}
  </group>
}
export function FormationEffects(){
  const {match:m,mode,selectedUnitId,form,handoff}=useGameStore()
  if(m.rules!=='CULTIVATION') return null
  const caster=m.pieces.find(p=>p.id===selectedUnitId)
  const centers=!handoff && mode==='FORMATION' && caster?.type==='ADVISOR'?positions.filter(c=>
    participants(m.pieces,caster,c) && deployFormation(m,caster.id,c)!==m):[]
  return <>
    {m.formations.filter(f=>f.status==='ACTIVE' || (m.phase==='RESOLVING' && f.brokenRound===m.roundNumber)).map(f=><Sigil key={f.id} formation={f}/>)}
    {centers.map(c=>{const [x,,z]=toWorld(c);return <mesh key={x+','+z} position={[x,.1,z]} rotation={[-Math.PI/2,0,0]}
      onClick={e=>{e.stopPropagation();if(caster)form(caster.id,c)}}><circleGeometry args={[.3,24]}/><meshBasicMaterial color="#adffdb"/></mesh>})}
    {m.pieces.filter(p=>bindingPenalty(p,m.formations)>0).map(p=>{const [x,,z]=toWorld(p.position);return <mesh raycast={ignore} key={p.id} position={[x,.1,z]} rotation={[-Math.PI/2,0,0]}>
      <ringGeometry args={[.43,.51,8]}/><meshBasicMaterial color="#db9bff"/></mesh>})}
  </>
}
