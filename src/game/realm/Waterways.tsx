import {useFrame} from '@react-three/fiber'
import type {ShaderMaterial} from 'three'
import {useMemo,useRef} from 'react'
const vert='varying vec2 st; void main(){st=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}'
const frag=`
uniform float t; uniform float fall;varying vec2 st;
void main(){
 vec2 p=st;float x=mix(p.x*19.,p.y*14.,fall),y=mix(p.y,p.x,fall);
 float uv=x+mix(-1.,1.,fall)*t*.67;float curl=.23*sin(uv*1.6+.65*sin(uv*2.7))+.09*sin(uv*4.-t);
 float energy=0.;for(int i=0;i<5;i++){float f=float(i);float wave=.5+curl*sin(f+.9)+.22*sin(uv*1.2+f*1.7+t*.2);energy+=exp(-abs(y-wave)*105.)*(.64+.36*sin(uv+f));}
 float grain=sin(x*9.+sin(y*30.+t)+t)*.035;
 vec3 col=mix(vec3(.083,.30,.31),vec3(.43,.77,.74),.38+.35*sin(uv*.7+y*4.)+grain);
 float glint=smoothstep(.35,.94,sin(uv*.64+t*.16)*.5+.5);
 col+=vec3(.47,.67,.65)*min(energy,1.2)*(.4+.6*glint);
 if(fall>.5){
   float threads=sin(y*85.+3.*sin(x*.6+t)+2.*sin(y*33.));
   col=mix(vec3(.37,.66,.68),vec3(.85,.97,.94),smoothstep(-.6,.94,threads)*(.65+.22*sin(x*.9+t)));
 }
 float edge=smoothstep(0.,.05,y)*smoothstep(0.,.05,1.-y);
 gl_FragColor=vec4(col,mix(.89,.61,fall)*edge);
}`
export function Stream({fall=false}:{fall?:boolean}){
 const uniforms=useMemo(()=>({t:{value:0},fall:{value:fall?1:0}}),[fall])
 const shader=useRef<ShaderMaterial>(null)
 useFrame((_,dt)=>{if(shader.current)shader.current.uniforms.t!.value+=Math.min(dt,.1)})
 return <shaderMaterial ref={shader} uniforms={uniforms} vertexShader={vert} fragmentShader={frag} transparent depthWrite={false} side={2}/>
}
export function River(){
 return <mesh raycast={()=>null} position={[0,-.12,0]} rotation={[-Math.PI/2,0,0]}><planeGeometry args={[12.04,.79]}/><Stream/></mesh>
}
