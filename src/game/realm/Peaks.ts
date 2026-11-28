import {Color,Vector3} from 'three'
import {cascadeMesh} from './Cascades'
import {randomStream} from '../terrain/map'
import {masonry,tile,edge,type V} from './masonry'
export function peaks(count:number){
 const sources:V[]=[]
 const m=masonry(),rng=randomStream(49825)
 for(let i=0;i<count;i++){
   const a=(i%12)*Math.PI/6+.22+(rng()-.5)*.16,dist=14+rng()*5+Math.floor(i/12)*7
   const x=Math.sin(a)*dist,z=Math.cos(a)*dist,y=-4.1+rng()*1.8
   const cluster=3+Math.floor(rng()*4)
   for(let j=0;j<cluster;j++){
     const px=x+(rng()-.5)*3,pz=z+(rng()-.5)*2,top=y+rng()*1.5+Math.floor(i/12)*.7
     const rings=Array.from({length:6},(_,k)=>Array.from({length:9},(_,n):V=>{
       const t=2*Math.PI*n/9,r=[.17,.43,.55,1,1.3,1.7][k]!*(.8+rng()*.42)
       return [px+r*Math.cos(t)+k*.10,top-[0,.63,1.47,2.5,4.6,7][k]!+rng()*.4,pz+r*Math.sin(t)]
     }))
     rings.forEach((ring,k)=>ring.forEach((p,n)=>{const q=ring[(n+1)%9]!,next=rings[k+1]
       if(!k)m.tri([px,top+.38,pz],q,p,'#70806d')
       if(next){const tint=['#60756b','#64797a','#687f83','#6f8589','#7c9091'][k]!;m.tri(p,q,next[n]!,tint);m.tri(q,next[(n+1)%9]!,next[n]!,n%3?tint:'#83948e')}
     }))
     if(j===0 && i%3===1)sources.push([px,top+.12,pz])
     if(j%2===0){
       const branch:V=[px+.16,top+.65,pz-.03]
       m.rod([px,top+.21,pz],branch,.06,.03,'#585f52')
       for(let n=0;n<3;n++)m.rock([px+.07+n*.09,top+.59+n*.09,pz+Math.sin(n)*.14],[.27,.095,.24],'#637562',n)
     }
     if(j===0 && i%3===0){
       m.box([px,top+.45,pz],[.55,.13,.48],edge)
       for(const s of [-1,1])m.rod([px+s*.2,top+.49,pz],[px+s*.2,top+1,pz],.04,.037,edge)
       m.rod([px,top+.99,pz],[px,top+1.28,pz],.47,.064,tile,4)
     }
   }
   if(i%3===1)m.rock([x+2.1,y-.72,z+1],[.33,.57,.31],'#7c8e87',a)
 }
 // Mist thickens at the cloud line and between successively more distant ridges.
 const geometry=m.finish(),positions=geometry.getAttribute('position'),colors=geometry.getAttribute('color')
 const point=new Vector3(), shade=new Color(), haze=new Color('#bdcccd')
 for(let i=0;i<positions.count;i++){
   point.fromBufferAttribute(positions,i)
   const heightMist=Math.min(.76,Math.max(0,(-point.y-2.1)*.19))
   const aerial=Math.min(.52,Math.hypot(point.x,point.z)*.017)
   shade.fromBufferAttribute(colors,i).lerp(haze,heightMist+(1-heightMist)*aerial)
   colors.setXYZ(i,shade.r,shade.g,shade.b)
 }
 return {geometry,water:cascadeMesh(sources)}
}
