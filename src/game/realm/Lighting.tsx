import {useLayoutEffect,useRef} from 'react'
import {applyProps,useFrame,useThree} from '@react-three/fiber'
import type {DirectionalLight} from 'three'
import {shadowLayer} from '../assets/lod'
import {presets,type Quality} from './quality'
import {useGameStore} from '../../store/gameStore'

export function Lighting({realm,quality}:{realm:boolean;quality:Quality}){
 const gl=useThree(s=>s.gl)
 useLayoutEffect(()=>{
   if(!realm)return
   const previous=gl.toneMappingExposure
   applyProps(gl,{toneMappingExposure:.97})
   return ()=>{applyProps(gl,{toneMappingExposure:previous})}
 },[gl,realm])
 const ref=useRef<DirectionalLight>(null),elapsed=useRef(0)
 const pieces=useGameStore(s=>s.match.pieces),phase=useGameStore(s=>s.match.phase)
 const cached=realm && quality==='low',resolution=realm?presets[quality].shadow:1024
 useLayoutEffect(()=>{
   const shadow=ref.current?.shadow
   if(!shadow)return
   if(realm)shadow.camera.layers.enable(shadowLayer)
   shadow.needsUpdate=true
 },[pieces,phase,quality,realm])
 useFrame((_,dt)=>{
   if(!cached || phase!=='RESOLVING' || !ref.current)return
   elapsed.current+=dt
   if(elapsed.current>.1){ref.current.shadow.needsUpdate=true;elapsed.current=0}
 })
 return <>
 <hemisphereLight args={realm?['#edf3f4','#a6afa9',1.58]:['#fff2db','#9baf93',1.45]}/>
 <directionalLight ref={ref} key={realm?quality:'military'} position={realm?[-6,10,-2]:[-5,11,4]}
   color={realm?'#fff2df':'#fff0d4'} intensity={realm?1.43:2} castShadow shadow-autoUpdate={!cached}
   shadow-camera-left={-10} shadow-camera-right={10} shadow-camera-top={10} shadow-camera-bottom={-10}
   shadow-mapSize={[resolution,resolution]} shadow-camera-near={realm?1:.5} shadow-camera-far={realm?27:500} shadow-normalBias={realm?.011:.018}/>
 </>
}
