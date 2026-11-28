import { OrbitControls } from '@react-three/drei'
import { useThree,useFrame } from '@react-three/fiber'
import { useLayoutEffect,useRef } from 'react'
import type { Group } from 'three'
import { pieceSize, toWorld, width, depth } from './board'
import type { Unit as CombatUnit } from './commands/unitStats'
import { CombatEffects } from './commands/CombatEffects'
import { deployAttack } from './commands/round'
import { OrderMarkers } from './commands/OrderMarkers'
import { PieceModel } from './PieceModel'
import { Surface } from './Surface'
import { Terrain } from './terrain/Terrain'
import { valley } from './terrain/map'
import { MOVE_MS,useGameStore } from '../store/gameStore'

import {Rune,StatusIndicators} from './cultivation/Rune'
import {FormationEffects} from './cultivation/FormationEffects'
import {TerrainOverlay} from './terrain/TerrainOverlay'

function Unit({piece, classic}: {piece: CombatUnit; classic: boolean}) {
  const rules=useGameStore(s=>s.match.rules)
  const selected = useGameStore(s => s.selectedUnitId === piece.id)
  const move=useGameStore(s=>s.match.phase==='RESOLVING' ? s.match.resolutionResults.find(r=>r.moved && r.order.pieceId===piece.id)?.order : undefined)
  const ref=useRef<Group>(null)
  const end=toWorld(piece.position), start=move ? toWorld(move.from) : end
  useFrame(()=>{
    if(!ref.current || !move) return
    const t=Math.min(1,(performance.now()-useGameStore.getState().animationStart)/MOVE_MS)
    const k=t*t*(3-2*t)
    ref.current.position.set(start[0]+(end[0]-start[0])*k,0,start[2]+(end[2]-start[2])*k)
  })
  useLayoutEffect(()=>{
    if(!move) ref.current?.position.set(...toWorld(piece.position))
  },[move,piece.position])
  return <group ref={ref} position={start} onClick={event => {
    event.stopPropagation()
    const s=useGameStore.getState()
    if(!piece.alive) return
    if(s.mode==='ATTACK' && s.selectedUnitId && deployAttack(s.match,s.selectedUnitId,piece.id)!==s.match)
      s.strike(s.selectedUnitId,piece.id)
    else s.selectUnit(piece.id)
  }}>
    <CombatEffects piece={piece}><PieceModel piece={piece} rules={rules} classic={classic}/></CombatEffects>
    {rules==='CULTIVATION' && <StatusIndicators piece={piece} selected={selected}/>}
    {selected && rules==='CULTIVATION' && <Rune kind="select" radius={.50}/>}
    {selected && rules==='CLASSIC_WAR' && <mesh rotation={[-Math.PI/2,0,0]} position={[0,0.018,0]}>
      <ringGeometry args={[pieceSize.radius,pieceSize.ringRadius,48]}/>
      <meshBasicMaterial color="#ffdc63" toneMapped={false}/>
    </mesh>}
  </group>
}

function Camera({reset,valleyMap}: {reset: number; valleyMap:boolean}) {
  const {camera,size} = useThree()
  const distance = valleyMap ? Math.max(valley.depth*1.46,valley.width*1.43*size.height/size.width)
    : Math.max(depth*1.16,width*1.42*size.height/size.width)
  useLayoutEffect(() => {
    camera.position.set(0,distance*0.86,distance*0.52)
    camera.lookAt(0,0,0)
  },[camera,distance,reset])
  return <OrbitControls key={reset} makeDefault enableDamping={false} enablePan={false}
    minDistance={5} maxDistance={distance*2} maxPolarAngle={1.32}/>
}

export function Battlefield({debug,reset,classic,valleyMap,terrainInfo}: {terrainInfo:boolean;debug: boolean; reset: number; classic: boolean; valleyMap:boolean}) {
  const m=useGameStore(s=>s.match)
  const pieces=m.pieces.filter(p=>p.alive || (m.phase==='RESOLVING' && m.resolutionResults.some(r=>r.hits?.some(h=>h.targetId===p.id && h.damage>0))))
  return <>
    {valleyMap && <fog attach="fog" args={['#333d39',52,98]}/>}
    <hemisphereLight args={['#fff2db','#9baf93',1.45]}/>
    <directionalLight position={[-5,11,4]} color="#fff0d4" intensity={2} castShadow
      shadow-camera-left={-10} shadow-camera-right={10} shadow-camera-top={10} shadow-camera-bottom={-10}
      shadow-mapSize={[1024,1024]} shadow-normalBias={.018}/>
    <group onClick={() => useGameStore.getState().clearSelection()}>
      {valleyMap ? <Terrain debug={debug}/> : <Surface debug={debug}/>}
    </group>
    {pieces.map(piece => <Unit key={piece.id} piece={piece} classic={classic}/>)}
    <TerrainOverlay visible={terrainInfo}/>
    <OrderMarkers/><FormationEffects/>
    <Camera reset={reset} valleyMap={valleyMap}/>
  </>
}
