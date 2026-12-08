import {useEffect,useMemo,useRef} from 'react'
import {useFrame} from '@react-three/fiber'
import {type ShaderMaterial,EquirectangularReflectionMapping} from 'three'
import {makeTexture} from '../texture'

const noise=`
float hash(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
float noise2(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+1.),f.x),f.y);}
float mist(vec2 p){float s=0.;float w=.54;for(int i=0;i<5;i++){s+=w*noise2(p);p=mat2(.82,.57,-.57,.82)*p*2.08+7.1;w*=.5;}return s;}
`
export function CloudLayer({height,veil,opacity=1}:{height:number;veil:boolean;opacity?:number}){
 const uniforms=useMemo(()=>({time:{value:0},veil:{value:veil?1:0},opacity:{value:opacity}}),[veil,opacity])
 const shader=useRef<ShaderMaterial>(null)
 useFrame((_,dt)=>{if(shader.current)shader.current.uniforms.time!.value+=Math.min(dt,.1)})
 return <mesh position={[0,height,0]} rotation={[-Math.PI/2,0,0]} raycast={()=>null}>
 <planeGeometry args={[180,180]}/><shaderMaterial ref={shader} transparent={veil} depthWrite={!veil} uniforms={uniforms}
 vertexShader="varying vec2 xy;void main(){xy=position.xy;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}"
 fragmentShader={noise+`
 uniform float time;uniform float veil;uniform float opacity;varying vec2 xy;
 void main(){vec2 p=xy*.22+time*vec2(.012,.006)+veil*5.7;
 vec2 drift=vec2(mist(p*.52),mist(p*.49+8.3))*.94;
 float a=mist(p*.85+drift),b=mist(p*.85+drift+vec2(-.08,.06));
 float rim=clamp((a-b)*3.4,-.12,.22);
 vec3 col=mix(vec3(.54,.61,.64),vec3(.83,.86,.85),smoothstep(.20,.79,a)+rim*.55);
 col=mix(col,vec3(.69,.75,.75),smoothstep(28.,83.,length(xy)));gl_FragColor=vec4(col,veil>.5?smoothstep(.36,.83,a)*.76*opacity:1.);}`}/></mesh>
}
export function Atmosphere({layers,paintedBackdrop=false}:{layers:number;paintedBackdrop?:boolean}){
 const sky=useMemo(()=>{const t=makeTexture(256,128,ctx=>{
 const g=ctx.createLinearGradient(0,0,0,128);g.addColorStop(0,'#405457');g.addColorStop(.4,'#a1b6b8');g.addColorStop(.55,'#d7d9c8');g.addColorStop(1,'#777e76');ctx.fillStyle=g;ctx.fillRect(0,0,256,128)
 });t.mapping=EquirectangularReflectionMapping;return t},[])
 useEffect(()=>()=>sky.dispose(),[sky])
 return <>
  <primitive attach="environment" object={sky}/>
  <fog attach="fog" args={['#b1c4c7',12,36]}/>
  {!paintedBackdrop&&<>
   <color attach="background" args={['#b5c2c2']}/>
   <CloudLayer height={-6.1} veil={false}/>
   {layers>1&&<CloudLayer height={-4.0} veil/>}
   {layers>2&&<CloudLayer height={-3.38} veil/>}
  </>}
 </>
}
