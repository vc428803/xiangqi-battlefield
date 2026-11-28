import {Clone,useGLTF} from '@react-three/drei'
import {useMemo,useEffect} from 'react'
import {gardens} from '../../game/realm/Trees'
import {Falls} from '../../game/realm/Gardens'
import {mountainHall} from '../../game/realm/Palaces'
import {masonry} from '../../game/realm/masonry'

export function Sanctuary({color}:{color:string}){
 const {scene}=useGLTF('/models/cultivation/lod/gate-2.glb')
 const stone=useMemo(()=>{
  const m=masonry()
  m.rock([0,-.18,0],[.52,.24,.40],'#686e60',.2)
  m.box([0,-.05,0],[.80,.12,.57],'#888b77')
  for(let i=0;i<4;i++)m.box([0,-.083+i*.021,.40-i*.037],[.31,.035,.065],'#acac93')
  m.hoop([0,.027,0],.32,.006,'#d8ba78',true)
  m.rock([-.3,.03,-.17],[.22,.16,.18],'#687168');m.rock([-.31,.04,-.04],[.065,.084,.038],'#223c3c')
  for(const x of [-.34,.34]){
   m.rod([x,.02,.16],[x,.33,.16],.011,.007,'#bd9b5f')
   m.tri([x,.31,.16],[x+.10,.28,.16],[x+.078,.19,.175],color)
  }
  return m.finish()
 },[color])
 const hall=useMemo(()=>mountainHall(),[])
 useEffect(()=>()=>hall.dispose(),[hall])
 const trees=useMemo(()=>gardens(5),[])
 useEffect(()=>()=>stone.dispose(),[stone]);useEffect(()=>()=>trees.dispose(),[trees])
 const gate=scene.getObjectByName('Appearance')??scene
 return <group><mesh geometry={stone}><meshStandardMaterial vertexColors/></mesh>
 <Clone object={gate} scale={.19} position={[0,.025,.15]}/>
 <mesh geometry={hall} scale={[.19,.24,.22]} position={[0,.05,-.17]}><meshStandardMaterial vertexColors/></mesh>
 <group scale={.10}><mesh geometry={trees}><meshStandardMaterial vertexColors/></mesh><Falls/></group>
 <mesh rotation={[-Math.PI/2,0,0]} position={[0,.014,.01]}><circleGeometry args={[.36,32]}/><meshBasicMaterial color="#24332d" opacity={.42} transparent depthWrite={false}/></mesh>
 <mesh position={[0,.042,0]} rotation={[-Math.PI/2,0,0]}><ringGeometry args={[.375,.382,64]}/><meshBasicMaterial color="#94dcc9" transparent opacity={.65}/></mesh></group>
}
