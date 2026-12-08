import {useEffect,useMemo,useRef,type ReactNode} from 'react'
import {Canvas,useFrame,useThree} from '@react-three/fiber'
import {CanvasTexture,Group,OrthographicCamera,SRGBColorSpace,Vector2,Vector3} from 'three'
import {cupShake,drawDuration,drawEase,drawLanded,drawLift,drawPhase} from './peakDrawMotion'

const brass='#d5a55f'
const cupX=-.72
const cupProfile=[[.015,.055],[.36,.055],[.44,.085],[.48,.2],[.51,1.06],[.55,1.42],[.54,1.49],[.48,1.49],[.45,1.41],[.39,.18],[.015,.18]]
 .map(([radius,height])=>new Vector2(radius,height))
const cameraPosition:[number,number,number]=[2.8,3.05,6.6]
const slipFrom=new Vector3(cupX,1.39,0)
const slipTo=new Vector3(.95,.42,.34)
const bandHeights=[.115,.235,1.38,1.475]

function inkTexture(mark:string,ink:string,background:string){
 const canvas=document.createElement('canvas')
 canvas.width=128
 canvas.height=256
 const ctx=canvas.getContext('2d')!
 ctx.fillStyle=background
 ctx.fillRect(0,0,128,256)
 ctx.strokeStyle=ink
 ctx.lineWidth=3
 ctx.strokeRect(10,10,108,236)
 ctx.strokeRect(16,16,96,224)
 ctx.fillStyle=ink
 ctx.textAlign='center'
 ctx.font='bold 62px "PMingLiU","Microsoft JhengHei",serif'
 Array.from(mark,(letter,index)=>ctx.fillText(letter,64,103+index*70))
 const texture=new CanvasTexture(canvas)
 texture.colorSpace=SRGBColorSpace
 return texture
}

function frameCamera(camera:OrthographicCamera,width:number,height:number){
 camera.zoom=Math.min(width/4.6,height/3.3)
 camera.lookAt(0,.93,0)
 camera.updateProjectionMatrix()
}

function CameraFraming(){
 const {camera,size,invalidate}=useThree()
 useEffect(()=>{
  if(!(camera instanceof OrthographicCamera))return
  frameCamera(camera,size.width,size.height)
  invalidate()
 },[camera,size,invalidate])
 return null
}

function Pedestal(){
 return <>
  <mesh position={[0,-.18,0]}><cylinderGeometry args={[1.88,2.02,.26,64]}/><meshStandardMaterial color="#202a29" roughness={.79}/></mesh>
  <mesh position={[0,-.04,0]}><cylinderGeometry args={[1.85,1.85,.04,64]}/><meshStandardMaterial color="#513631" roughness={.67}/></mesh>
  <mesh position={[0,-.013,0]} rotation={[-Math.PI/2,0,0]}><torusGeometry args={[1.73,.018,8,64]}/><meshStandardMaterial color={brass} metalness={.51} roughness={.42}/></mesh>
  <mesh position={[0,-.018,0]} rotation={[-Math.PI/2,0,0]}><torusGeometry args={[1.62,.008,6,64]}/><meshStandardMaterial color="#a88868" metalness={.27}/></mesh>
  <mesh position={[.94,.055,.34]}><cylinderGeometry args={[.43,.51,.15,48]}/><meshStandardMaterial color="#416459" roughness={.4}/></mesh>
  <mesh position={[.94,.142,.34]} rotation={[-Math.PI/2,0,0]}><torusGeometry args={[.34,.014,6,48]}/><meshStandardMaterial color={brass} metalness={.5}/></mesh>
 </>
}

