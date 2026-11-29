import {useFrame} from '@react-three/fiber'
import {useRef} from 'react'
import type {Group} from 'three'
import {toWorld} from '../../game/board'
import {bridgeLift} from '../../game/realm/quality'
import {initialPieces} from '../../game/pieces'
import {Cultivator} from '../../game/cultivation/CultivatorStudio'
import type {ChessTurn} from '../../game/online/xiangqi'

// The defeated actor is scenery for the impact frames; it has no seat or click handler.
export function CaptureEffect({move}:{move:NonNullable<ChessTurn['lastMove']>}){
 const spell=useRef<Group>(null),ghost=useRef<Group>(null),elapsed=useRef(0)
 const victim=initialPieces.find(p=>p.id===move.capture)
 const [ax,,az]=toWorld(move.from),[bx,,bz]=toWorld(move.to)
 useFrame((_,dt)=>{
  if(!spell.current||!ghost.current)return
  elapsed.current+=dt
  const f=Math.min(1,elapsed.current/.22)
  spell.current.position.set(ax+(bx-ax)*f,.4+Math.sin(f*Math.PI)*.22,az+(bz-az)*f)
  spell.current.visible=elapsed.current<.32
  ghost.current.visible=elapsed.current<.28
  ghost.current.scale.setScalar(Math.max(0,1-Math.max(0,elapsed.current-.20)/.08))
 })
 return <><group ref={ghost} position={[bx,bridgeLift(bx,bz),bz]}>{victim&&<Cultivator piece={victim}/>}</group>
 <group ref={spell}><mesh raycast={()=>null}><icosahedronGeometry args={[.13,1]}/><meshBasicMaterial color="#9bf1e7"/></mesh></group></>
}
