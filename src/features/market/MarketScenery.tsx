import {useLayoutEffect,useMemo,useRef} from 'react'
import {Color,DoubleSide,InstancedMesh,Object3D,Shape,Vector2,type Texture} from 'three'
import type {Motif} from './useMarket'
import {blueBasket,redBasket} from './marketThrow'
import {MarketSigil} from './MarketSigil'
import {marketSurface} from './marketSurfaces'

type Triplet=[number,number,number]
interface Box {at:Triplet;size:Triplet;color:string}

function StaticBoxes({boxes,roughness=.8,shadows=false,texture}:{boxes:Box[];roughness?:number;shadows?:boolean;texture?:Texture}){
 const mesh=useRef<InstancedMesh>(null)
 useLayoutEffect(()=>{
  const batch=mesh.current!
  const pivot=new Object3D()
  const color=new Color()
  boxes.forEach((box,index)=>{
   pivot.position.set(...box.at);pivot.scale.set(...box.size)
   pivot.updateMatrix()
   batch.setMatrixAt(index,pivot.matrix)
   batch.setColorAt(index,color.set(box.color))
  })
  batch.instanceMatrix.needsUpdate=true
  if(batch.instanceColor)batch.instanceColor.needsUpdate=true
  batch.computeBoundingSphere()
 },[boxes])
 return <instancedMesh ref={mesh} args={[undefined,undefined,boxes.length]} castShadow={shadows} receiveShadow>
  <boxGeometry/><meshStandardMaterial map={texture??null} roughness={roughness}/>
 </instancedMesh>
}

function basketParts(color:string,dark:string,rim:string){
 const parts:Box[]=[{at:[0,.085,0],size:[1.48,.076,.96],color:dark}]
 for(const side of [-1,1]){
  parts.push(
   {at:[0,.38,side*.485],size:[1.58,.085,.09],color:rim},
   {at:[0,.138,side*.48],size:[1.53,.087,.075],color},
   {at:[side*.75,.38,0],size:[.085,.085,1.02],color:rim},
   {at:[side*.74,.138,0],size:[.075,.087,1],color},
  )
  for(let i=0;i<13;i++)parts.push({at:[(i-6)*.116,.254,side*.48],size:[.032,.225,.048],color})
  for(let i=0;i<8;i++)parts.push({at:[side*.745,.254,(i-3.5)*.119],size:[.052,.225,.036],color})
  for(const end of [-1,1]){
   parts.push(
    {at:[side*.723,.24,end*.467],size:[.094,.27,.102],color:rim},
    {at:[side*.55,.038,end*.385],size:[.22,.07,.14],color:dark},
   )
  }
 }
 return parts
}
const blueParts=basketParts('#2b6187','#162933','#4b8aab')
const redParts=basketParts('#a03a34','#491e24','#cc5c49')

const stoneColors=['#596a6e','#637679','#52646a','#6b7776','#5e7073']
const paving:Box[]=Array.from({length:77},(_,index)=>({
 at:[(index%11-5)*.85,-.065,(Math.floor(index/11)-3)*.73],
 size:[.836,.12,.714],color:stoneColors[(index*17+Math.floor(index/11))%5]!,
}))
const plinth:Box[]=[
 {at:[0,-.137,0],size:[9.42,.19,5.18],color:'#415858'},
 {at:[0,-.115,2.593],size:[9.39,.041,.039],color:'#9d8c60'},
 {at:[0,-.078,2.540],size:[9.39,.049,.068],color:'#5c776e'},
]
const stall:Box[]=[
 {at:[0,.40,-2.20],size:[5.48,.80,.16],color:'#273d3e'},
 {at:[0,.83,-2.14],size:[5.56,.09,.29],color:'#a18154'},
 {at:[0,.935,-2.17],size:[5.55,.10,.29],color:'#2b5655'},
 {at:[0,2.05,-2.05],size:[5.76,.14,.22],color:'#5a4033'},
 ...[-2.70,-.93,.93,2.70].flatMap(x=>[
  {at:[x,1.10,-2.01] as Triplet,size:[.144,2.20,.19] as Triplet,color:'#594038'},
  {at:[x,.24,-2.005] as Triplet,size:[.21,.22,.26] as Triplet,color:'#567470'},
  {at:[x,1.90,-2.005] as Triplet,size:[.22,.14,.26] as Triplet,color:'#b18a56'},
 ]),
 ...[-1.82,0,1.82].flatMap(x=>[
  {at:[x,.405,-2.101] as Triplet,size:[1.60,.56,.045] as Triplet,color:'#445e5c'},
  {at:[x,.41,-2.065] as Triplet,size:[1.49,.45,.045] as Triplet,color:'#2d4646'},
 ]),
 ...[-1.84,1.84].flatMap(x=>[
  ...[-.68,0,.68].map(dx=>({at:[x+dx,1.45,-2.06] as Triplet,size:[.033,.67,.045] as Triplet,color:'#80644c'})),
  ...[1.14,1.46,1.78].map(y=>({at:[x,y,-2.06] as Triplet,size:[1.36,.035,.045] as Triplet,color:'#80644c'})),
 ]),
]
const farPeaks=mountains([.06,.33,.48,.38,.72,.49,.64,.92,.61,.58,.84,.59,.42,.28])
const nearPeaks=mountains([.05,.15,.47,.23,.38,.66,.45,.65,.34,.30,.57,.27,.39,.13])

