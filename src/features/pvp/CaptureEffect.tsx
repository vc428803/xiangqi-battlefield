import {useFrame} from '@react-three/fiber'
import {useLayoutEffect,useRef} from 'react'
import type {captureCue} from './characterArt'
import type {Group} from 'three'
import {toWorld} from '../../game/board'
import {bridgeLift} from '../../game/realm/quality'
import {initialPieces} from '../../game/pieces'
import type {registry} from '../../game/cultivation/pieceBatch'
import type {ChessTurn} from '../../game/online/xiangqi'

// The defeated actor is scenery for the impact frames; it has no seat or click handler.
export function CaptureEffect({move,actors,echo}:{move:NonNullable<ChessTurn['lastMove']>;actors:ReturnType<typeof registry>;echo:ReturnType<typeof captureCue>}){
 const spell=useRef<Group>(null),ghost=useRef<Group>(null),elapsed=useRef(0)
 const victim=initialPieces.find(p=>p.id===move.capture)
 const {column,row}=move.to
 const [ax,,az]=toWorld(move.from),[bx,,bz]=toWorld(move.to)
 const unregister=useRef<(()=>void)|null>(null)
 useLayoutEffect(()=>{
  if(!victim||!ghost.current)return
  const piece={...victim,position:{column,row}}
  echo.begin(piece.id)
  unregister.current=actors.register({piece,body:ghost.current,health:1})
  return ()=>{unregister.current?.();unregister.current=null;echo.clear()}
 },[actors,echo,column,row,victim])
 useFrame((_,dt)=>{
  if(!spell.current||elapsed.current>=.32)return
  elapsed.current+=dt
  const f=Math.min(1,elapsed.current/.22)
  spell.current.position.set(ax+(bx-ax)*f,.4+Math.sin(f*Math.PI)*.22,az+(bz-az)*f)
  spell.current.visible=elapsed.current<.32
  echo.fade(Math.max(0,Math.min(1,(.28-elapsed.current)/.08)))
  if(elapsed.current>=.28){unregister.current?.();unregister.current=null}
 },-1)
 return <><group ref={ghost} position={[bx,bridgeLift(bx,bz),bz]}/>
 <group ref={spell}><mesh raycast={()=>null}><icosahedronGeometry args={[.13,1]}/><meshBasicMaterial color="#9bf1e7"/></mesh></group></>
}
