import {memo,useEffect,useMemo} from 'react'
import {BufferGeometry,Color,Float32BufferAttribute} from 'three'
import {grid,project,visualHeight,relief} from './geo'

function terrainMesh(data:Int16Array,coast:Uint8Array,step:number,col:number,row:number){
 const vertices:number[]=[],colors:number[]=[],indices:number[]=[]
 const palette=['#b9b776','#82995b','#446f54','#496b59','#737b6b','#a8a79b'].map(c=>new Color(c))
 const color=new Color()
 const land=(idx:number)=>Boolean(coast[idx>>3]! & (1<<(idx%8)))
 const width=64/step+1
 for(let j=row;j<=row+64;j+=step)for(let i=col;i<=col+64;i+=step){
   const lon=grid.west+(grid.east-grid.west)*i/(grid.cols-1),lat=grid.north-(grid.north-grid.south)*j/(grid.rows-1)
   const {x,z}=project(lon,lat),h=data[j*grid.cols+i]!,slope=Math.abs(data[j*grid.cols+Math.min(i+1,grid.cols-1)]!-h)
   vertices.push(x,land(j*grid.cols+i)?Math.max(.008,visualHeight(h)):-.14,z)
   const level=h<relief.plain?Math.max(0,h)/relief.plain:h<relief.forest?1+(h-relief.plain)/(relief.forest-relief.plain)*1.8:2.8+(h-relief.forest)/1400
   const value=Math.min(4.95,level+Math.min(.6,slope/220))
   color.copy(palette[Math.floor(value)]!).lerp(palette[Math.ceil(value)]!,value%1)
   const field=h>2&&h<110?(Math.sin(i*.92+j*.28)*Math.cos(j*.7)>.15?1.12:.96):1
   colors.push(color.r*field,color.g*field,color.b*field)
   if(i===col||j===row)continue
   const k=vertices.length/3-1
   if(land(j*grid.cols+i)||land(j*grid.cols+i-step)||land((j-step)*grid.cols+i)||land((j-step)*grid.cols+i-step))
     indices.push(k-width-1,k-1,k-width,k-1,k,k-width)
 }
 const g=new BufferGeometry();g.setAttribute('position',new Float32BufferAttribute(vertices,3));g.setAttribute('color',new Float32BufferAttribute(colors,3))
 g.setIndex(indices);g.computeVertexNormals();return g
}
const Tile=memo(function Tile({data,coast,step,col,row}:{data:Int16Array;coast:Uint8Array;step:number;col:number;row:number}){
 const geo=useMemo(()=>terrainMesh(data,coast,step,col,row),[data,coast,step,col,row])
 useEffect(()=>()=>geo.dispose(),[geo])
 return <mesh geometry={geo}><meshStandardMaterial vertexColors roughness={.93}/></mesh>
})
export function Terrain({data,coast,step,near}:{data:Int16Array;coast:Uint8Array;step:number;near:[number,number]}){
 const tiles=[]
 for(let row=0;row<640;row+=64)for(let col=0;col<384;col+=64){
  const {x,z}=project(grid.west+(grid.east-grid.west)*(col+32)/384,grid.north-(grid.north-grid.south)*(row+32)/640)
  const lod=Math.hypot(x-near[0],z-near[1])<8?step:Math.max(4,step)
  tiles.push(<Tile key={row+':'+col} data={data} coast={coast} step={lod} row={row} col={col}/>)
 }
 return <>{tiles}</>
}
export function Sea(){
 return <mesh rotation={[-Math.PI/2,0,0]} position={[0,-.04,0]}><planeGeometry args={[450,450]}/>
 <shaderMaterial vertexShader={`varying vec2 sea; void main(){sea=position.xy; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`}
 fragmentShader={`varying vec2 sea;void main(){float s=sin(sea.y*12.+sin(sea.x*.8)*2.+sin(sea.x*3.))*.5+.5;
 float r=sin(sea.y*.3+sea.x*.18)*.5+.5;vec3 c=mix(vec3(.024,.15,.19),vec3(.055,.29,.31),r*.65+s*.18);gl_FragColor=vec4(c,1.);}`}/></mesh>
}
