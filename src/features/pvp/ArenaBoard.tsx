import {Suspense,useLayoutEffect,useMemo,useRef,type RefObject} from 'react'
import {Canvas,useFrame} from '@react-three/fiber'
import {OrbitControls} from '@react-three/drei'
import {Matrix4,Vector3,type Group} from 'three'
import {Realm} from '../../game/realm/Realm'
import {Lighting} from '../../game/realm/Lighting'
import {bridgeLift} from '../../game/realm/quality'
import {fromWorld,toWorld,type Position} from '../../game/board'
import type {Match} from '../../game/commands/round'
import {maxHP,type Unit} from '../../game/commands/unitStats'
import {PieceBatch,registry,roles} from '../../game/cultivation/pieceBatch'
import {BoardInstances} from '../../game/cultivation/BoardInstances'
import {PaintedActors} from '../../game/cultivation/PaintedActors'
import {classes} from '../../game/cultivation/classes'
import type {Faction} from '../../game/pieces'
import {squareName} from './arenaTargets'

interface Marker {pos:Position;label:string;kind:'piece'|'move'|'attack'|'skill'}
function ProjectMarkers({markers,layer}:{markers:Marker[];layer:RefObject<HTMLDivElement|null>}){
 const point=useMemo(()=>new Vector3(),[])
 const previous=useMemo(()=>new Matrix4(),[])
 const matrix=useMemo(()=>new Matrix4(),[])
 const dirty=useRef(true)
 useLayoutEffect(()=>{dirty.current=true},[markers])
 useFrame(({camera})=>{
  if(!layer.current||layer.current.children.length!==markers.length)return
  matrix.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse)
  if(!dirty.current&&previous.equals(matrix))return
  previous.copy(matrix);dirty.current=false
  markers.forEach(({pos},index)=>{
   const [x,,z]=toWorld(pos)
   point.set(x,bridgeLift(x,z)+.12,z).project(camera)
   const node=layer.current!.children[index] as HTMLButtonElement
   node.style.left=(50+point.x*50)+'%';node.style.top=(50-point.y*50)+'%'
   node.hidden=point.z< -1||point.z>1
  })
 })
 return null
}

function Anchor({unit,entries}:{unit:Unit;entries:ReturnType<typeof registry>}){
 const ref=useRef<Group>(null)
 useLayoutEffect(()=>{
  if(ref.current)return entries.register({piece:unit,body:ref.current,health:unit.hp/maxHP(unit)})
 },[unit,entries])
 const [x,,z]=toWorld(unit.position)
 return <group ref={ref} position={[x,bridgeLift(x,z),z]}/>
}
interface BoardProps {
 match:Match;selected:string;choose:(p:Position)=>void;side:Faction;mine:boolean
 targets:Position[];targetKind:'move'|'attack'|'skill';coordinates:boolean
}
export default function ArenaBoard({match,selected,choose,side,mine,targets,targetKind,coordinates}:BoardProps){
 const entries=useMemo(()=>registry(),[])
 const layer=useRef<HTMLDivElement>(null)
 const markers=useMemo<Marker[]>(()=>{
  if(!mine)return []
  const goals=new Set(targets.map(squareName))
  const allies=match.pieces.filter(p=>p.alive&&p.faction===side&&!goals.has(squareName(p.position)))
  return [...allies.map(p=>({pos:p.position,label:classes[p.type][1],kind:'piece' as const})),
   ...targets.map(pos=>({pos,label:{move:'移動',attack:'攻擊',skill:'功法目標'}[targetKind],kind:targetKind}))]
 },[match.pieces,mine,side,targets,targetKind])
 const pick=(id:string)=>{const unit=match.pieces.find(p=>p.id===id&&p.alive);if(unit)choose(unit.position)}
 return <div className="arena-realm" aria-label="仙域對戰棋盤"><Canvas shadows dpr={[1,1.3]} camera={{position:[0,10,side==='black'?-13:13],fov:48}}>
 <Suspense fallback={null}><Lighting realm quality="standard"/><Realm debug={false} hints quality="standard"/>
 <mesh rotation={[-Math.PI/2,0,0]} position={[0,.025,0]} onClick={e=>{
  if(e.delta>5)return
  const pos=fromWorld(e.point.x,e.point.z);if(pos){e.stopPropagation();choose(pos)}
 }}><planeGeometry args={[9,10]}/><meshBasicMaterial transparent opacity={0} depthWrite={false}/></mesh>
 <PieceBatch.Provider value={entries}>{match.pieces.filter(p=>p.alive).map(p=><Anchor key={p.id} entries={entries} unit={p}/>)}
 {roles.map(role=><PaintedActors key={role} entries={entries} role={role} gallery={false} selected={selected} select={pick}/>)}
 <BoardInstances choose={pick}/></PieceBatch.Provider>
 {match.formations.filter(f=>f.status==='ACTIVE').flatMap(f=>[f.centerPosition,...f.nodePositions].map((pos,i)=>{
  const [x,,z]=toWorld(pos)
  return <mesh key={f.id+i} position={[x,.08,z]} rotation={[-Math.PI/2,0,0]} raycast={()=>null}>
  <ringGeometry args={[.37,.43,32]}/><meshBasicMaterial color={f.faction==='red'?'#edbc6b':'#7fd1dc'}/></mesh>
 }))}<ProjectMarkers markers={markers} layer={layer}/></Suspense><OrbitControls enablePan minDistance={7} maxDistance={23} maxPolarAngle={1.22}/></Canvas>
 <div ref={layer} className={'arena-markers'+(coordinates?' show-squares':'')}>
 {markers.map(({pos,label,kind})=><button key={squareName(pos)} className={'arena-marker '+kind} aria-label={label+' '+squareName(pos)}
  onClick={()=>choose(pos)}>{label} {squareName(pos)}</button>)}</div></div>
}
