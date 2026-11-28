import {useMemo,useEffect} from 'react'
import {makeTexture} from '../texture'
import {Stream} from './Waterways'
export function Steles(){
 const glyph=useMemo(()=>makeTexture(96,192,ctx=>{ctx.textAlign='center';ctx.fillStyle='#ffe7a3';ctx.font='64px serif';ctx.fillText('靈',48,72);ctx.fillText('脈',48,150)}),[])
 useEffect(()=>()=>glyph.dispose(),[glyph])
 return <>{[0,1].map(i=><group key={i}>
 <group position={[i?5.02:-5.02,.24,i?3.58:-3.58]} scale={[.28,.66,.24]}><mesh><dodecahedronGeometry/><meshStandardMaterial color="#566866"/></mesh></group>
 <mesh position={[i?5.02:-5.02,.26,(i?3.58:-3.58)+.245]}><planeGeometry args={[.24,.54]}/><meshBasicMaterial transparent map={glyph}/></mesh></group>)}</>
}
export function Falls(){
 return <>{[-1,1].map(s=><group key={s} position={[s*5.97,-.14,0]} rotation={[0,s*Math.PI/2,0]}>
 {[0,1,2].map(i=><mesh key={i} position={[(i-1)*.18,-1.46+i*.11,.01*i]} rotation={[-.045,0,.023*i]}><planeGeometry args={[.30,3.03-i*.22]}/><Stream fall/></mesh>)}
 </group>)}</>
}
