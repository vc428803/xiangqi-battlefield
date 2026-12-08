import type {RefObject} from 'react'
import type {MeshBasicMaterial} from 'three'

const gold='#f6cb73'
const sigil=buildSigil()

function buildSigil(){
 const vertices:number[]=[]
 const p=(x:number,z:number)=>vertices.push(x,0,z)
 const polar=(angle:number,radius:number)=>p(Math.cos(angle)*radius,Math.sin(angle)*radius)
 function arc(from:number,to:number,radius:number,width:number,steps:number){
  for(let i=0;i<steps;i++){
   const start=from+(to-from)*i/steps,end=from+(to-from)*(i+1)/steps
   const inner=radius-width
   polar(start,inner);polar(end,inner);polar(start,radius)
   polar(start,radius);polar(end,inner);polar(end,radius)
  }
 }
 function stroke(x1:number,z1:number,x2:number,z2:number,width:number){
  const length=Math.hypot(x2-x1,z2-z1),x=-(z2-z1)*width/length,z=(x2-x1)*width/length
  p(x1-x,z1-z);p(x1+x,z1+z);p(x2-x,z2-z)
  p(x2-x,z2-z);p(x1+x,z1+z);p(x2+x,z2+z)
 }
 const turn=Math.PI*2
 arc(0,turn,1,.015,64)
 arc(0,turn,.61,.018,48)
 for(let i=0;i<8;i++){
  const angle=i*turn/8
  arc(angle+.10,angle+.65,.94,.018,7)
  const transform=(side:number,radius:number)=>[
   Math.cos(angle)*radius-Math.sin(angle)*side,Math.sin(angle)*radius+Math.cos(angle)*side,
  ] as const
  for(let bar=0;bar<3;bar++){
   const radius=.70+.069*bar
   if(i&(1<<bar)){
    stroke(...transform(-.075,radius),...transform(-.016,radius),.010)
    stroke(...transform(.016,radius),...transform(.075,radius),.010)
   }else stroke(...transform(-.075,radius),...transform(.075,radius),.010)
  }
 }
 return new Float32Array(vertices)
}

export function MarketSigil({opacity=.8,material}:{opacity?:number;material?:RefObject<MeshBasicMaterial|null>}){
 return <mesh>
  <bufferGeometry>
   <bufferAttribute attach="attributes-position" args={[sigil,3]}/>
  </bufferGeometry>
  <meshBasicMaterial ref={material} color={gold} side={2} opacity={opacity} transparent depthWrite={false} toneMapped={false}/>
 </mesh>
}
