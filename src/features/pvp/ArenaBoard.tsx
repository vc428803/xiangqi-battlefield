import {memo,Suspense,useLayoutEffect,useMemo,useRef} from 'react'
import {Canvas,useFrame,useThree} from '@react-three/fiber'
import {OrbitControls} from '@react-three/drei'
import type {OrbitControls as Orbit} from 'three-stdlib'
import {PerspectiveCamera,type Group} from 'three'
import {boardDistance} from './arenaFraming'
import {Realm} from '../../game/realm/Realm'
import {Lighting} from '../../game/realm/Lighting'
import {bridgeLift} from '../../game/realm/quality'
import {fromWorld,toWorld,type Position} from '../../game/board'
import {CaptureEffect} from './CaptureEffect'
import {captureCue,characterArt} from './characterArt'
import type {Match} from '../../game/commands/round'
import {maxHP,type Unit} from '../../game/commands/unitStats'
import {PieceBatch,registry,roles} from '../../game/cultivation/pieceBatch'
import {BoardInstances} from '../../game/cultivation/BoardInstances'

import {classes} from '../../game/cultivation/classes'
import type {ChessTurn} from '../../game/online/xiangqi'
import {labels,type Piece,type Faction} from '../../game/pieces'
import {squareName} from './arenaTargets'
import {BoardOverlay,ProjectBoardOverlay,type Marker} from './BoardOverlay'

const ActorBatch=characterArt.ActorBatch

function BoardCamera({side,reset,tactical}:{side:Faction;reset?:number;tactical:boolean}){
 const {camera,size}=useThree()
 const controls=useRef<Orbit>(null)
 useLayoutEffect(()=>{
  if(!(camera instanceof PerspectiveCamera)||!size.width||!size.height)return
  const pitch=tactical?Math.PI/2-.006:Math.PI*.29
  const distance=boardDistance(size.width/size.height,camera.fov,pitch)
  const orbit=controls.current
  if(orbit){
   const damping=orbit.enableDamping
   // Clear residual touch rotation before applying the board's framed position.
   orbit.enableDamping=false
   orbit.reset()
   orbit.enableDamping=damping
   orbit.target.set(0,.45,0)
  }
  camera.position.set(0,.45+Math.sin(pitch)*distance,(side==='red'?1:-1)*Math.cos(pitch)*distance)
  camera.lookAt(0,.45,0)
  orbit?.update()
  camera.updateMatrixWorld()
 },[camera,size.width,size.height,side,reset,tactical])
 return <OrbitControls ref={controls} target={[0,.45,0]} enabled={!tactical} enablePan minDistance={5} maxDistance={55}
  maxPolarAngle={tactical?Math.PI/2:1.22}/>
}

