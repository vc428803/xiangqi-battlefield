import {useMemo,useEffect,useRef} from 'react'
import {useFrame} from '@react-three/fiber'
import type {Group} from 'three'
import {makeTexture} from '../texture'
import {positions,toWorld} from '../board'
import {bonusAt,terrainAt,bridges,river} from './strategy'
import type {Control} from './objectives'
import {useGameStore,ANIMATION_MS} from '../../store/gameStore'

const colors:Record<Control,string>={NEUTRAL:'#d2be8c',RED_CONTROLLED:'#ec584b',BLACK_CONTROLLED:'#34485d',CONTESTED:'#d793ec'}
function overlay(){
  const cell=80
  return makeTexture(9*cell,10*cell,ctx=>{
    ctx.scale(cell,cell)
    for(const p of positions){
      if(terrainAt(p)==='PLAIN') continue
      ctx.fillStyle=bonusAt(p).color
      ctx.globalAlpha=.65
      ctx.fillRect(p.column+.13,p.row+.13,.74,.74)
    }
    ctx.globalAlpha=1
    for(const b of bridges){
      ctx.strokeStyle='#ffdc8b';ctx.lineWidth=.045
      for(const row of [river.north,river.south]) ctx.strokeRect(b.column+.08,row+.08,.84,.84)
      ctx.fillStyle='#dab572';ctx.fillRect(b.column+.42,river.middle+.26,.16,.48)
    }
  })
}
function RegionTiles(){
  const map=useMemo(()=>overlay(),[])
  useEffect(()=>()=>map.dispose(),[map])
  return <mesh rotation={[-Math.PI/2,0,0]} position={[0,.013,0]}><planeGeometry args={[9,10]}/>
    <meshBasicMaterial map={map} transparent depthWrite={false}/></mesh>
}
function Flag({column,status,changed}:{column:number;status:Control;changed:boolean}){
  const ref=useRef<Group>(null)
  useFrame(()=>{
    if(!ref.current) return
    const progress=(performance.now()-useGameStore.getState().animationStart)/ANIMATION_MS
    ref.current.scale.setScalar(changed && progress<1?1+.23*Math.sin(Math.PI*progress)**2:1)
  })
  return <group ref={ref} position={[toWorld({column,row:4})[0]+.36,0,0]}>
    <mesh position={[0,.28,0]}><cylinderGeometry args={[.025,.03,.72,6]}/><meshStandardMaterial color="#705038"/></mesh>
    <mesh position={[.125,.53,0]}><boxGeometry args={[.25,.2,.035]}/><meshBasicMaterial color={colors[status]}/></mesh>
  </group>
}
export function TerrainOverlay({visible}:{visible:boolean}){
  const m=useGameStore(s=>s.match)
  return <group>{visible && <RegionTiles/>}
    {m.strategy.objectives.map(o=><Flag key={o.id} column={o.column} status={o.controlStatus}
      changed={m.phase==='RESOLVING' && m.strategy.changes.some(c=>c.round===m.roundNumber && c.name===o.name)}/>)}</group>
}
