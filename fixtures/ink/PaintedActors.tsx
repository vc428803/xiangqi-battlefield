import {useEffect,useMemo} from 'react'
import {useFrame} from '@react-three/fiber'
import {useTexture} from '@react-three/drei'
import {InstancedBufferAttribute,InstancedMesh,Object3D,PlaneGeometry,Sphere,ShaderMaterial,SRGBColorSpace,Vector3,type Texture} from 'three'
import type {registry} from '../../src/game/cultivation/pieceBatch'
import {cuePhase,sector,demo} from './angles'

const still=cuePhase(0)
const columns=2
const hitMasks=new WeakMap<HTMLImageElement,{width:number;height:number;alpha:Uint8Array}>()
function pixels(texture:Texture){
  const image=texture.image as HTMLImageElement
  const cached=hitMasks.get(image)
  if(cached)return cached
  const c=document.createElement('canvas');c.width=image.width;c.height=image.height
  const ctx=c.getContext('2d')!;ctx.drawImage(image,0,0)
  const rgba=ctx.getImageData(0,0,c.width,c.height).data
  const alpha=new Uint8Array(c.width*c.height)
  for(let i=0;i<alpha.length;i++)alpha[i]=rgba[i*4+3]!
  const mask={width:c.width,height:c.height,alpha}
  hitMasks.set(image,mask)
  return mask
}
function batch(textures:Texture[],directions:4|8,role?:import('../../src/game/pieces').PieceType){
  const masks=role?textures[2]:null
  const maps=role?[textures[0]!,textures[0]!,textures[1]!,textures[1]!]:textures
  const geo=new PlaneGeometry(role ? .733 : .535,.855,8,14).translate(0,.855*(.5-.025),0)
  const frames=new InstancedBufferAttribute(new Float32Array(32*4),4)
  const daylight=new InstancedBufferAttribute(new Float32Array(32),1)
  geo.setAttribute('daylight',daylight)
  const states=new InstancedBufferAttribute(new Float32Array(32*4),4)
  geo.setAttribute('frame',frames);geo.setAttribute('state',states)
  const material=new ShaderMaterial({uniforms:{cloth:{value:masks??maps[0]},red:{value:maps[0]},black:{value:maps[1]},redDiag:{value:maps[2]??maps[0]},blackDiag:{value:maps[3]??maps[1]},time:{value:0}},
    vertexShader:`attribute vec4 frame,state;attribute float daylight;varying float lightMix; varying vec2 st; varying vec4 f,s; uniform float time;
    void main(){st=uv;lightMix=daylight;f=frame;s=state;vec3 p=position;
      float breathing=sin(time*1.55+frame.w);
      float torso=smoothstep(.43,.65,uv.y)*(1.-smoothstep(.76,.88,uv.y));
      float cloth=(1.-smoothstep(.2,.52,uv.y))*sin(uv.y*11.+time*1.8+frame.w);
      p.x+=.0028*cloth+.002*breathing*torso+.012*state.y*torso;
      p.z+=.005*breathing*torso+.014*state.y*torso;
      gl_Position=projectionMatrix*modelViewMatrix*instanceMatrix*vec4(p,1.);}`,
    fragmentShader:`varying float lightMix;varying vec2 st; varying vec4 f,s; uniform sampler2D cloth,red,black,redDiag,blackDiag;uniform float time;
    void main(){float tile=floor(f.x+.5);vec2 uv=(st+vec2(mod(tile,2.),1.-floor(tile/2.)))*.5;
    vec4 c=f.z>.5?(f.y>.5?texture2D(blackDiag,uv):texture2D(redDiag,uv)):(f.y>.5?texture2D(black,uv):texture2D(red,uv));
    ${role?`if(f.y>.5){
      vec2 weights=texture2D(cloth,uv).rg;
      float weave=f.z>.5?weights.g:weights.r;
      float luminance=dot(c.rgb,vec3(.28,.55,.17));
      c.rgb=mix(c.rgb,luminance*vec3(.30,.63,.88),weave);
    }`:''}
    float grain=fract(sin(dot(floor(st*vec2(400.,640.)),vec2(12.9898,78.233)))*43758.5453);
    if(s.w<grain || c.a<.38)discard;
    c.rgb*=mix(vec3(1.),vec3(.91,.96,1.02),lightMix);
    float metal=smoothstep(.1,.27,c.r-c.b)*smoothstep(.44,.78,st.y);
    c.rgb+=metal*(.025+.18*s.y)*pow(max(0.,cos(st.x*10.+time*2.)),8.);
    c.rgb=mix(c.rgb,vec3(1.,.83,.51),.12*s.x+.65*s.z);
    gl_FragColor=vec4(c.rgb,1.);
    #include <colorspace_fragment>
    }`})
  const mesh=new InstancedMesh(geo,material,32);mesh.count=0;mesh.frustumCulled=false;mesh.boundingSphere=new Sphere(new Vector3(),12)
  const ids:string[]=[],last=new Map<string,number>(),raster=maps.filter((_,i)=>i%2===0).map(pixels)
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
      if(role?piece.type!==role:!stress&&piece.type!=='GENERAL')continue
      body.getWorldPosition(position)
      const yaw=gallery&&role?Math.atan2(eye.x,eye.z):Math.atan2(eye.x-position.x,eye.z-position.z)
      const heading=gallery?(body.parent?.rotation.y??0):piece.faction==='red'?Math.PI:0
      const tile=sector(yaw-heading,directions,last.get(piece.id))
      last.set(piece.id,tile);ids[n]=piece.id
      const action=piece.id===demo.id?cuePhase(time-demo.start):still
      anchor.position.copy(position);anchor.position.y+=.086
      anchor.rotation.order='YXZ';anchor.rotation.y=yaw
      // A limited pitch correction preserves height in the elevated home view.
      anchor.rotation.x=-Math.min(.35,Math.max(0,Math.atan2(eye.y-position.y,Math.hypot(eye.x-position.x,eye.z-position.z))*.50))
      body.getWorldScale(anchor.scale);daylight.setX(n,role&&!gallery?.45+.35*Math.cos(yaw-.65):0);anchor.updateMatrix();mesh.setMatrixAt(n,anchor.matrix)
      frames.setXYZW(n,directions===8?Math.floor(tile/2):tile,piece.faction==='black'?1:0,directions===8?tile%2:0,piece.position.column+piece.position.row*9)
      states.setXYZW(n,selected===piece.id?1:0,action.spell,action.hit,action.opacity);n++
    }
    mesh.count=n;mesh.instanceMatrix.needsUpdate=true;frames.needsUpdate=true;states.needsUpdate=true;daylight.needsUpdate=true
    if(n)document.documentElement.dataset[role?'ink'+role:'painted']=String(n)
  }
  return {mesh,ids,update,dispose(){mesh.dispose();geo.dispose();material.dispose()}}
}
export function PaintedActors({entries,gallery,stress,selected,select,directions,role}:{role?:import('../../src/game/pieces').PieceType;entries:ReturnType<typeof registry>;gallery:boolean;stress:boolean;selected:string;select:(id:string)=>void;directions:4|8}){
  const urls=useMemo(()=>role?['cardinal-red.webp','diagonal-red.webp','cloth.png'].map(file=>'/fixtures/sects/atlas/'+role+'/'+file):
    ['cardinal',...(directions===8?['diagonal']:[])].flatMap(k=>['red','black'].map(s=>'/fixtures/ink/'+k+'-'+s+'.webp')),[directions,role])
  const textures=useTexture(urls)
  const art=useMemo(()=>{
    textures.forEach((t,i)=>{if(!role||i<2)t.colorSpace=SRGBColorSpace})
    return batch(textures,directions,role)
  },[textures,directions,role])
  useEffect(()=>()=>art.dispose(),[art])
  useFrame(({camera})=>art.update(camera.position,entries,gallery,stress,selected))
  return <primitive object={art.mesh} dispose={null} onClick={(e:{instanceId:number;stopPropagation:()=>void})=>{const id=art.ids[e.instanceId];if(id){e.stopPropagation();select(id)}}}/>
}
