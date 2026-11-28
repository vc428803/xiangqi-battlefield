import {useFrame} from '@react-three/fiber'
import {useMemo,useRef} from 'react'
import {AdditiveBlending,BufferGeometry,Float32BufferAttribute,type Group} from 'three'
import {cuePhase,demo} from './angles'

export function Spell({id}:{id:string}){
  const group=useRef<Group>(null)
  const dust=useMemo(()=>{
    const v=[]
    for(let i=0;i<20;i++){
      const a=i*2.39996,r=.18+.12*(i%4)/4
      v.push(r*Math.cos(a),.10+.64*i/20,r*Math.sin(a))
    }
    return new BufferGeometry().setAttribute('position',new Float32BufferAttribute(v,3))
  },[])
  useFrame(()=>{
    if(!group.current)return
    const elapsed=performance.now()*.001-demo.start,s=cuePhase(elapsed)
    group.current.visible=id===demo.id && s.spell+s.hit>.025
    if(!group.current.visible)return
    group.current.scale.setScalar(.28+s.spell*.72+s.hit*.88)
    group.current.rotation.y=elapsed*2
  })
  return <group ref={group} visible={false}>
    <mesh rotation-x={-Math.PI/2} position-y={.09} raycast={()=>null}><ringGeometry args={[.29,.30,48]}/><meshBasicMaterial color="#deb575" blending={AdditiveBlending} transparent opacity={.86} depthWrite={false}/></mesh>
    <points geometry={dust} raycast={()=>null}><pointsMaterial color="#f2d3a2" size={.018} blending={AdditiveBlending} transparent depthWrite={false}/></points>
  </group>
}
