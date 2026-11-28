import {BufferGeometry,Float32BufferAttribute} from 'three'
import type {V} from './masonry'

// Curtains follow the lip and fan out as they fall. UVs run from the foot to the source.
export function cascadeMesh(sources:readonly V[]){
 const vertices:number[]=[],uv:number[]=[]
 for(const [x,y,z] of sources){
   const dir=Math.atan2(-z,-x),dx=Math.cos(dir),dz=Math.sin(dir)
   function vertex(step:number,side:number){
     const t=step/10,r=.21+Math.sqrt(t)*.96,span=.07+.07*t+.018*Math.sin(t*8)
     vertices.push(x+r*dx+side*dz*span,y-3.9*t,z+r*dz-side*dx*span)
     uv.push((side+1)/2,1-t)
   }
   for(let i=0;i<10;i++){vertex(i,-1);vertex(i,1);vertex(i+1,1);vertex(i,-1);vertex(i+1,1);vertex(i+1,-1)}
 }
 const g=new BufferGeometry()
 g.setAttribute('position',new Float32BufferAttribute(vertices,3));g.setAttribute('uv',new Float32BufferAttribute(uv,2))
 return g
}
