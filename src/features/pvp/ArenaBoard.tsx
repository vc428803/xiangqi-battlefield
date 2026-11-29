import {Suspense,useLayoutEffect,useMemo,useRef,type RefObject} from 'react'
import {Canvas,useFrame,useThree} from '@react-three/fiber'
import {OrbitControls} from '@react-three/drei'
import {Matrix4,PerspectiveCamera,Vector3,type Group} from 'three'
import {boardDistance} from './arenaFraming'
import {Realm} from '../../game/realm/Realm'
import {Lighting} from '../../game/realm/Lighting'
import {bridgeLift} from '../../game/realm/quality'
import {fromWorld,toWorld,type Position} from '../../game/board'
import {CaptureEffect} from './CaptureEffect'
import {Cultivator,CultivatorStudio} from '../../game/cultivation/CultivatorStudio'
import {DetailProvider} from '../../game/assets/DetailProvider'
import type {Match} from '../../game/commands/round'
import {maxHP,type Unit} from '../../game/commands/unitStats'
import {PieceBatch,registry,roles} from '../../game/cultivation/pieceBatch'
import {BoardInstances} from '../../game/cultivation/BoardInstances'
import {PaintedActors} from '../../game/cultivation/PaintedActors'
import {classes} from '../../game/cultivation/classes'
import type {ChessTurn} from '../../game/online/xiangqi'
import type {Piece,Faction} from '../../game/pieces'
import {squareName} from './arenaTargets'

interface Marker {pos:Position;label:string;kind:'piece'|'move'|'attack'|'skill'}
function BoardCamera({side}:{side:Faction}){
 const {camera,size}=useThree()
 useLayoutEffect(()=>{
  if(!(camera instanceof PerspectiveCamera)||!size.width||!size.height)return
  const pitch=Math.PI*.29,distance=boardDistance(size.width/size.height,camera.fov,pitch)
  camera.position.set(0,.45+Math.sin(pitch)*distance,(side==='red'?1:-1)*Math.cos(pitch)*distance)
  camera.lookAt(0,.45,0)
  camera.updateMatrixWorld()
 },[camera,size.width,size.height,side])
 return <OrbitControls target={[0,.45,0]} enablePan minDistance={5} maxDistance={55} maxPolarAngle={1.22}/>
}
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

