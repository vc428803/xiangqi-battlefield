import {useEffect,useMemo} from 'react'
import {useFrame} from '@react-three/fiber'
import {useTexture} from '@react-three/drei'
import {InstancedBufferAttribute,InstancedMesh,Object3D,PlaneGeometry,Sphere,ShaderMaterial,SRGBColorSpace,Vector3,type Texture} from 'three'
import type {registry} from '../../src/game/cultivation/pieceBatch'
import {cuePhase,sector,demo} from './angles'

const still=cuePhase(0)
const columns=2
function pixels(texture:Texture){
  const image=texture.image as HTMLImageElement
  const c=document.createElement('canvas');c.width=image.width;c.height=image.height
  const ctx=c.getContext('2d')!;ctx.drawImage(image,0,0)
  const rgba=ctx.getImageData(0,0,c.width,c.height).data
  return {width:c.width,height:c.height,alpha:Uint8Array.from({length:c.width*c.height},(_,i)=>rgba[i*4+3]!)}
}
function batch(textures:Texture[],directions:4|8){
  const geo=new PlaneGeometry(.535,.855,8,14).translate(0,.855*(.5-.025),0)
  const frames=new InstancedBufferAttribute(new Float32Array(32*4),4)
  const states=new InstancedBufferAttribute(new Float32Array(32*4),4)
  geo.setAttribute('frame',frames);geo.setAttribute('state',states)
  const material=new ShaderMaterial({uniforms:{red:{value:textures[0]},black:{value:textures[1]},redDiag:{value:textures[2]??textures[0]},blackDiag:{value:textures[3]??textures[1]},time:{value:0}},
    vertexShader:`attribute vec4 frame,state; varying vec2 st; varying vec4 f,s; uniform float time;
    void main(){st=uv;f=frame;s=state;vec3 p=position;
      float breathing=sin(time*1.55+frame.w);
      float torso=smoothstep(.43,.65,uv.y)*(1.-smoothstep(.76,.88,uv.y));
      float cloth=(1.-smoothstep(.2,.52,uv.y))*sin(uv.y*11.+time*1.8+frame.w);
      p.x+=.0028*cloth+.002*breathing*torso+.012*state.y*torso;
      p.z+=.005*breathing*torso+.014*state.y*torso;
      gl_Position=projectionMatrix*modelViewMatrix*instanceMatrix*vec4(p,1.);}`,
    fragmentShader:`varying vec2 st; varying vec4 f,s; uniform sampler2D red,black,redDiag,blackDiag;uniform float time;
    void main(){vec2 uv=(st+vec2(mod(f.x,2.),1.-floor(f.x/2.)))*.5;
    vec4 c=f.z>.5?(f.y>.5?texture2D(blackDiag,uv):texture2D(redDiag,uv)):(f.y>.5?texture2D(black,uv):texture2D(red,uv));
    float grain=fract(sin(dot(floor(st*vec2(400.,640.)),vec2(12.9898,78.233)))*43758.5453);
    if(s.w<grain || c.a<.38)discard;
    float metal=smoothstep(.1,.27,c.r-c.b)*smoothstep(.44,.78,st.y);
    c.rgb+=metal*(.025+.18*s.y)*pow(max(0.,cos(st.x*10.+time*2.)),8.);
    c.rgb=mix(c.rgb,vec3(1.,.83,.51),.12*s.x+.65*s.z);
    gl_FragColor=vec4(c.rgb,1.);
    #include <colorspace_fragment>
    }`})
  const mesh=new InstancedMesh(geo,material,32);mesh.count=0;mesh.frustumCulled=false;mesh.boundingSphere=new Sphere(new Vector3(),12)
  const ids:string[]=[],last=new Map<string,number>(),raster=textures.filter((_,i)=>i%2===0).map(pixels)
  const raycast=mesh.raycast.bind(mesh)
  mesh.raycast=(ray,hits)=>{
    const candidates:typeof hits=[];raycast(ray,candidates)
    for(const hit of candidates){
      const n=hit.instanceId,uv=hit.uv
      if(n===undefined||!uv||states.getW(n)<.5)continue
      const tile=frames.getX(n),img=raster[frames.getZ(n)]!
      const x=Math.min(img.width-1,Math.floor((tile%columns+uv.x)*img.width/2))
      const y=Math.min(img.height-1,Math.floor((Math.floor(tile/2)+1-uv.y)*img.height/2))
      if(img.alpha[y*img.width+x]!>97)hits.push(hit)
    }
  }
  const freeze=new URLSearchParams(location.search).get('view')==='depth'
  const anchor=new Object3D(),position=new Vector3()
  function update(eye:Vector3,entries:ReturnType<typeof registry>,gallery:boolean,stress:boolean,selected:string){
    let n=0
    const time=freeze?0:performance.now()*.001;material.uniforms.time!.value=time
    for(const {piece,body} of entries.anchors.values()){
      if(!stress&&piece.type!=='GENERAL')continue
      body.getWorldPosition(position)
      const yaw=Math.atan2(eye.x-position.x,eye.z-position.z)
      const heading=gallery?0:piece.faction==='red'?Math.PI:0
      const tile=sector(yaw-heading,directions,last.get(piece.id))
      last.set(piece.id,tile);ids[n]=piece.id
      const action=piece.id===demo.id?cuePhase(time-demo.start):still
      anchor.position.copy(position);anchor.position.y+=.086
      anchor.rotation.order='YXZ';anchor.rotation.y=yaw
      // A limited pitch correction preserves height in the elevated home view.
      anchor.rotation.x=-Math.min(.35,Math.max(0,Math.atan2(eye.y-position.y,Math.hypot(eye.x-position.x,eye.z-position.z))*.50))
      anchor.updateMatrix();mesh.setMatrixAt(n,anchor.matrix)
      frames.setXYZW(n,directions===8?Math.floor(tile/2):tile,piece.faction==='black'?1:0,directions===8?tile%2:0,piece.position.column+piece.position.row*9)
      states.setXYZW(n,selected===piece.id?1:0,action.spell,action.hit,action.opacity);n++
    }
    mesh.count=n;mesh.instanceMatrix.needsUpdate=true;frames.needsUpdate=true;states.needsUpdate=true
    if(n)document.documentElement.dataset.painted=String(n)
  }
  return {mesh,ids,update,dispose(){mesh.dispose();geo.dispose();material.dispose()}}
}
export function PaintedActors({entries,gallery,stress,selected,select,directions}:{entries:ReturnType<typeof registry>;gallery:boolean;stress:boolean;selected:string;select:(id:string)=>void;directions:4|8}){
  const urls=useMemo(()=>['cardinal',...(directions===8?['diagonal']:[])].flatMap(k=>['red','black'].map(s=>'/fixtures/ink/'+k+'-'+s+'.webp')),[directions])
  const textures=useTexture(urls)
  const art=useMemo(()=>{textures.forEach(t=>{t.colorSpace=SRGBColorSpace});return batch(textures,directions)},[textures,directions])
  useEffect(()=>()=>art.dispose(),[art])
  useFrame(({camera})=>art.update(camera.position,entries,gallery,stress,selected))
  return <primitive object={art.mesh} dispose={null} onClick={(e:{instanceId:number;stopPropagation:()=>void})=>{const id=art.ids[e.instanceId];if(id){e.stopPropagation();select(id)}}}/>
}
