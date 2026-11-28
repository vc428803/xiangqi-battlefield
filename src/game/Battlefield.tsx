import { OrbitControls } from '@react-three/drei'
import { useThree,useFrame } from '@react-three/fiber'
import { useLayoutEffect,useMemo,useRef,useEffect } from 'react'
import { Vector3, type Group } from 'three'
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

import {Lighting} from './realm/Lighting'
import {bridgeLift,realmVisible,type Quality} from './realm/quality'
import {Realm} from './realm/Realm'
import {Rune,StatusIndicators} from './cultivation/Rune'
import {FormationEffects} from './cultivation/FormationEffects'
import {TerrainOverlay} from './terrain/TerrainOverlay'

import {visualPool,VisualPool} from './visualPool'
import {PieceBatch,registry} from './cultivation/pieceBatch'
import {BoardInstances} from './cultivation/BoardInstances'

function choose(id:string){
  const s=useGameStore.getState()
  if(!s.match.pieces.some(p=>p.id===id && p.alive))return
  if(s.mode==='ATTACK' && s.selectedUnitId && deployAttack(s.match,s.selectedUnitId,id)!==s.match)s.strike(s.selectedUnitId,id)
  else s.selectUnit(id)
}
function Unit({piece, classic,realm}: {realm:boolean;piece: CombatUnit; classic: boolean}) {
  const rules=useGameStore(s=>s.match.rules)
  const leading=useGameStore(s=>piece.type==='ADVISOR' && piece.alive && s.match.formations.some(f=>f.status==='ACTIVE' && f.casterId===piece.id))
  const selected = useGameStore(s => s.selectedUnitId === piece.id)
  const move=useGameStore(s=>s.match.phase==='RESOLVING' ? s.match.resolutionResults.find(r=>r.moved && r.order.pieceId===piece.id)?.order : undefined)
  const ref=useRef<Group>(null)
  const end=toWorld(piece.position), start=move ? toWorld(move.from) : end
  useFrame(()=>{
    if(!ref.current || !move) return
    const t=Math.min(1,(performance.now()-useGameStore.getState().animationStart)/MOVE_MS)
    const k=t*t*(3-2*t)
    const x=start[0]+(end[0]-start[0])*k,z=start[2]+(end[2]-start[2])*k
    ref.current.position.set(x,realm?bridgeLift(x,z):0,z)
  },-2)
  useLayoutEffect(()=>{
    if(!move) ref.current?.position.set(...toWorld(piece.position))
  },[move,piece.position])
  return <group ref={ref} position={start} onClick={event => {
    event.stopPropagation()
    choose(piece.id)
  }}>
    <CombatEffects piece={piece}><PieceModel piece={piece} rules={rules} leading={leading} classic={classic}/></CombatEffects>
    {rules==='CULTIVATION' && <StatusIndicators piece={piece} selected={selected}/>}
    {selected && rules==='CULTIVATION' && <Rune kind="select" radius={.50}/>}
    {selected && rules==='CLASSIC_WAR' && <mesh rotation={[-Math.PI/2,0,0]} position={[0,0.018,0]}>
      <ringGeometry args={[pieceSize.radius,pieceSize.ringRadius,48]}/>
      <meshBasicMaterial color="#ffdc63" toneMapped={false}/>
    </mesh>}
  </group>
}

// Fit the eaves and terrace corners into the perspective frustum, including their depth.
function realmCamera(aspect:number, fov:number) {
  const elevation=38*Math.PI/180, sin=Math.sin(elevation), cos=Math.cos(elevation)
  const target=new Vector3(0,.35,.85), tangent=Math.tan(fov*Math.PI/360)
  let distance=0
  for(const z of [-7,7]) for(const y of [0,z<0?2.7:1.8]) {
    const dz=z-target.z, dy=y-target.y, toward=cos*dz+sin*dy
    const up=cos*dy-sin*dz
    distance=Math.max(distance,toward+Math.abs(up)/(tangent*.89),toward+5.15/(tangent*aspect*.93))
  }
  return {target,position:target.clone().add(new Vector3(0,sin*distance,cos*distance))}
}

function Camera({reset,valleyMap,realm}: {reset: number; valleyMap:boolean;realm:boolean}) {
  const {camera,size} = useThree()
  const distance = valleyMap ? Math.max(valley.depth*1.46,valley.width*1.43*size.height/size.width)
    : Math.max(depth*1.16,width*1.42*size.height/size.width)
  useLayoutEffect(() => {
    if(realm){
      const fit=realmCamera(size.width/size.height,48)
      camera.position.copy(fit.position)
      camera.lookAt(fit.target)
    }else {
      camera.position.set(0,distance*0.86,distance*0.52)
      camera.lookAt(0,0,0)
    }
  },[camera,distance,reset,realm,size.height,size.width])
  return <OrbitControls key={reset} autoRotate={realm && import.meta.env.DEV && new URLSearchParams(location.search).get('profile')==='orbit'} autoRotateSpeed={2.6} target={realm?[0,.35,.85]:[0,0,0]} makeDefault enableDamping={false} enablePan={false}
    minDistance={5} maxDistance={distance*2} maxPolarAngle={1.32}/>
}

export function Battlefield({debug,reset,classic,valleyMap,terrainInfo,quality}: {quality:Quality;terrainInfo:boolean;debug: boolean; reset: number; classic: boolean; valleyMap:boolean}) {
  const m=useGameStore(s=>s.match)
  const pool=useMemo(()=>visualPool(),[])
  useEffect(()=>()=>pool.dispose(),[pool])
  const entries=useMemo(()=>registry(),[])
  const batched=m.rules==='CULTIVATION' && !classic
  const realm=realmVisible(m.rules,valleyMap)
  const pieces=m.pieces.filter(p=>p.alive || (m.phase==='RESOLVING' && m.resolutionResults.some(r=>r.hits?.some(h=>h.targetId===p.id && h.damage>0))))
  return <>
    {valleyMap && !realm && <fog attach="fog" args={['#333d39',52,98]}/>}
    <Lighting realm={realm} quality={quality}/>
    <group onClick={() => useGameStore.getState().clearSelection()}>
      {realm?<Realm quality={quality} debug={debug} hints={terrainInfo}/>:valleyMap ? <Terrain debug={debug}/> : <Surface debug={debug}/>}
    </group>
    <VisualPool.Provider value={pool}><PieceBatch.Provider value={batched?entries:null}>
    {pieces.map(piece => <Unit realm={realm} key={piece.id} piece={piece} classic={classic}/>)}
    {batched && <BoardInstances choose={choose}/>}</PieceBatch.Provider>
    <TerrainOverlay visible={terrainInfo && !realm}/>
    <OrderMarkers/><FormationEffects/></VisualPool.Provider>
    <Camera key={String(realm)} reset={reset} valleyMap={valleyMap} realm={realm}/>
  </>
}
