import {Suspense,useLayoutEffect,useRef,useSyncExternalStore} from 'react'
import {Canvas,useFrame,useThree} from '@react-three/fiber'
import {OrbitControls,OrthographicCamera,Sparkles} from '@react-three/drei'
import {OrthographicCamera as ThreeOrthographicCamera} from 'three'
import type {Group,MeshBasicMaterial} from 'three'
import type {OrbitControls as Orbit} from 'three-stdlib'
import {factionNames,type Faction,type PieceType} from '../../game/pieces'
import type {PracticeCue} from './PracticeLesson'
import {PracticePortrait} from './PracticePortrait'
import {practiceAccent} from './practiceLessons'

export interface StageCue {sequence:number;kind:PracticeCue}

const motionQuery='(prefers-reduced-motion: reduce)'
const motionReduced=()=>window.matchMedia?.(motionQuery).matches??false
function subscribeMotion(notify:()=>void){
 const query=window.matchMedia?.(motionQuery)
 query?.addEventListener('change',notify)
 return ()=>query?.removeEventListener('change',notify)
}

function Pulse({color,capture}:{color:string;capture:boolean}){
 const group=useRef<Group>(null)
 const gold=useRef<MeshBasicMaterial>(null)
 const ink=useRef<MeshBasicMaterial>(null)
 const start=useRef(0)
 const invalidate=useThree(state=>state.invalidate)
 useLayoutEffect(()=>{start.current=performance.now();invalidate()},[invalidate])
 useFrame(()=>{
  if(!group.current||!gold.current||!ink.current)return
  const progress=Math.min(1,(performance.now()-start.current)/(capture?880:700))
  const fade=1-progress
  group.current.visible=progress<1
  group.current.scale.setScalar(.8+progress*.55)
  gold.current.opacity=fade*fade*(capture ? .9 : .65)
  ink.current.opacity=fade*.46
  if(progress<1)invalidate()
 })
 return <group ref={group}>
  <mesh position-y={.007} rotation-x={-Math.PI/2}>
   <ringGeometry args={[.43,.46,64]}/>
   <meshBasicMaterial ref={gold} color={color} toneMapped={false} transparent depthWrite={false}/>
  </mesh>
  <mesh position-y={.006} rotation-x={-Math.PI/2}>
   <ringGeometry args={[.45,.60,64]}/>
   <meshBasicMaterial ref={ink} color="#312828" transparent depthWrite={false}/>
  </mesh>
  <Sparkles count={capture?21:12} size={capture?4:3} speed={.58} color={color} opacity={.68}
   position={[0,.19,0]} scale={[1.1,.42,1.1]}/>
 </group>
}

function PracticeCamera(){
 const orbit=useRef<Orbit>(null)
 const previousLimit=useRef(0)
 const limit=useThree(({size})=>.985*Math.min(size.width/1.16,size.height/1.48))
 useFrame(({camera})=>{
  const controls=orbit.current
  if(!(camera instanceof ThreeOrthographicCamera)||!controls||!limit)return
  const minZoom=limit*.63
  controls.maxZoom=limit
  controls.minZoom=minZoom
  const previous=previousLimit.current
  const desired=previous ? camera.zoom*limit/previous : limit*.94
  const zoom=Math.min(limit,Math.max(minZoom,desired))
  if(camera.zoom!==zoom){
   camera.zoom=zoom
   camera.updateProjectionMatrix()
  }
  previousLimit.current=limit
 })
 return <>
  <OrthographicCamera makeDefault position={[1.9,1.25,4.4]} near={.01} far={40}/>
  <OrbitControls ref={orbit} makeDefault target={[0,.44,0]} enablePan={false} minPolarAngle={.5} maxPolarAngle={1.52}/>
 </>
}

export function PracticeStage({type,faction,cue,onFaction}:{type:PieceType;faction:Faction;cue:StageCue;onFaction:(faction:Faction)=>void}){
 const reduced=useSyncExternalStore(subscribeMotion,motionReduced,()=>true)
 return <section className="practice-stage" aria-label="修士展示">
  <div className="practice-stage-view" data-role={type} data-faction={faction} data-cue={cue.kind}>
   <Canvas frameloop="demand" dpr={[1,1.25]} aria-label="可旋轉的修士展示">
    <PracticeCamera/>
    <Suspense fallback={null}>
     <PracticePortrait type={type} faction={faction}/>
    </Suspense>
    {!reduced&&<Pulse key={cue.sequence} color={cue.kind==='arrival'?'#f6d383':practiceAccent(type)} capture={cue.kind==='capture'}/>}
   </Canvas>
  </div>
  <div className="practice-stage-controls">
   <div role="group" aria-label="陣營">
    {(['red','black'] as const).map(side=><button key={side} type="button" data-faction={side}
     aria-pressed={side===faction} onClick={()=>onFaction(side)}>{factionNames[side]}</button>)}
   </div>
   <p>拖曳旋轉 · 滾輪或雙指縮放</p>
  </div>
 </section>
}
