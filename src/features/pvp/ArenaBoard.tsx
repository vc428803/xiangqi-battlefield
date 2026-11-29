import {Suspense,useLayoutEffect,useMemo,useRef} from 'react'
import {Canvas} from '@react-three/fiber'
import {OrbitControls} from '@react-three/drei'
import type {Group} from 'three'
import {Realm} from '../../game/realm/Realm'
import {Lighting} from '../../game/realm/Lighting'
import {bridgeLift} from '../../game/realm/quality'
import {fromWorld,toWorld,type Position} from '../../game/board'
import type {Match} from '../../game/commands/round'
import {maxHP,type Unit} from '../../game/commands/unitStats'
import {PieceBatch,registry,roles} from '../../game/cultivation/pieceBatch'
import {BoardInstances} from '../../game/cultivation/BoardInstances'
import {PaintedActors} from '../../game/cultivation/PaintedActors'

function Anchor({unit,entries}:{unit:Unit;entries:ReturnType<typeof registry>}){
 const ref=useRef<Group>(null)
 useLayoutEffect(()=>{
  if(ref.current)return entries.register({piece:unit,body:ref.current,health:unit.hp/maxHP(unit)})
 },[unit,entries])
 const [x,,z]=toWorld(unit.position)
 return <group ref={ref} position={[x,bridgeLift(x,z),z]}/>
}
export default function ArenaBoard({match,selected,choose,black}:{match:Match;selected:string;choose:(p:Position)=>void;black:boolean}){
 const entries=useMemo(()=>registry(),[])
 const pick=(id:string)=>{const unit=match.pieces.find(p=>p.id===id&&p.alive);if(unit)choose(unit.position)}
 return <div className="arena-realm"><Canvas shadows dpr={[1,1.3]} camera={{position:[0,10,black?-13:13],fov:48}}>
 <Suspense fallback={null}><Lighting realm quality="standard"/><Realm debug={false} hints quality="standard"/>
 <mesh rotation={[-Math.PI/2,0,0]} position={[0,.025,0]} onClick={e=>{
  const pos=fromWorld(e.point.x,e.point.z);if(pos){e.stopPropagation();choose(pos)}
 }}><planeGeometry args={[9,10]}/><meshBasicMaterial transparent opacity={0} depthWrite={false}/></mesh>
 <PieceBatch.Provider value={entries}>{match.pieces.filter(p=>p.alive).map(p=><Anchor key={p.id} entries={entries} unit={p}/>)}
 {roles.map(role=><PaintedActors key={role} entries={entries} role={role} gallery={false} selected={selected} select={pick}/>)}
 <BoardInstances choose={pick}/></PieceBatch.Provider>
 {match.formations.filter(f=>f.status==='ACTIVE').flatMap(f=>[f.centerPosition,...f.nodePositions].map((pos,i)=>{
  const [x,,z]=toWorld(pos)
  return <mesh key={f.id+i} position={[x,.08,z]} rotation={[-Math.PI/2,0,0]} raycast={()=>null}>
  <ringGeometry args={[.37,.43,32]}/><meshBasicMaterial color={f.faction==='red'?'#edbc6b':'#7fd1dc'}/></mesh>
 }))}</Suspense><OrbitControls enablePan={false} minDistance={7} maxDistance={23} maxPolarAngle={1.22}/></Canvas></div>
}