function Anchor({unit,entries,move,choose,selected}:{unit:Piece;choose?:(p:Position)=>void;selected:boolean;move?:ChessTurn['lastMove'];entries:ReturnType<typeof registry>}){
 const ref=useRef<Group>(null)
 const elapsed=useRef(1)
 useLayoutEffect(()=>{elapsed.current=move?0:1},[move])
 useFrame((_,delta)=>{
  if(!ref.current||!move||elapsed.current>=1)return
  elapsed.current=Math.min(1,elapsed.current+delta*1.45)
  const f=move.capture?Math.max(0,(elapsed.current-.41)/.59):elapsed.current
  const [a,,b]=toWorld(move.from),[c,,d]=toWorld(unit.position),x=a+(c-a)*f,z=b+(d-b)*f
  ref.current.position.set(x,bridgeLift(x,z)+Math.sin(f*Math.PI)*.12,z)
 })
 useLayoutEffect(()=>{
  if(ref.current)return entries.register({piece:unit,body:ref.current,health:'hp' in unit?(unit as Unit).hp/maxHP(unit):1})
 },[unit,entries])
 const [x,,z]=toWorld(unit.position)
 return <group ref={ref} position={[x,bridgeLift(x,z),z]} onClick={e=>{if(choose&&e.delta<=5){e.stopPropagation();choose(unit.position)}}}>{choose&&<Cultivator piece={unit}/>} {selected&&<mesh rotation={[-Math.PI/2,0,0]} position-y={.1}><ringGeometry args={[.35,.39,40]}/><meshBasicMaterial color="#ffdb86"/></mesh>}</group>
}
interface BoardProps {
 match:Match|ChessTurn['match'];move?:ChessTurn['lastMove'];selected:string;choose:(p:Position)=>void;side:Faction;actingSide?:Faction;mine:boolean
 targets:Position[];targetKind:'move'|'attack'|'skill';coordinates:boolean
}
export default function ArenaBoard({match,move,selected,choose:onChoose,side,actingSide=side,mine,targets,targetKind,coordinates}:BoardProps){
 const pointers=useRef(new Map<number,{x:number;y:number}>()),gesture=useRef(false)
 const choose=(p:Position)=>{if(!gesture.current)onChoose(p)}
 const entries=useMemo(()=>registry(),[])
 const layer=useRef<HTMLDivElement>(null)
 const markers=useMemo<Marker[]>(()=>{
  if(!mine)return []
  const goals=new Set(targets.map(squareName))
  const allies=match.pieces.filter(p=>(!("alive" in p)||p.alive)&&p.faction===actingSide&&!goals.has(squareName(p.position)))
  return [...allies.map(p=>({pos:p.position,label:classes[p.type][1],kind:'piece' as const})),
   ...targets.map(pos=>{
    const capture=!('formations' in match)&&match.pieces.some(p=>squareName(p.position)===squareName(pos))
    return {pos,label:capture?'吃子':{move:'移動',attack:'攻擊',skill:'功法目標'}[targetKind],kind:capture?'attack' as const:targetKind}
   })]
 },[match,mine,actingSide,targets,targetKind])
 const pick=(id:string)=>{const unit=match.pieces.find(p=>p.id===id&&(!('alive' in p)||p.alive));if(unit)choose(unit.position)}
 return <div className="arena-realm" aria-label="仙域對戰棋盤"
 onPointerDownCapture={e=>{
  gesture.current=pointers.current.size>0
  pointers.current.set(e.pointerId,{x:e.clientX,y:e.clientY})
 }} onPointerMoveCapture={e=>{
  const down=pointers.current.get(e.pointerId)
  if(down&&Math.hypot(e.clientX-down.x,e.clientY-down.y)>6)gesture.current=true
 }} onPointerUpCapture={e=>pointers.current.delete(e.pointerId)}
 onPointerCancelCapture={e=>{pointers.current.delete(e.pointerId);gesture.current=true}}
 onLostPointerCapture={e=>pointers.current.delete(e.pointerId)}>
 <Canvas shadows dpr={[1,1.3]} camera={{position:[0,10,side==='black'?-13:13],fov:48}}>
 <Suspense fallback={null}><Lighting realm quality="standard"/><Realm debug={false} hints quality="standard"/>
 <mesh rotation={[-Math.PI/2,0,0]} position={[0,.025,0]} onClick={e=>{
  if(e.delta>5)return
  const pos=fromWorld(e.point.x,e.point.z);if(pos){e.stopPropagation();choose(pos)}
 }}><planeGeometry args={[9,10]}/><meshBasicMaterial transparent opacity={0} depthWrite={false}/></mesh>
 <DetailProvider settings={{quality:'standard',master:true,gate:true}} gallery={false}><CultivatorStudio idle><PieceBatch.Provider value={entries}>{match.pieces.filter(p=>!('alive' in p)||p.alive).map(p=><Anchor key={p.id} entries={entries} selected={selected===p.id} choose={'formations' in match?undefined:choose} unit={p} move={p.id===move?.id?move:undefined}/>)}
 {'formations' in match&&roles.map(role=><PaintedActors key={role} entries={entries} role={role} gallery={false} selected={selected} select={pick}/>)}
 {move?.capture&&<CaptureEffect key={move.id+move.capture} move={move}/>}<BoardInstances health={'formations' in match} choose={pick}/></PieceBatch.Provider></CultivatorStudio></DetailProvider>
 {('formations' in match?match.formations:[]).filter(f=>f.status==='ACTIVE').flatMap(f=>[f.centerPosition,...f.nodePositions].map((pos,i)=>{
  const [x,,z]=toWorld(pos)
  return <mesh key={f.id+i} position={[x,.08,z]} rotation={[-Math.PI/2,0,0]} raycast={()=>null}>
  <ringGeometry args={[.37,.43,32]}/><meshBasicMaterial color={f.faction==='red'?'#edbc6b':'#7fd1dc'}/></mesh>
 }))}<ProjectMarkers markers={markers} layer={layer}/></Suspense><BoardCamera side={side}/></Canvas>
 <div ref={layer} className={'arena-markers'+(coordinates?' show-squares':'')}>
 {markers.map(({pos,label,kind})=><button key={squareName(pos)} className={'arena-marker '+kind} aria-label={label+' '+squareName(pos)}
  onClick={e=>{if(!e.detail||!gesture.current)onChoose(pos)}}>{label} {squareName(pos)}</button>)}</div></div>
}