function mountains(heights:number[]){
 const silhouette=new Shape()
 silhouette.moveTo(-14,-2)
 silhouette.lineTo(-14,0)
 heights.forEach((height,i)=>silhouette.lineTo(-13.7+27.4*i/(heights.length-1),height*4.5))
 silhouette.lineTo(14,-2)
 silhouette.closePath()
 return silhouette
}

function roofSkin(frontOnly:boolean){
 const vertices:number[]=[]
 function vertex(x:number,progress:number){
  const curve=(Math.abs(x)/3.16)**4
  vertices.push(x,2.19+.54*progress+.38*curve*(1-.6*progress),-1.46-.96*progress-.12*curve)
 }
 for(let i=0;i<32;i++){
  const a=-3.16+6.32*i/32,b=-3.16+6.32*(i+1)/32,t=frontOnly ? .076 : 1
  vertex(a,0);vertex(b,t);vertex(a,t)
  vertex(a,0);vertex(b,0);vertex(b,t)
 }
 return new Float32Array(vertices)
}

const roof=roofSkin(false),roofTrim=roofSkin(true)
const roofSeams=new Float32Array(Array.from({length:22},(_,i)=>{
 const x=-3.04+i*.2895,curve=(Math.abs(x)/3.16)**4
 return [x,2.202+.38*curve,-1.46-.12*curve,x,2.742+.152*curve,-2.42-.12*curve]
}).flat())
const lanternOutline=[[.025,.14],[.10,.118],[.136,.059],[.14,-.045],[.105,-.115],[.038,-.145]]
 .map(([r,y])=>new Vector2(r,y))

function Lantern({x}:{x:number}){
 return <group position={[x,1.86,-1.69]}>
  <mesh position={[0,.22,0]}><cylinderGeometry args={[.013,.013,.34,8]}/><meshStandardMaterial color="#ac884b"/></mesh>
  <mesh><latheGeometry args={[lanternOutline,18]}/><meshStandardMaterial color="#e6a765" emissive="#ff9a46" emissiveIntensity={.85} side={DoubleSide}/></mesh>
  {[.107,0,-.108].map((y,i)=><mesh key={y} position={[0,y,0]} rotation-x={Math.PI/2}>
   <torusGeometry args={[i===1 ? .138 : .098,.011,6,18]}/><meshStandardMaterial color="#774531" roughness={.56}/>
  </mesh>)}
  <mesh position={[0,-.204,0]}><cylinderGeometry args={[.013,.022,.117,8]}/><meshStandardMaterial color="#b56c3d"/></mesh>
 </group>
}

