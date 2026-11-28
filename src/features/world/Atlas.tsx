import {useEffect,useMemo,useRef,useState,Suspense} from 'react'
import {Canvas,useFrame,useThree} from '@react-three/fiber'
import {OrbitControls,useGLTF,Clone} from '@react-three/drei'
import type {OrbitControls as Orbit} from 'three-stdlib'
import {Vector3} from 'three'
import {mountains,owner,type Mountain} from './catalog'
import {anchor,heightAt,visualHeight,unproject,limits,regions} from './geo'
import {fly,flightFrom} from './flight'
import {CloudLayer} from '../../game/realm/Atmosphere'
import {Falls} from '../../game/realm/Gardens'
import {gardens} from '../../game/realm/Trees'
import {Terrain,Sea} from './Terrain'
import {MapLabels,type MapLabel} from './MapLabels'
import {Settlements} from './Settlements'
export type Layer='山峰搜尋'|'勢力分布'|'宗門名錄'|'靈脈分布'
type Props={coast:Uint8Array;data:Int16Array;selected:Mountain|null;revision:number;layer:Layer;pick:(p:Mountain)=>void;quality:number}
function Palace(){
 const {scene}=useGLTF('/models/cultivation/lod/gate-2.glb')
 const trees=useMemo(()=>gardens(5),[])
 useEffect(()=>()=>trees.dispose(),[trees])
 return <group><mesh position={[0,-.25,0]}><cylinderGeometry args={[.55,.35,.55,9]}/><meshStandardMaterial color="#7c8070" flatShading/></mesh>
 <Clone object={scene.getObjectByName('Appearance')??scene} scale={.32}/>
 <group scale={.11}><mesh geometry={trees}><meshStandardMaterial vertexColors/></mesh><Falls/></group></group>
}
function RealmMap({coast,data,selected,revision,layer,pick,quality}:Props){
 const {camera,size}=useThree(), controls=useRef<Orbit>(null)
 const flight=useRef<{from:Vector3;look:Vector3;to:Vector3;end:Vector3;start:number}|null>(null)
 const [tier,setTier]=useState(0),[near,setNear]=useState<[number,number]>([0,0])
 const points=useMemo(()=>mountains.map(p=>({p,at:anchor(data,p.longitude,p.latitude)})),[data])
 const seen=useRef(0)
 useEffect(()=>{
   const c=controls.current;if(!c)return
   const look=selected?new Vector3(...anchor(data,selected.longitude,selected.latitude)):new Vector3(0,0,1.2)
   const dist=selected?5.2:Math.max(53,30*size.height/size.width)
   flight.current=flightFrom(camera.position,c.target,look,dist,performance.now())
 },[data,selected,revision,camera,size.width,size.height])
 useFrame(({camera,gl})=>{
   const c=controls.current;if(!c)return
   const f=flight.current
   if(f){const done=fly(f,performance.now(),camera.position,c.target)
     const pos=unproject(camera.position.x,camera.position.z)
     camera.position.y=Math.max(camera.position.y,visualHeight(heightAt(data,pos.longitude,pos.latitude))+.2)
     c.update();if(done){if(import.meta.env.DEV)gl.domElement.dataset.flightMs=(performance.now()-f.start).toFixed(1);flight.current=null}
   }
   const d=c.getDistance(),next=d>limits.wide?0:d>limits.region?1:2
   if(next!==tier)setTier(next)
   if(++seen.current%10===0&&Math.hypot(c.target.x-near[0],c.target.z-near[1])>1)setNear([c.target.x,c.target.z])
   if(import.meta.env.DEV){gl.domElement.dataset.eye=camera.position.toArray().join(',');gl.domElement.dataset.target=c.target.toArray().map(n=>n.toFixed(4)).join(',');gl.domElement.dataset.draw=String(gl.info.render.calls);gl.domElement.dataset.triangles=String(gl.info.render.triangles)}
 })
 const visible=points.filter(({p,at})=>p===selected || (tier===0?!!owner(p)&&p.name!=='玉山東峰':Math.hypot(at[0]-near[0],at[2]-near[1])<(tier===1?7:2.7)))
 const labels:MapLabel[]=[...visible].sort((a,b)=>Number(b.p===selected)-Number(a.p===selected)||Number(!!owner(b.p))-Number(!!owner(a.p))).map(({p,at})=>({
   key:p.id,at:[at[0],at[1]+(p===selected?.91:.21),at[2]],name:layer==='勢力分布'&&owner(p)?owner(p)!.sectName:p.name,
   selected:p===selected,color:owner(p)?.factionColor,action:()=>pick(p)
 }))
 if(tier===0)for(const [name,lon,lat] of regions)labels.push({key:name,name,at:anchor(data,lon,lat),region:true})
 return <><OrbitControls ref={controls} makeDefault enableDamping={false} minDistance={2.2} maxDistance={100} maxPolarAngle={1.09} onStart={()=>{flight.current=null}}/>
 <hemisphereLight args={['#fff4d3','#668f8d',1.65]}/><directionalLight position={[-18,17,-11]} intensity={2.45} color="#fff0d0"/>
 <Sea/><Terrain coast={coast} near={near} data={data} step={Math.max(1,([4,2,1][tier]!)*(quality===0?2:1))}/>
 <Settlements data={data}/>
 {quality>0&&<CloudLayer height={.49} veil opacity={quality===2?.4:.25}/>}
 <MapLabels items={labels}/>
 {visible.map(({p,at})=>{const sect=owner(p),focus=p===selected
 return <group key={p.id} position={at} onClick={e=>{e.stopPropagation();pick(p)}}>
 <mesh position={[0,.15,0]}><octahedronGeometry args={[focus?.16:.09]}/><meshBasicMaterial color={sect?.factionColor??'#a2d9c0'}/></mesh>
 {layer==='靈脈分布'&&<mesh rotation={[-Math.PI/2,0,0]} position={[0,.08,0]}><ringGeometry args={[.28,.32,32]}/><meshBasicMaterial color="#73e3d1" transparent opacity={.8}/></mesh>}
 {focus&&<mesh rotation={[-Math.PI/2,0,0]} position={[0,.05,0]}><ringGeometry args={[.22,.25,48]}/><meshBasicMaterial color="#ffd47b"/></mesh>}
 {sect&&focus&&tier===2&&<Suspense fallback={null}><Palace/></Suspense>}
 </group>})}</>
}
export function Atlas(props:Props){return <Canvas camera={{position:[-5,39,26],near:.08,far:400,fov:48}} dpr={[1,props.quality===2?2:1]}><color attach="background" args={['#153e48']}/><RealmMap {...props}/></Canvas>}
