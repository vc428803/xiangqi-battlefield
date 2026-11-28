import {useEffect,useMemo,useRef} from 'react'
import {useFrame} from '@react-three/fiber'
import {ShaderMaterial,DataTexture,RedFormat,LinearFilter,Vector4} from 'three'
import {grid,project} from './geo'

function shoreMap(coast:Uint8Array){
 const {cols,rows}=grid, d=new Uint8Array(cols*rows)
 for(let k=0;k<d.length;k++)d[k]=coast[k>>3]!&(1<<(k%8))?0:255
 for(let k=0;k<d.length;k++){
  if(k%cols)d[k]=Math.min(d[k]!,1+d[k-1]!)
  if(k>=cols)d[k]=Math.min(d[k]!,1+d[k-cols]!)
 }
 for(let k=d.length-1;k>=0;k--){
  if(k%cols!==cols-1)d[k]=Math.min(d[k]!,1+d[k+1]!)
  if(k+cols<d.length)d[k]=Math.min(d[k]!,1+d[k+cols]!)
 }
 const t=new DataTexture(d,cols,rows,RedFormat);t.magFilter=t.minFilter=LinearFilter;t.needsUpdate=true;return t
}
export function Sea({coast}:{coast:Uint8Array}){
 const shader=useRef<ShaderMaterial>(null)
 const uniforms=useMemo(()=>{const a=project(grid.west,grid.north),b=project(grid.east,grid.south)
  return {shore:{value:shoreMap(coast)},extent:{value:new Vector4(a.x,a.z,b.x-a.x,b.z-a.z)},time:{value:0}}
 },[coast])
 useEffect(()=>()=>uniforms.shore.value.dispose(),[uniforms])
 useFrame((_,dt)=>{if(shader.current)shader.current.uniforms.time!.value+=Math.min(dt,.08)})
 return <mesh position={[0,-.035,0]} rotation={[-Math.PI/2,0,0]}><planeGeometry args={[450,450]}/>
 <shaderMaterial ref={shader} uniforms={uniforms} vertexShader="varying vec2 p;void main(){p=vec2(position.x,-position.y);gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}"
 fragmentShader={`varying vec2 p;uniform sampler2D shore;uniform vec4 extent;uniform float time;
 void main(){vec2 uv=(p-extent.xy)/extent.zw;float dist=texture2D(shore,uv).r*255.+length(max(max(-uv,uv-1.),0.))*350.;
 float drift=sin(p.x*.67+sin(p.y*.39));float waves=sin(p.y*20.+drift*4.+time*.85)*.5+.5;
 vec3 c=mix(vec3(.018,.094,.14),vec3(.036,.22,.26),.45+.35*sin(p.x*.21+p.y*.28));
 c=mix(c,vec3(.16,.47,.43),exp(-dist*.12)*.85);
 float foam=(.5+.5*cos(dist*4.-time+drift))*exp(-dist*.92);
 c+=vec3(.28,.29,.22)*foam+vec3(.12,.17,.16)*pow(waves,12.)*(.25+.22*drift);
 gl_FragColor=vec4(c,1.);}`}/></mesh>
}
