import {useLayoutEffect,useMemo,useRef,type ReactNode} from 'react'
import {Canvas,useFrame,useThree} from '@react-three/fiber'
import {
 BufferGeometry,DoubleSide,Float32BufferAttribute,Group,InstancedMesh,Mesh,MeshBasicMaterial,MeshStandardMaterial,
 Object3D,OrthographicCamera,Quaternion,Vector3,
} from 'three'
import type {Motif} from './useMarket'
import {MarketScenery} from './MarketScenery'
import {MarketSpirit} from './MarketSpirit'
import {moveSpirit,talismanTexture} from './marketSpiritMotion'
import {MarketTrader} from './MarketTrader'
import {armPose,paperFlight,paperLimit,paperSlot,pendingPapers,throwLength} from './marketThrow'

const up=new Vector3(0,1,0),shoulder=new Vector3(.247,1.43,.035)
const cameraPosition:[number,number,number]=[2.15,5.15,8.8]

function frameCamera(camera:OrthographicCamera,width:number,height:number){
 camera.zoom=Math.min(width/6.55,height/3.75)
 camera.lookAt(-.17,1.13,0)
 camera.updateProjectionMatrix()
}

function Camera(){
 const {camera,size,invalidate}=useThree()
 useLayoutEffect(()=>{
  if(camera instanceof OrthographicCamera)frameCamera(camera,size.width,size.height)
  invalidate()
 },[camera,size,invalidate])
 return null
}

function foldedPaper(){
 const shape=new BufferGeometry()
 shape.setAttribute('position',new Float32BufferAttribute([
  -.128,0,-.097, .12,0,-.092, .113,.047,.08, -.12,0,.101,
  -.128,0,-.097, .113,.047,.08, -.12,0,.101,
 ],3))
 shape.setIndex([0,2,1,4,6,5])
 shape.setAttribute('uv',new Float32BufferAttribute([0,0,1,0,1,1,0,1,0,0,1,1,0,1],2))
 shape.computeVertexNormals()
 return shape
}

function alignSegment(segment:Group,from:Vector3,to:Vector3,axis:Vector3){
 axis.subVectors(to,from)
 const length=axis.length()
 segment.position.addVectors(from,to).multiplyScalar(.5)
 segment.quaternion.setFromUnitVectors(up,axis.multiplyScalar(1/length))
 segment.scale.y=length
}

