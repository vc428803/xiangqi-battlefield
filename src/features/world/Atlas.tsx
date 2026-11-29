import {memo,useEffect,useMemo,useRef,useState,Suspense} from 'react'
import {Canvas,useFrame,useThree} from '@react-three/fiber'
import {OrbitControls} from '@react-three/drei'
import type {OrbitControls as Orbit} from 'three-stdlib'
import {Vector3} from 'three'
import {mountains,checks,type Mountain} from './catalog'
import {anchor,visualHeight,unproject,limits,regions} from './geo'
import {fly,flightFrom} from './flight'
import {CloudLayer} from '../../game/realm/Atmosphere'
import {mountainHall} from '../../game/realm/Palaces'
import {Sanctuary} from './Sanctuary'
import {Terrain} from './Terrain'
import {Sea} from './Sea'
import {surface,windowsFor,loadWindow,type WindowData} from './detail'
import {MapLabels,type MapLabel} from './MapLabels'
import {Settlements} from './Settlements'
export type Layer='山峰搜尋'|'勢力分布'|'宗門名錄'|'靈脈分布'
type Props={directory:import('../../lib/supabase/account').PublicSect[];coast:Uint8Array;data:Int16Array;selected:Mountain|null;revision:number;layer:Layer;pick:(p:Mountain)=>void;quality:number;scale:number;region:number|null}
function summit(data:Int16Array,p:Mountain,scale:number):[number,number,number]{
 const at=anchor(data,p.longitude,p.latitude);at[1]=visualHeight(checks[p.id]!.surface)*scale;return at
}
function RealmMap({directory,coast,data,selected,revision,layer,pick,quality,scale,region}:Props){
 const {camera,size}=useThree(), controls=useRef<Orbit>(null)
 const flight=useRef<{from:Vector3;look:Vector3;to:Vector3;end:Vector3;start:number}|null>(null)
 const [tier,setTier]=useState(0),[near,setNear]=useState<[number,number]>([0,0])
 const [level,setLevel]=useState(0),[loaded,setLoaded]=useState<WindowData[]>([])
 const files=useMemo(()=>{const p=unproject(near[0],near[1]);return windowsFor(p.longitude,p.latitude,level)},[near,level])
 const cache=useRef(new Map<string,WindowData>())
 useEffect(()=>{
  const c=new AbortController()
  void Promise.all(files.map(async spec=>{
   const hit=cache.current.get(spec.file);if(hit)return hit
   const w=await loadWindow(spec,c.signal);cache.current.set(spec.file,w);return w
  })).then(result=>{if(!c.signal.aborted)setLoaded(prev=>prev.length===result.length&&prev.every((w,i)=>w===result[i])?prev:result)}).catch(()=>{if(!c.signal.aborted)setLoaded([])})
  return ()=>c.abort()
 },[files])
 const points=useMemo(()=>mountains.map(p=>({p,at:summit(data,p,scale)})),[data,scale])
 const hall=useMemo(()=>mountainHall(),[])
 useEffect(()=>()=>hall.dispose(),[hall])
 const seen=useRef(0)
 const lastDiagnostics=useRef(-Infinity)
 useEffect(()=>{
   const c=controls.current;if(!c)return
   const r=region===null?null:regions[region];const regionAt=r?anchor(data,r[1],r[2]):null
   if(regionAt)regionAt[1]*=scale
   const look=selected?new Vector3(...summit(data,selected,scale)):regionAt?new Vector3(...regionAt):new Vector3(0,0,1.2)
   const dist=selected?3.85:regionAt?9:Math.max(43,33*size.height/size.width)
   const path=flightFrom(camera.position,c.target,look,dist,performance.now())
   if(!selected&&!regionAt)path.to.copy(look).addScaledVector(new Vector3(.30,.82,.67).normalize(),dist)
   flight.current=path
 },[data,selected,revision,camera,size.width,size.height,scale,region])
 useFrame(({camera,gl})=>{
   const c=controls.current;if(!c)return
   const f=flight.current
   if(f){const done=fly(f,performance.now(),camera.position,c.target)
     c.update();if(done){if(import.meta.env.DEV)gl.domElement.dataset.flightMs=(performance.now()-f.start).toFixed(1);flight.current=null}
   }
   const pos=unproject(camera.position.x,camera.position.z)
   const floor=visualHeight(surface(data,loaded,pos.longitude,pos.latitude))*scale
   camera.position.y=Math.max(camera.position.y,floor+.17)
   const d=c.getDistance(),next=d>limits.wide?0:d>limits.region?1:2
   const requested=d>limits.wide?0:d>6.6||quality===0?1:2
   if(requested!==level)setLevel(requested)
   if(next!==tier)setTier(next)
   if(++seen.current%10===0&&Math.hypot(c.target.x-near[0],c.target.z-near[1])>.10)setNear([c.target.x,c.target.z])
   if(import.meta.env.DEV&&performance.now()-lastDiagnostics.current>=250){
    lastDiagnostics.current=performance.now()
    const diagnostics=gl.domElement.dataset
    const sample={
     clearance:(camera.position.y-floor).toFixed(4),distance:d.toFixed(4),
     lod:loaded.map(w=>w.level).join(',')||'island',tile:loaded.at(-1)?.id??'',
     eye:camera.position.toArray().join(','),target:c.target.toArray().map(n=>n.toFixed(4)).join(','),
     draw:String(gl.info.render.calls),triangles:String(gl.info.render.triangles),
    }
    for(const [key,value] of Object.entries(sample))if(diagnostics[key]!==value)diagnostics[key]=value
   }
 })
 const owner=(p:Mountain)=>directory.find(s=>s.mountain_id===p.id)
 const visible=points.filter(({p,at})=>p===selected || (tier===0?!!owner(p)&&p.name!=='玉山東峰':Math.hypot(at[0]-near[0],at[2]-near[1])<(tier===1?7:1.7)))
 const labels:MapLabel[]=[...visible].sort((a,b)=>Number(b.p===selected)-Number(a.p===selected)||Number(!!owner(b.p))-Number(!!owner(a.p))).map(({p,at})=>({
   key:p.id,at:[at[0],at[1]+(p===selected?.65:owner(p)&&tier===0?.70:.14),at[2]],name:layer==='勢力分布'&&owner(p)?owner(p)!.name:p.name,
   selected:p===selected,color:owner(p)?.faction_color,action:()=>pick(p)
 }))
 if(tier===0)for(const [name,lon,lat] of regions)labels.push({key:name,name,at:anchor(data,lon,lat),region:true})
 return <><OrbitControls ref={controls} makeDefault enableDamping={false} minDistance={2.2} maxDistance={100} maxPolarAngle={1.09} onStart={()=>{flight.current=null}}/>
 <hemisphereLight args={['#e5f3f3','#688078',1.52]}/><directionalLight position={[-18,17,-11]} intensity={2.05} color="#ffedd3"/>
 <fog attach="fog" args={['#9cb9b1',30,99]}/><Sea coast={coast}/><group scale={[1,scale,1]}><Terrain windows={loaded} coast={coast} near={near} data={data} step={Math.max(1,([4,2,1][tier]!)*(quality===0?2:1))}/>
 <Settlements data={data} windows={loaded}/></group>
 {quality>0&&<CloudLayer height={.49} veil opacity={quality===2?.4:.25}/>}
 <MapLabels items={labels}/>
 {visible.map(({p,at})=>{const sect=owner(p),focus=p===selected
 return <group key={p.id} position={at} onClick={e=>{e.stopPropagation();pick(p)}}>
 <mesh position={[0,.15,0]}><octahedronGeometry args={[focus?.05:.085]}/><meshBasicMaterial color={sect?.faction_color??'#a2d9c0'}/></mesh>
 {layer==='靈脈分布'&&<mesh rotation={[-Math.PI/2,0,0]} position={[0,.08,0]}><ringGeometry args={[.28,.32,32]}/><meshBasicMaterial color="#73e3d1" transparent opacity={.8}/></mesh>}
 {sect&&tier===0&&<mesh geometry={hall} scale={.37} position={[0,.012,0]}><meshStandardMaterial vertexColors/></mesh>}
 {sect&&(!focus||tier!==2)&&<group position={[0,.15,0]}><mesh position={[0,.14,0]}><cylinderGeometry args={[.009,.013,.35,5]}/><meshStandardMaterial color="#d6b875"/></mesh><mesh position={[.085,.24,0]}><boxGeometry args={[.17,.10,.015]}/><meshBasicMaterial color={sect.faction_color}/></mesh></group>}
 {focus&&<mesh rotation={[-Math.PI/2,0,0]} position={[0,.05,0]}><ringGeometry args={[.22,.25,48]}/><meshBasicMaterial color="#ffd47b"/></mesh>}
 {sect&&focus&&tier===2&&<Suspense fallback={null}><Sanctuary color={sect.faction_color}/></Suspense>}
 </group>})}</>
}
export const Atlas=memo(function Atlas(props:Props){return <Canvas camera={{position:[-5,39,26],near:.08,far:400,fov:48}} dpr={[1,props.quality===2?2:1]}><color attach="background" args={['#153e48']}/><RealmMap {...props}/></Canvas>})