function Anchor({unit,entries,actors,move}:{unit:Piece;move?:ChessTurn['lastMove'];entries:ReturnType<typeof registry>;actors:ReturnType<typeof registry>}){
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
  if(!ref.current)return
  const anchor={piece:unit,body:ref.current,health:'hp' in unit?(unit as Unit).hp/maxHP(unit):1}
  const removeBase=entries.register(anchor),removeActor=actors.register(anchor)
  return ()=>{removeBase();removeActor()}
 },[unit,entries,actors])
 const [x,,z]=toWorld(unit.position)
 return <group ref={ref} position={[x,bridgeLift(x,z),z]}/>
}
interface BoardProps {
 match:Match|ChessTurn['match'];move?:ChessTurn['lastMove'];selected:string;choose:(p:Position)=>void;side:Faction;actingSide?:Faction;mine:boolean
 targets:Position[];targetKind:'move'|'attack'|'skill';coordinates:boolean;cameraReset?:number;tactical?:boolean;previousMove?:ChessTurn['lastMove']
 paintedBackdrop?:boolean
}
const ArenaBoard=memo(function ArenaBoard({match,move,selected,choose:onChoose,side,actingSide=side,mine,targets,targetKind,coordinates,cameraReset,tactical=false,previousMove,paintedBackdrop=false}:BoardProps){
 const pointers=useRef(new Map<number,{x:number;y:number}>()),gesture=useRef(false)
 const choose=(p:Position)=>{if(!gesture.current)onChoose(p)}
 const entries=useMemo(()=>registry(),[]),actors=useMemo(()=>registry(),[])
 const echo=useMemo(()=>captureCue(),[])
 const layer=useRef<HTMLDivElement>(null)
 const trail=useRef<SVGLineElement>(null)
 const pieces=useMemo(()=>match.pieces.filter(p=>!('alive' in p)||p.alive),[match.pieces])
 const markers=useMemo<Marker[]>(()=>{
  if(!mine&&!tactical)return []
  const occupied=new Map(pieces.map(piece=>[squareName(piece.position),piece]))
  const goals=new Set(mine?targets.map(squareName):[])
  const shown=pieces.filter(p=>(tactical||p.faction===actingSide)&&!goals.has(squareName(p.position)))
  return [...shown.map(p=>({pos:p.position,label:classes[p.type][1],kind:'piece' as const,
   actionable:mine&&p.faction===actingSide,selected:p.id===selected,faction:p.faction,
   glyph:tactical||p.id===selected?labels[p.type][p.faction]:undefined})),
   ...(mine?targets:[]).map(pos=>{
    const occupant=occupied.get(squareName(pos))
    const capture=!('formations' in match)&&!!occupant
    return {pos,label:capture?'吃子':{move:'移動',attack:'攻擊',skill:'功法目標'}[targetKind],kind:capture?'attack' as const:targetKind,
     actionable:true,faction:occupant?.faction,glyph:occupant&&(tactical||capture)?labels[occupant.type][occupant.faction]:undefined}
   })]
 },[match,pieces,mine,tactical,actingSide,targets,targetKind,selected])
 const pick=(id:string)=>{
  if(!mine||tactical||gesture.current||move?.id===id)return false
  const unit=pieces.find(p=>p.id===id)
  if(!unit)return false
  onChoose(unit.position)
  return true
 }
 return <div className="arena-realm" aria-label="仙域對戰棋盤" data-view={tactical?'tactical':'perspective'}
 data-backdrop={paintedBackdrop?'ink-cloud-sea':undefined}
 onPointerDownCapture={e=>{
  gesture.current=pointers.current.size>0
  pointers.current.set(e.pointerId,{x:e.clientX,y:e.clientY})
 }} onPointerMoveCapture={e=>{
  const down=pointers.current.get(e.pointerId)
  if(down&&Math.hypot(e.clientX-down.x,e.clientY-down.y)>6)gesture.current=true
 }} onPointerUpCapture={e=>pointers.current.delete(e.pointerId)}
 onPointerCancelCapture={e=>{pointers.current.delete(e.pointerId);gesture.current=true}}
 onLostPointerCapture={e=>pointers.current.delete(e.pointerId)}>
 <Canvas shadows="percentage" dpr={[1,1.3]} camera={{position:[0,10,side==='black'?-13:13],fov:48}}>
 <Suspense fallback={null}><Lighting realm quality="standard"/><Realm debug={false} hints quality="standard" paintedBackdrop={paintedBackdrop}/>
 <mesh rotation={[-Math.PI/2,0,0]} position={[0,.025,0]} onClick={e=>{
  if(e.delta>5)return
  const pos=fromWorld(e.point.x,e.point.z);if(pos){e.stopPropagation();choose(pos)}
 }}><planeGeometry args={[9,10]}/><meshBasicMaterial transparent opacity={0} depthWrite={false}/></mesh>
 <PieceBatch.Provider value={entries}>{pieces.map(p=><Anchor key={p.id} entries={entries} actors={actors} unit={p} move={p.id===move?.id?move:undefined}/>)}
 {roles.map(role=><ActorBatch key={role} entries={actors} directions={characterArt.directions} role={role} gallery={false} selected={selected} select={pick} cue={echo.read}/>)}
 {move?.capture&&<CaptureEffect key={move.id+move.capture} move={move} actors={actors} echo={echo}/>}
 <BoardInstances health={'formations' in match} choose={pick}/></PieceBatch.Provider>
 {('formations' in match?match.formations:[]).filter(f=>f.status==='ACTIVE').flatMap(f=>[f.centerPosition,...f.nodePositions].map((pos,i)=>{
  const [x,,z]=toWorld(pos)
  return <mesh key={f.id+i} position={[x,.08,z]} rotation={[-Math.PI/2,0,0]} raycast={()=>null}>
  <ringGeometry args={[.37,.43,32]}/><meshBasicMaterial color={f.faction==='red'?'#edbc6b':'#7fd1dc'}/></mesh>
 }))}<ProjectBoardOverlay markers={markers} layer={layer} previousMove={previousMove} trail={trail}/></Suspense>
 <BoardCamera reset={cameraReset} side={side} tactical={tactical}/></Canvas>
 <BoardOverlay key={tactical?'tactical':'perspective'} markers={markers} layer={layer} previousMove={previousMove} trail={trail} coordinates={coordinates}
  choose={(pos,keyboard)=>{if(keyboard||!gesture.current)onChoose(pos)}}/>
 </div>
})

export default ArenaBoard
