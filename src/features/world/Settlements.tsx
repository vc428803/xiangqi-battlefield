import {useMemo,useEffect} from 'react'
import {DoubleSide} from 'three'
import {masonry,type V} from '../../game/realm/masonry'
import {anchor,heightAt,relief} from './geo'
import {mountains,owner} from './catalog'

// Symbolic villages on the western plain. These do not represent surveyed buildings.
export function Settlements({data}:{data:Int16Array}){
 const geo=useMemo(()=>{
  const m=masonry()
  for(let i=0;i<64;i++){
   const lon=120.15+((i*37)%71)/100,lat=22.63+((i*53)%188)/100
   const h=heightAt(data,lon,lat)
   if(h<5||h>relief.plain*.72)continue
   const [x,y,z]=anchor(data,lon,lat)
   for(let j=0;j<6;j++){
    const dx=(j%3)*.13,dz=Math.floor(j/3)*.13
    m.box([x+dx,y+.014,z+dz],[.115,.012,.105],['#9aab69','#b8a968','#748d60'][j%3]!)
   }
   for(let j=0;j<3;j++){
    const xx=x-.12+j*.12,zz=z-.1
    m.box([xx,y+.06,zz],[.10,.1,.12],'#c7b387')
    const low=y+.10,high=y+.17
    const a:V=[xx-.07,low,zz-.08],b:V=[xx+.07,low,zz-.08],c:V=[xx,high,zz-.08]
    const d:V=[xx-.07,low,zz+.08],e:V=[xx+.07,low,zz+.08],f:V=[xx,high,zz+.08]
    m.tri(a,b,c,'#786951');m.tri(d,f,e,'#786951')
    m.tri(a,c,d,'#625d4d');m.tri(c,f,d,'#625d4d');m.tri(b,e,f,'#826c54');m.tri(b,f,c,'#826c54')
   }
  }
  for(const p of mountains){const sect=owner(p);if(!sect)continue
   const [x,y,z]=anchor(data,p.longitude,p.latitude)
   m.rod([x,y,z],[x,y+.54,z],.014,.009,'#c9aa67')
   m.tri([x,y+.53,z],[x+.26,y+.49,z],[x+.21,y+.31,z+.04],sect.factionColor)
  }
  return m.finish()
 },[data])
 useEffect(()=>()=>geo.dispose(),[geo])
 return <mesh geometry={geo}><meshStandardMaterial vertexColors roughness={.9} side={DoubleSide}/></mesh>
}