function Ritual({count,onFinish}:{count:number;onFinish:()=>void}){
 const cup=useRef<Group>(null),winner=useRef<Group>(null),bundle=useRef<Group>(null),aura=useRef<Group>(null)
 const elapsed=useRef(0),lastPhase=useRef('')
 const {gl,invalidate}=useThree()
 const stage=useRef<HTMLElement|null>(null)
 const maps=useMemo(()=>({
  plaque:inkTexture('靈籤','#efd49c','#55251e'),
  winner:inkTexture('福籤','#8d3526','#edd1a2'),
 }),[])
 useEffect(()=>{
  stage.current=gl.domElement.closest<HTMLElement>('.peak-draw-ritual')
  if(stage.current)stage.current.dataset.peakDrawRenderer='webgl'
  invalidate()
  return ()=>{
   if(stage.current){delete stage.current.dataset.peakDrawRenderer;delete stage.current.dataset.peakDrawPhase}
   maps.plaque.dispose()
   maps.winner.dispose()
  }
 },[gl,invalidate,maps])

 useFrame((_state,delta)=>{
  if(elapsed.current>=drawDuration)return
  const time=elapsed.current=Math.min(drawDuration,elapsed.current+Math.min(delta,.08))
  const shake=cupShake(time)
  const flight=drawEase(time,drawLift,drawLanded)
  const settle=drawEase(time,drawLanded,drawDuration)
  const phase=drawPhase(time)
  const vessel=cup.current!
  vessel.rotation.set(shake*.066,.045*shake,shake*.184)
  vessel.position.set(cupX+shake*.09,Math.abs(shake)*.041,0)
  bundle.current!.rotation.z=shake*-.11
  bundle.current!.position.y=Math.abs(shake)*.12

  const slip=winner.current!
  slip.visible=time>=drawLift
  slip.position.lerpVectors(slipFrom,slipTo,flight)
  slip.position.y+=1.14*Math.sin(Math.PI*flight)+settle*.02
  slip.rotation.set(.15-1.08*flight,.18+Math.PI*2*flight,-.22*Math.sin(flight*Math.PI))
  aura.current!.visible=flight>.32
  aura.current!.scale.setScalar(.55+flight*.57)
  aura.current!.rotation.y=time*.6
  if(phase!==lastPhase.current){
   lastPhase.current=phase
   if(stage.current)stage.current.dataset.peakDrawPhase=phase
  }
  if(time<drawDuration)invalidate()
  else queueMicrotask(onFinish)
 })
 return <>
  <group ref={cup} position={[cupX,0,0]}>
   <mesh><latheGeometry args={[cupProfile,64]}/><meshStandardMaterial color="#6f3024" roughness={.42} metalness={.07}/></mesh>
   {bandHeights.map((height,index)=><mesh key={height} position={[0,height,0]} rotation={[-Math.PI/2,0,0]}>
    <torusGeometry args={[index<2?.46:.528,index%2?.025:.017,8,64]}/><meshStandardMaterial color={brass} metalness={.56} roughness={.39}/>
   </mesh>)}
   <mesh position={[0,.82,.501]}><boxGeometry args={[.42,.66,.057]}/><meshStandardMaterial color={brass} roughness={.48} metalness={.35}/></mesh>
   <mesh position={[0,.82,.533]}><planeGeometry args={[.34,.59]}/><meshStandardMaterial map={maps.plaque} roughness={.65}/></mesh>
   <group ref={bundle}>
    {Array.from({length:count},(_,index)=>{
     const angle=index*2.39996
     return <group key={index} position={[Math.cos(angle)*.19,1.27+(index%4)*.073,Math.sin(angle)*.19]}
      rotation={[Math.sin(angle)*.18,angle,Math.cos(angle)*.13]}>
      <mesh><boxGeometry args={[.142,1.05,.044]}/><meshStandardMaterial color={index%2?'#c99764':'#debd87'} roughness={.72}/></mesh>
      <mesh position={[0,.491,0]}><boxGeometry args={[.147,.074,.048]}/><meshStandardMaterial color="#9e382b" roughness={.64}/></mesh>
     </group>
    })}
   </group>
  </group>
  <group ref={winner} visible={false}>
   <mesh><boxGeometry args={[.34,1.08,.065]}/><meshStandardMaterial color="#cba674" roughness={.6}/></mesh>
   <mesh position={[0,0,.034]}><planeGeometry args={[.29,1.02]}/><meshStandardMaterial map={maps.winner} roughness={.61}/></mesh>
  </group>
  <group ref={aura} position={[.94,.163,.34]} visible={false}>
   <mesh rotation={[-Math.PI/2,0,0]}><torusGeometry args={[.51,.013,7,48]}/><meshBasicMaterial color="#ffd8a1"/></mesh>
   {[0,1,2,3].map(i=>{
    const a=i*Math.PI*.5
    return <mesh key={i} position={[Math.cos(a)*.55,.014,Math.sin(a)*.55]} rotation={[0,Math.PI*.25,0]}>
     <boxGeometry args={[.07,.018,.07]}/><meshBasicMaterial color="#ffe6ba"/>
    </mesh>
   })}
  </group>
 </>
}

export default function PeakDrawScene({count,onFinish,fallback}:{count:number;onFinish:()=>void;fallback:ReactNode}){
 return <Canvas orthographic frameloop="demand" dpr={[1,1.35]} camera={{position:cameraPosition,near:.1,far:20}}
  gl={{powerPreference:'low-power',antialias:true}} fallback={fallback}>
  <color attach="background" args={['#132c2b']}/>
  <hemisphereLight args={['#f3e7d0','#5d726d',1.55]}/>
  <directionalLight position={[1.8,5,1.7]} color="#ffdfaa" intensity={2.45}/>
  <directionalLight position={[-3,2.2,-2.5]} color="#8bd3c3" intensity={1.45}/>
  <CameraFraming/>
  <Pedestal/>
  <Ritual count={Math.max(1,Math.min(12,count))} onFinish={onFinish}/>
 </Canvas>
}
