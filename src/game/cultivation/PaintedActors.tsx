import {useEffect,useMemo} from 'react'
import {useFrame} from '@react-three/fiber'
import {useTexture} from '@react-three/drei'
import {InstancedBufferAttribute,InstancedMesh,Matrix4,Object3D,PlaneGeometry,Quaternion,Sphere,ShaderMaterial,SRGBColorSpace,Vector3,type Texture} from 'three'
import type {registry} from './pieceBatch'
import {sector} from './sector'
import {containsPixel,packHitMask} from './hitMask'
import {clearUploadedRange,markInstanceChanged,setInstanceValue,setInstanceVector4} from './instanceUpdates'

const still={spell:0,hit:0,opacity:1}
type Cue=(id:string,time:number)=>typeof still
const columns=2
const hitMasks=new WeakMap<HTMLImageElement,{width:number;height:number;alpha:Uint8Array}>()
function pixels(texture:Texture){
  const image=texture.image as HTMLImageElement
  const cached=hitMasks.get(image)
  if(cached)return cached
  const c=document.createElement('canvas');c.width=image.width;c.height=image.height
  const ctx=c.getContext('2d')!;ctx.drawImage(image,0,0)
  const rgba=ctx.getImageData(0,0,c.width,c.height).data
  const alpha=packHitMask(rgba)
  const mask={width:c.width,height:c.height,alpha}
  c.width=0;c.height=0
  hitMasks.set(image,mask)
  return mask
}
function batch(textures:Texture[],directions:4|8,role?:import('../pieces').PieceType){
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
  for(const attribute of [mesh.instanceMatrix,frames,states,daylight])attribute.onUpload(clearUploadedRange)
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
      if(containsPixel(img.alpha,y*img.width+x))hits.push(hit)
    }
  }

  const anchor=new Object3D(),position=new Vector3(),orientation=new Quaternion()
  anchor.rotation.order='YXZ'
  const previousEye=new Vector3()
  let previousGallery:boolean|undefined
  const poses:{world:Matrix4;heading:number;tile:number}[]=[]
  function update(eye:Vector3,entries:ReturnType<typeof registry>,gallery:boolean,stress:boolean,selected:string,time:number,cue?:Cue){
    let n=0
    material.uniforms.time!.value=time
    const viewChanged=previousGallery!==gallery||!previousEye.equals(eye)
    previousEye.copy(eye);previousGallery=gallery
    for(const {piece,body} of entries.anchors.values()){
      if(role?piece.type!==role:!stress&&piece.type!=='GENERAL')continue
      body.updateWorldMatrix(true,false)
      const heading=gallery?(body.parent?.rotation.y??0):piece.faction==='red'?Math.PI:0
      const pose=poses[n]??={world:new Matrix4(),heading,tile:0}
      if(viewChanged||ids[n]!==piece.id||heading!==pose.heading||!pose.world.equals(body.matrixWorld)){
        body.matrixWorld.decompose(position,orientation,anchor.scale)
        const yaw=gallery&&role?Math.atan2(eye.x,eye.z):Math.atan2(eye.x-position.x,eye.z-position.z)
        const tile=sector(yaw-heading,directions,last.get(piece.id))
        last.set(piece.id,tile)
        anchor.position.copy(position);anchor.position.y+=.086
        anchor.rotation.y=yaw
        anchor.rotation.x=-Math.min(.35,Math.max(0,Math.atan2(eye.y-position.y,Math.hypot(eye.x-position.x,eye.z-position.z))*.50))
        anchor.updateMatrix();mesh.setMatrixAt(n,anchor.matrix)
        markInstanceChanged(mesh.instanceMatrix,n)
        setInstanceValue(daylight,n,role&&!gallery?.45+.35*Math.cos(yaw-.65):0)
        pose.world.copy(body.matrixWorld);pose.heading=heading;pose.tile=tile
        ids[n]=piece.id
      }
      const tile=pose.tile
      const action=cue?.(piece.id,time)??still
      setInstanceVector4(frames,n,directions===8?Math.floor(tile/2):tile,piece.faction==='black'?1:0,directions===8?tile%2:0,piece.position.column+piece.position.row*9)
      setInstanceVector4(states,n,selected===piece.id?1:0,action.spell,action.hit,action.opacity)
      n++
    }
    if(import.meta.env.DEV&&mesh.count!==n)document.documentElement.dataset[role?'ink'+role:'painted']=String(n)
    ids.length=n;mesh.count=n
  }
  return {mesh,ids,update,dispose(){mesh.dispose();geo.dispose();material.dispose()}}
}
export interface PaintedProps {
  entries:ReturnType<typeof registry>;gallery:boolean;selected:string;select:(id:string)=>void
  role?:import('../pieces').PieceType;stress?:boolean;directions?:4|8
  legacyUrls?:string[];cue?:Cue;idle?:boolean
}
export function PaintedActors({entries,gallery,selected,select,role,legacyUrls,stress=false,directions=8,cue,idle=true}:PaintedProps){
  const urls=useMemo(()=>legacyUrls??['cardinal-red.webp','diagonal-red.webp','cloth.png'].map(file=>import.meta.env.BASE_URL+'portraits/'+role+'/'+file),[role,legacyUrls])
  const textures=useTexture(urls)
  const art=useMemo(()=>{
    textures.forEach((t,i)=>{if(!role||i<2)t.colorSpace=SRGBColorSpace})
    return batch(textures,directions,role)
  },[textures,directions,role])
  useEffect(()=>()=>art.dispose(),[art])
  useFrame(({camera})=>art.update(camera.position,entries,gallery,stress,selected,idle?performance.now()*.001:0,cue))
  return <primitive object={art.mesh} dispose={null} onClick={(e:{instanceId:number;stopPropagation:()=>void})=>{const id=art.ids[e.instanceId];if(id){e.stopPropagation();select(id)}}}/>
}
