import {useMemo,useEffect} from 'react'
import {makeTexture} from '../texture'
import {sectGates} from './Palaces'
import {gold} from './masonry'
export function GateSeals({blender=false}:{blender?:boolean}){
 const maps=useMemo(()=>['玄','仙'].map(char=>makeTexture(256,256,ctx=>{
    const g=ctx.createRadialGradient(128,128,1,128,128,126);g.addColorStop(0,'rgba(195,255,240,.70)');g.addColorStop(.6,'rgba(86,196,188,.33)');g.addColorStop(1,'rgba(123,245,232,.75)')
    ctx.fillStyle=g;ctx.beginPath();ctx.arc(128,128,124,0,7);ctx.fill()
    ctx.strokeStyle='#f8e5b6';ctx.lineWidth=3;ctx.beginPath();ctx.arc(128,128,103,0,7);ctx.stroke();ctx.fillStyle='#f0fff1';ctx.textAlign='center';ctx.textBaseline='middle';ctx.font='90px serif';ctx.fillText(char,128,134)
    for(let i=0;i<16;i++){ctx.save();ctx.translate(128,128);ctx.rotate(i*Math.PI/8);ctx.fillRect(-2,-113,4,9);ctx.restore()}
 })),[])
 useEffect(()=>()=>maps.forEach(t=>t.dispose()),[maps])
 return <>{sectGates.map(({z,scale:s},i)=><group key={z}>
   <mesh raycast={()=>null} position={[0,.83*s,z]}><planeGeometry args={[.85*s,.85*s]}/><meshBasicMaterial map={maps[i]} transparent depthWrite={false} side={2}/></mesh>
   {!blender && <><mesh position={[0,1.52*s,z+.39*s]}><circleGeometry args={[.154*s,16]}/><meshStandardMaterial color={gold}/></mesh>
   <mesh position={[0,1.52*s,z+.394*s]}><planeGeometry args={[.225*s,.225*s]}/><meshBasicMaterial map={maps[i]} transparent/></mesh></>}
 </group>)}</>
}
