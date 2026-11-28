import {useLayoutEffect,useRef} from 'react'
import {useFrame} from '@react-three/fiber'
import type {DirectionalLight} from 'three'
import {presets,type Quality} from './quality'
import {useGameStore} from '../../store/gameStore'

export function Lighting({realm,quality}:{realm:boolean;quality:Quality}){
 const ref=useRef<DirectionalLight>(null),elapsed=useRef(0)
 const pieces=useGameStore(s=>s.match.pieces),phase=useGameStore(s=>s.match.phase)
 const cached=realm && quality==='low',resolution=realm?presets[quality].shadow:1024
 useLayoutEffect(()=>{if(ref.current)ref.current.shadow.needsUpdate=true},[pieces,phase,quality,realm])
 useFrame((_,dt)=>{
   if(!cached || phase!=='RESOLVING' || !ref.current)return
   elapsed.current+=dt
   if(elapsed.current>.1){ref.current.shadow.needsUpdate=true;elapsed.current=0}
 })
 return <>
 <hemisphereLight args={realm?['#ffeedb','#849599',1.26]:['#fff2db','#9baf93',1.45]}/>
 <directionalLight ref={ref} key={realm?quality:'military'} position={[-5,11,4]}
   color={realm?'#ffefdb':'#fff0d4'} intensity={realm?1.7:2} castShadow shadow-autoUpdate={!cached}
   shadow-camera-left={-10} shadow-camera-right={10} shadow-camera-top={10} shadow-camera-bottom={-10}
   shadow-mapSize={[resolution,resolution]} shadow-normalBias={.018}/>
 </>
}
