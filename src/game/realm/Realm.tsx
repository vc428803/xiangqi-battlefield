import {useMemo,useEffect} from 'react'
import {DoubleSide,type BufferGeometry} from 'three'
import {palaces} from './Palaces'
import {GateSeals} from './SectArchitecture'
import {gardens} from './Trees'
import {Falls,Steles} from './Gardens'
import {peaks} from './Peaks'
import {Atmosphere} from './Atmosphere'
import {patina} from './patina'
import {waterways} from './Bridges'
import {River,Stream} from './Waterways'
import {island} from './Island'
import {Courtyard} from './Courtyard'
import {presets,type Quality} from './quality'

function Scenery({geometry,shadows=false}:{geometry:BufferGeometry;shadows?:boolean}){
 return <mesh geometry={geometry} castShadow={shadows} receiveShadow raycast={()=>null}>
   <meshStandardMaterial vertexColors side={DoubleSide} onBeforeCompile={patina} roughness={.8} metalness={.10}/>
 </mesh>
}
export function Realm({debug,hints,quality}:{debug:boolean;hints:boolean;quality:Quality}){
 const q=presets[quality]
 const landscape=useMemo(()=>({island:island(q.cliffs),palace:palaces(q.tiles),groves:gardens(q.leaves)}),[q])
 const distant=useMemo(()=>peaks(q.peaks),[q])
 useEffect(()=>()=>{distant.geometry.dispose();distant.water.dispose()},[distant])
 const bridge=useMemo(()=>waterways(),[])
 useEffect(()=>()=>Object.values(landscape).forEach(g=>g.dispose()),[landscape])
 useEffect(()=>()=>bridge.dispose(),[bridge])
 return <><Atmosphere layers={q.clouds}/><Scenery geometry={landscape.island}/><Courtyard debug={debug} hints={hints}/>
   <River/><Scenery geometry={bridge} shadows/><Scenery geometry={landscape.palace} shadows={quality!=='low'}/><GateSeals/>
   <Scenery geometry={landscape.groves} shadows={quality!=='low'}/><Steles/><Falls/><Scenery geometry={distant.geometry}/><mesh geometry={distant.water} raycast={()=>null}><Stream fall/></mesh></>
}
