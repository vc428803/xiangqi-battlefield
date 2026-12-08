import {useMemo,useEffect} from 'react'
import {DoubleSide,type BufferGeometry} from 'three'
import {useAsset} from '../assets/useAsset'
import {AssetModel} from '../assets/AssetModel'
import {palaces,sectGates} from './Palaces'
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
function DistantPeaks({count}:{count:number}){
 const distant=useMemo(()=>peaks(count),[count])
 useEffect(()=>()=>{distant.geometry.dispose();distant.water.dispose()},[distant])
 return <><Scenery geometry={distant.geometry}/><mesh geometry={distant.water} raycast={()=>null}><Stream fall/></mesh></>
}

export function Realm({debug,hints,quality,paintedBackdrop=false}:{debug:boolean;hints:boolean;quality:Quality;paintedBackdrop?:boolean}){
 const q=presets[quality]
 const gate=useAsset('gate')
 const palace=useMemo(()=>palaces(q.tiles,!gate),[q.tiles,gate])
 useEffect(()=>()=>palace.dispose(),[palace])
 const landscape=useMemo(()=>({island:island(q.cliffs),groves:gardens(q.leaves)}),[q])
 const bridge=useMemo(()=>waterways(),[])
 useEffect(()=>()=>Object.values(landscape).forEach(g=>g.dispose()),[landscape])
 useEffect(()=>()=>bridge.dispose(),[bridge])
 return <><Atmosphere layers={q.clouds} paintedBackdrop={paintedBackdrop}/><Scenery geometry={landscape.island}/><Courtyard debug={debug} hints={hints}/>
   <River/><Scenery geometry={bridge} shadows/><Scenery geometry={palace} shadows={quality!=='low'}/>{gate && sectGates.map(({z,scale})=><group key={z} position={[0,0,z]} scale={scale}><AssetModel scene={gate}/></group>)}<GateSeals blender={!!gate}/>
   <Scenery geometry={landscape.groves} shadows={quality!=='low'}/><Steles/><Falls/>{!paintedBackdrop&&<DistantPeaks count={q.peaks}/>}</>
}
