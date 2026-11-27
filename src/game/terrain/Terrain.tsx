import { useLayoutEffect,useMemo,useRef } from 'react'
import { Color,InstancedMesh,Object3D,ShaderMaterial } from 'three'
import { useFrame } from '@react-three/fiber'
import { Bank } from './Ground'
import { valley,valleyProps,type Prop,type Shape } from './map'

const groups = new Map<Shape,Prop[]>()
for(const prop of valleyProps()) {
  const batch=groups.get(prop.shape) ?? []
  batch.push(prop); groups.set(prop.shape,batch)
}

function Batch({shape,items}:{shape:Shape;items:Prop[]}) {
  const ref=useRef<InstancedMesh>(null)
  useLayoutEffect(()=>{
    const mesh=ref.current
    if(!mesh) return
    const obj=new Object3D()
    items.forEach((item,i)=>{
      obj.position.set(...item.at); obj.scale.set(...item.size); obj.rotation.y=item.yaw
      obj.updateMatrix(); mesh.setMatrixAt(i,obj.matrix); mesh.setColorAt(i,new Color(item.color))
    })
    mesh.instanceMatrix.needsUpdate=true
    if(mesh.instanceColor) mesh.instanceColor.needsUpdate=true
    mesh.computeBoundingSphere()
  },[items])
  return <instancedMesh ref={ref} args={[undefined,undefined,items.length]} castShadow receiveShadow>
    {shape==='block' && <boxGeometry/>}
    {shape==='post' && <cylinderGeometry args={[.5,.5,1,8]}/>}
    {shape==='stone' && <icosahedronGeometry args={[.5,0]}/>}
    {shape==='roof' && <coneGeometry args={[.5,1,4]}/>}
    {shape==='spire' && <coneGeometry args={[.5,1,7]}/>}
    <meshStandardMaterial flatShading roughness={.92}/>
  </instancedMesh>
}

function River() {
  const ref=useRef<ShaderMaterial>(null)
  const uniforms=useMemo(()=>({time:{value:0}}),[])
  useFrame((state)=>{
    const time=ref.current?.uniforms.time
    if(time) time.value=state.clock.elapsedTime
  })
  return <mesh position={[0,valley.waterY,0]} rotation={[-Math.PI/2,0,0]}>
    <planeGeometry args={[valley.width,valley.channel]}/>
    <shaderMaterial ref={ref} transparent depthWrite={false} uniforms={uniforms}
      vertexShader={`varying vec2 p; void main(){p=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`}
      fragmentShader={`uniform float time; varying vec2 p;
      void main(){float w=sin(p.x*140.-time*1.6+sin(p.y*22.+p.x*8.));
      float glint=smoothstep(.83,1.,w)*(.5+.5*sin(p.x*72.+p.y*17.));
      vec3 c=mix(vec3(.045,.23,.25),vec3(.24,.48,.44),abs(p.y-.5)*1.7);
      gl_FragColor=vec4(c+glint*.12,.88);
      #include <colorspace_fragment>
      }`}/>
  </mesh>
}

export function Terrain({debug}:{debug:boolean}) {
  return <group>
    <mesh position={[0,-.52,0]} receiveShadow><boxGeometry args={[valley.width+.05,.33,valley.depth+.05]}/><meshStandardMaterial color="#625e53"/></mesh>
    <mesh position={[0,-.72,0]}><boxGeometry args={[valley.width+.17,.14,valley.depth+.17]}/><meshStandardMaterial color="#383d37"/></mesh>
    <Bank sign={-1} debug={debug}/><Bank sign={1} debug={debug}/>
    <River/>
    {[...groups].map(([shape,items])=><Batch key={shape} shape={shape} items={items}/>)}
  </group>
}