function SpiritStall({wood}:{wood:Texture}){
 return <>
  <mesh position={[0,-3.21,-8.4]} scale={[1,.65,1]}><shapeGeometry args={[farPeaks]}/><meshBasicMaterial color="#829e99" fog={false}/></mesh>
  <mesh position={[1.5,-2.86,-6.8]} scale={[1,.56,1]}><shapeGeometry args={[nearPeaks]}/><meshBasicMaterial color="#648580" fog={false}/></mesh>
  <StaticBoxes boxes={stall} texture={wood} roughness={.63}/>
  <mesh>
   <bufferGeometry><bufferAttribute attach="attributes-position" args={[roof,3]}/></bufferGeometry>
   <meshBasicMaterial color="#244744" side={DoubleSide}/>
  </mesh>
  <mesh position-y={.013}>
   <bufferGeometry><bufferAttribute attach="attributes-position" args={[roofTrim,3]}/></bufferGeometry>
   <meshBasicMaterial color="#c19b5c" side={DoubleSide}/>
  </mesh>
  <lineSegments>
   <bufferGeometry><bufferAttribute attach="attributes-position" args={[roofSeams,3]}/></bufferGeometry>
   <lineBasicMaterial color="#638376" transparent opacity={.57}/>
  </lineSegments>
  <group position={[0,1.84,-1.90]} rotation-x={Math.PI/2} scale={.265}>
   <MarketSigil opacity={.75}/>
  </group>
  {[-2.22,2.22].map(x=><Lantern key={x} x={x}/>)}
  {[-.75,.75].map((x,i)=><group key={x} position={[x,1.87,-1.80]} rotation-z={i===0 ? .09 : -.13}>
   <mesh position-y={.15}><cylinderGeometry args={[.009,.009,.22,8]}/><meshStandardMaterial color="#b99057"/></mesh>
   <mesh><boxGeometry args={[.111,.22,.021]}/><meshStandardMaterial color={i===0?'#912f2a':'#bc8b48'} roughness={.75}/></mesh>
   <group position-z={.012} rotation-x={Math.PI/2} scale={.04}><MarketSigil opacity={.9}/></group>
  </group>)}
 </>
}

function TreasureMesh({motif}:{motif:Motif}){
 return <group position={[0,.17,0]}>
  <mesh castShadow position={[0,.025,0]}>
   <cylinderGeometry args={[.36,.40,.055,24]}/><meshStandardMaterial color="#9a704a" roughness={.73}/>
  </mesh>
  {motif==='jade'?<group position={[0,.24,0]} rotation={[.30,-.25,.11]}>
   <mesh castShadow><torusGeometry args={[.205,.092,10,30]}/><meshStandardMaterial color="#5ea77c" emissive="#448060" emissiveIntensity={.22} roughness={.27} metalness={.04}/></mesh>
   <mesh position={[0,-.13,.075]}><torusGeometry args={[.071,.018,8,20]}/><meshStandardMaterial color="#e2b767" metalness={.45} roughness={.35}/></mesh>
  </group>:motif==='seal'?<group position={[0,.16,0]} rotation={[0,.35,0]}>
   <mesh castShadow><boxGeometry args={[.34,.20,.30]}/><meshStandardMaterial color="#a24233" roughness={.43}/></mesh>
   <mesh position={[0,.17,0]}><icosahedronGeometry args={[.12,1]}/><meshStandardMaterial color="#d5aa59" roughness={.31} metalness={.45}/></mesh>
  </group>:<mesh castShadow position={[0,.23,0]}>
   <sphereGeometry args={[.19,24,16]}/><meshStandardMaterial color="#ffdf91" emissive="#ecc470" emissiveIntensity={.14} roughness={.21}/>
  </mesh>}
 </group>
}

export function MarketScenery({motif}:{motif:Motif}){
 const {stone,wood}=useMemo(()=>({stone:marketSurface('stone'),wood:marketSurface('wood')}),[])
 useLayoutEffect(()=>()=>{stone.dispose();wood.dispose()},[stone,wood])
 return <>
  <StaticBoxes boxes={plinth} texture={stone}/>
  <StaticBoxes boxes={paving} texture={stone} roughness={.82}/>
  <SpiritStall wood={wood}/>
  <group position={redBasket} rotation-y={.16}>
   <StaticBoxes boxes={redParts} roughness={.5} shadows/>
   <TreasureMesh motif={motif}/>
  </group>
  <group position={blueBasket}>
   <group position-y={.002} scale={1.08}><MarketSigil opacity={.36}/></group>
   <StaticBoxes boxes={blueParts} roughness={.48} shadows/>
  </group>
 </>
}