function ThrowAction({confirmed,reduced}:{confirmed:number;reduced:boolean}){
 const upper=useRef<Group>(null),lower=useRef<Group>(null),hand=useRef<Group>(null),head=useRef<Group>(null)
 const pile=useRef<InstancedMesh>(null),paper=useRef<Mesh>(null)
 const seal=useRef<Group>(null),sealInk=useRef<MeshBasicMaterial>(null)
 const particles=useRef<InstancedMesh>(null),array=useRef<Group>(null),arrayInk=useRef<MeshBasicMaterial>(null)
 const {invalidate,gl}=useThree()
 const stage=useRef<HTMLElement|null>(null)
 const timeline=useRef({confirmed,shown:confirmed,seq:0,elapsed:0,phase:'idle',reduced})
 const tools=useMemo(()=>{
  const map=talismanTexture()
  return {
   elbow:new Vector3(),wrist:new Vector3(),axis:new Vector3(),pose:new Object3D(),
   spiritPivot:new Object3D(),spin:new Quaternion(),map,
   paperGeo:foldedPaper(),paperMaterial:new MeshStandardMaterial({map,side:DoubleSide,roughness:.84}),
  }
 },[])
 const {paperGeo,paperMaterial}=tools

 useLayoutEffect(()=>{
  stage.current=gl.domElement.closest<HTMLElement>('.market-stage')
  if(stage.current)stage.current.dataset.marketRenderer='webgl'
  return ()=>{
   if(stage.current)delete stage.current.dataset.marketRenderer
   paperGeo.dispose()
   paperMaterial.dispose()
   tools.map.dispose()
  }
 },[gl,paperGeo,paperMaterial,tools.map])
 useLayoutEffect(()=>{
  timeline.current.confirmed=Math.max(confirmed,timeline.current.confirmed)
  timeline.current.reduced=reduced
  invalidate()
 },[confirmed,reduced,invalidate])

 function updatePile(shown:number){
  const batch=pile.current!
  const count=Math.min(shown,paperLimit)
  batch.count=count
  for(let i=0;i<count;i++){
   paperSlot(shown-count+i+1,tools.pose.position,tools.pose.quaternion)
   tools.pose.updateMatrix()
   batch.setMatrixAt(i,tools.pose.matrix)
  }
  if(count)batch.instanceMatrix.needsUpdate=true
  if(stage.current)stage.current.dataset.paperCount=String(count)
 }

 useFrame((_state,delta)=>{
  const t=timeline.current
  if(t.reduced){t.shown=t.confirmed;t.seq=0}
  if(!t.seq){
   const {start,next}=pendingPapers(t.shown,t.confirmed)
   t.shown=start
   if(next!==null&&!t.reduced){t.seq=next;t.elapsed=0}
  }else{
   const speed=t.confirmed-t.seq>=3?1.9:1
   t.elapsed+=Math.min(delta,.055)*speed
   if(t.elapsed>=throwLength){t.shown=t.seq;t.seq=0}
  }
  if(stage.current?.dataset.paperCount!==String(Math.min(t.shown,paperLimit))||(pile.current!.userData.shown!==t.shown)){
   updatePile(t.shown)
   pile.current!.userData.shown=t.shown
  }
  const progress=t.seq?t.elapsed:0
  armPose(progress,tools.elbow,tools.wrist)
  alignSegment(upper.current!,shoulder,tools.elbow,tools.axis)
  alignSegment(lower.current!,tools.elbow,tools.wrist,tools.axis)
  hand.current!.position.copy(tools.wrist)
  hand.current!.rotation.z=t.seq?Math.sin(Math.min(1,progress/throwLength)*Math.PI)*-.67:0
  head.current!.rotation.y=.25+(t.seq ? .40*Math.sin(Math.PI*progress/throwLength) : 0)
  const sheet=paper.current!
  sheet.visible=!!t.seq
  const phase=t.seq?paperFlight(t.seq,progress,tools.wrist,sheet.position,sheet.quaternion):'idle'
  moveSpirit({seal:seal.current!,sealInk:sealInk.current!,particles:particles.current!,array:array.current!,arrayInk:arrayInk.current!},
   phase,t.seq,progress,tools.wrist,sheet.position,tools.spiritPivot,tools.spin)
  if(phase!==t.phase||stage.current?.dataset.throwPhase===undefined){
   t.phase=phase
   if(stage.current){
    stage.current.dataset.throwPhase=phase
    stage.current.dataset.spiritPhase=phase==='held'?'seal':phase==='airborne'?'trail':phase==='landed'?'array':'idle'
   }
  }
  if(t.seq||t.shown<t.confirmed)invalidate()
 })
 return <>
  <MarketTrader upper={upper} lower={lower} hand={hand} head={head}/>
  <MarketSpirit seal={seal} sealInk={sealInk} particles={particles} array={array} arrayInk={arrayInk}/>
  <instancedMesh ref={pile} args={[paperGeo,paperMaterial,paperLimit]} count={0} frustumCulled={false} dispose={null}/>
  <mesh ref={paper} geometry={paperGeo} material={paperMaterial} visible={false} castShadow dispose={null}/>
 </>
}

export default function MarketThrowScene({motif,confirmed,reduced,fallback}:{motif:Motif;confirmed:number;reduced:boolean;fallback:ReactNode}){
 return <Canvas orthographic dpr={[1,1.4]} shadows="percentage" frameloop="demand"
  camera={{position:cameraPosition,near:.1,far:32}} fallback={fallback}
  gl={{powerPreference:'low-power',antialias:true}}>
  <color attach="background" args={['#a4b8aa']}/>
  <fog attach="fog" args={['#78918a',11,22]}/>
  <hemisphereLight args={['#e4eee3','#728479',2.0]}/>
  <directionalLight position={[-3.35,5.6,4.5]} color="#ffddb8" intensity={2.18} castShadow
   shadow-mapSize={[768,768]} shadow-camera-left={-4} shadow-camera-right={4}
   shadow-camera-top={4} shadow-camera-bottom={-4} shadow-normalBias={.026}/>
  <directionalLight position={[1.4,2.8,-3]} color="#a0e3db" intensity={1.28}/>
  <Camera/>
  <MarketScenery motif={motif}/>
  <ThrowAction confirmed={confirmed} reduced={reduced}/>
 </Canvas>
}
