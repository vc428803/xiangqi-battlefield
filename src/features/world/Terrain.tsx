import {memo,useEffect,useMemo} from 'react'
import {BufferGeometry,Color,Float32BufferAttribute,MeshStandardMaterial} from 'three'
import {grid,project,visualHeight} from './geo'
import {dx,dy,inside,surface,type WindowData} from './detail'

const colors=['#b2ad70','#8d995a','#527c59','#345e52','#517867','#8d988a','#b8b5a6'].map(s=>new Color(s))
const palette=new Color()
function tint(h:number,slope:number,i:number,j:number){
 const rocky=Math.min(1,Math.max(0,(h-2900)/650+slope*.37))
 const t=Math.max(0,Math.min(5.99,h<230?h/230:1+Math.min(3,(h-230)/770)+rocky*1.95))
 return palette.copy(colors[Math.floor(t)]!).lerp(colors[Math.ceil(t)]!,t%1)
   .multiplyScalar(.98+.065*Math.sin(i*.17+j*.09)*Math.cos(j*.13-i*.24))
}
type Patch={col:number;row:number;span:number;step:number}
type Inputs=Patch&{data:Int16Array;coast:Uint8Array;windows:readonly WindowData[];hole?:WindowData;material:MeshStandardMaterial}
const Tile=memo(function Tile({col,row,span,step,data,coast,windows,hole,material}:Inputs){
 const geo=useMemo(()=>{
 const vertices:number[]=[],rgb:number[]=[],indices:number[]=[],w=span/step+1
 const land=(u:number,v:number)=>{const k=Math.round(v)*grid.cols+Math.round(u);return !!(coast[k>>3]!&(1<<(k%8)))}
 for(let j=row;j<=row+span;j+=step)for(let i=col;i<=col+span;i+=step){
  const lon=grid.west+i*dx,lat=grid.north-j*dy,{x,z}=project(lon,lat),h=surface(data,windows,lon,lat)
  vertices.push(x,land(i,j)?Math.max(.008,visualHeight(h)):-.12,z)
  const sx=surface(data,windows,lon+dx*step,lat)-h,sz=surface(data,windows,lon,lat-dy*step)-h
  const c=tint(h,Math.hypot(sx,sz)/(step*580),i,j);rgb.push(c.r,c.g,c.b)
  if(i===col||j===row||(hole&&inside(hole,i-step/2,j-step/2)))continue
  if(!land(i,j)&&!land(i-step,j)&&!land(i,j-step)&&!land(i-step,j-step))continue
  const k=vertices.length/3-1;indices.push(k-w-1,k-1,k-w,k-1,k,k-w)
 }
 const g=new BufferGeometry();g.setAttribute('position',new Float32BufferAttribute(vertices,3));g.setAttribute('color',new Float32BufferAttribute(rgb,3));g.setIndex(indices);g.computeVertexNormals();return g
 },[col,row,span,step,data,coast,windows,hole])
 useEffect(()=>()=>geo.dispose(),[geo])
 return <mesh geometry={geo} material={material}/>
})
const empty:WindowData[]=[]
export function Terrain({data,coast,step,near,windows}:{data:Int16Array;coast:Uint8Array;step:number;near:[number,number];windows:WindowData[]}){
 const material=useMemo(()=>{
  const m=new MeshStandardMaterial({vertexColors:true,roughness:.96})
  m.onBeforeCompile=s=>{
   s.vertexShader='varying vec3 landPos;\n'+s.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\n landPos=position;')
   s.fragmentShader='varying vec3 landPos;\n'+s.fragmentShader.replace('#include <color_fragment>',`#include <color_fragment>
    vec2 p=landPos.xz; float grain=sin(17.3*p.x+3.2*sin(8.1*p.y))*sin(14.*p.y+2.*sin(6.3*p.x));
    vec2 fields=abs(fract(mat2(.93,.36,-.36,.93)*p*vec2(7.,11.))-.5);
    float levee=smoothstep(.41,.49,max(fields.x,fields.y));
    diffuseColor.rgb*=1.+.07*grain+(.04-.12*levee)*(1.-smoothstep(.02,.09,landPos.y));`)
  };return m
 },[])
 useEffect(()=>()=>material.dispose(),[material])
 const tiles=[]
 for(let row=0;row<640;row+=64)for(let col=0;col<384;col+=64){
  const {x,z}=project(grid.west+dx*(col+32),grid.north-dy*(row+32))
  const lod=Math.hypot(x-near[0],z-near[1])<8?step:Math.max(4,step)
  const hole=windows[0];const intersects=hole&&col<hole.col+hole.span&&col+64>hole.col&&row<hole.row+hole.span&&row+64>hole.row
  tiles.push(<Tile key={row+':'+col} data={data} coast={coast} step={intersects?1:lod} row={row} col={col} span={64} windows={empty} hole={intersects?hole:undefined} material={material}/>)
 }
 return <>{tiles}{windows.map((w,i)=><Tile {...w} key={w.file} data={data} coast={coast} step={1/w.sub} windows={windows} hole={windows[i+1]} material={material}/>)}</>
}
