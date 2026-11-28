import {useMemo,useEffect} from 'react'
import {DoubleSide} from 'three'
import {masonry,type V} from '../../game/realm/masonry'
import {anchor,heightAt,relief} from './geo'
import {surface,type WindowData} from './detail'
import {visualHeight} from './geo'
import rivers from './rivers.json'

// Symbolic villages on the western plain. These do not represent surveyed buildings.
export function Settlements({data,windows}:{data:Int16Array;windows:WindowData[]}){
 const geo=useMemo(()=>{
  const m=masonry()
  for(let i=0;i<64;i++){
   const lon=120.15+((i*37)%71)/100,lat=22.63+((i*53)%188)/100
   const h=heightAt(data,lon,lat)
   if(h<5||h>relief.plain*.72)continue
   const [x,y,z]=anchor(data,lon,lat)
   m.box([x+.1,y+.022,z-.025],[.58,.012,.025],'#b8a07c')
   if(i%4===0){
    m.box([x-.23,y+.10,z-.12],[.28,.18,.21],'#b6ad91')
    m.box([x-.23,y+.22,z-.12],[.35,.065,.26],'#495b57')
    m.box([x-.23,y+.27,z-.12],[.24,.04,.17],'#60716a')
   }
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
  for(const {line} of rivers){
    for(let i=1;i<line.length;i++){
     const prev=line[i-1]!,next=line[i]!,a=anchor(data,prev[0]!,prev[1]!),b=anchor(data,next[0]!,next[1]!)
     a[1]=visualHeight(surface(data,windows,prev[0]!,prev[1]!));b[1]=visualHeight(surface(data,windows,next[0]!,next[1]!))
     const len=Math.hypot(b[0]-a[0],b[2]-a[2]);if(len<.0001)continue
     const w=a[1]<.04?.021:.012,ox=(b[2]-a[2])*w/len,oz=(a[0]-b[0])*w/len
     const bank=(p:V,side:number):V=>[p[0]+side*ox,Math.max(.018,p[1]+.016),p[2]+side*oz]
     m.tri(bank(a,-1),bank(b,-1),bank(a,1),'#71b1ac');m.tri(bank(b,-1),bank(b,1),bank(a,1),'#71b1ac')
    }
  }
  // Fictional fishing wharves near three west-coast settlements.
  for(const [lon,lat] of [[120.15,23.38],[120.34,24.14],[120.19,22.99]] as const){
   const [x,y,z]=anchor(data,lon,lat)
   m.box([x,y+.035,z],[.35,.04,.07],'#a58b65')
   for(let i=0;i<3;i++){m.box([x-.12+i*.1,y+.07,z+.09],[.045,.05,.15],'#765f48');m.tri([x-.12+i*.1,y+.09,z+.06],[x-.12+i*.1,y+.24,z+.08],[x-.12+i*.1,y+.10,z+.16],'#ead9ac')}
  }
  return m.finish()
 },[data,windows])
 useEffect(()=>()=>geo.dispose(),[geo])
 return <mesh geometry={geo}><meshStandardMaterial vertexColors roughness={.9} side={DoubleSide}/></mesh>
}
