import {Group,Mesh} from 'three'
import {useEffect,useLayoutEffect,useRef,useState,useContext} from 'react'
import {useFrame,useThree} from '@react-three/fiber'
import {ArtContext} from '../../src/game/assets/catalog'
import {AssetModel} from '../../src/game/assets/AssetModel'
import {assetCache} from '../../src/game/assets/cache'
import {useAssetUrl} from '../../src/game/assets/useAsset'
import {boardLevel,type DetailLevel} from '../../src/game/assets/lod'
import {PieceModel} from '../../src/game/PieceModel'
import type {Piece} from '../../src/game/pieces'
import {ANIMATION_MS} from '../../src/store/gameStore'

const forced=new URLSearchParams(location.search).get('lod')
const query=new URLSearchParams(location.search)
const boardAssets=['gate',...(location.pathname.endsWith('/spirit-master.html') && query.get('stress')==='32'?[]:['advisor','sword','rider','wanderer']),...(query.get('mode')==='A'?['master']:[])].map(kind=>'/models/cultivation/lod/'+kind+(query.get('quality')==='low'?'-2.glb':'-1.glb'))
export function Candidate({piece,gallery}:{piece:Piece;gallery:boolean}){
  const {quality}=useContext(ArtContext)
  const [level,setLevel]=useState<DetailLevel>(gallery?0:quality==='low'?2:1)
  useFrame(({camera})=>{
    if(gallery||forced&&forced!=='auto')return
    const next=boardLevel(camera.position.length(),quality,level)
    if(next!==level)setLevel(next)
  })
  const detail=forced&&['0','1','2'].includes(forced)?Number(forced):level
  const display=useRef<Group>(null)
  const scene=useAssetUrl('/fixtures/art033/lod/master-'+detail+'.glb')
  useEffect(()=>{if(scene)document.documentElement.dataset.candidate=String(detail)},[scene,detail])
  useLayoutEffect(()=>{
    // Convex shadow hulls light the board, while facial recesses already carry baked AO.
    display.current?.traverse(o=>{
      if(o instanceof Mesh && 'name' in o.material && (o.material as import('three').Material).name==='Face')o.receiveShadow=false
    })
  },[scene,piece.faction])
  return scene?<group ref={display} position-y={.085} rotation-y={gallery?.08:piece.faction==='red'?Math.PI+.22:.22}>
    <AssetModel scene={scene} faction={piece.faction} idle={false}/></group>:<PieceModel piece={piece} rules="CULTIVATION" portrait={gallery}/>
}

function trackShadow(gl:import('three').WebGLRenderer,update:(calls:number,triangles:number)=>void){
  const map=gl.shadowMap,draw=map.render.bind(map)
  map.render=(...args)=>{
    const {calls,triangles}=gl.info.render
    draw(...args)
    update(gl.info.render.calls-calls,gl.info.render.triangles-triangles)
  }
  return ()=>{map.render=draw}
}
function beginRender(gl:import('three').WebGLRenderer){gl.info.autoReset=false;gl.info.reset()}
export function TrialMeter(){
  const {gl}=useThree()
  const shadow=useRef({calls:0,triangles:0})
  useLayoutEffect(()=>trackShadow(gl,(calls,triangles)=>{shadow.current={calls,triangles}}),[gl])
  const sample=useRef({frames:[] as number[],calls:0,triangles:0,start:0})
  useFrame(({scene,camera,gl},dt)=>{
    beginRender(gl);gl.render(scene,camera)
    const data=document.documentElement.dataset
    data.ready='yes'
    if(!data.loadedAt && query.get('view')==='board' && boardAssets.every(url=>assetCache.read(url).status==='ready') && (!['C','D'].includes(query.get('mode')??'') || data.candidate!==undefined || data.painted!==undefined))data.loadedAt=String(performance.now())
    if(data.measure==='start'){
      sample.current={frames:[],calls:0,triangles:0,start:performance.now()};data.measure='sampling';return
    }
    if(data.measure!=='sampling')return
    const s=sample.current,r=gl.info.render
    s.frames.push(dt*1000);s.calls=Math.max(s.calls,r.calls);s.triangles=Math.max(s.triangles,r.triangles)
    if(data.motion==='combat'?performance.now()-s.start<ANIMATION_MS:s.frames.length<90)return
    const frames=s.frames.sort((a,b)=>a-b),n=frames.length,mean=frames.reduce((a,b)=>a+b,0)/n
    data.result=JSON.stringify({frames:n,fps:1000/mean,meanMs:mean,p95Ms:frames[Math.ceil(n*.95)-1],p99Ms:frames[Math.ceil(n*.99)-1],calls:r.calls,triangles:r.triangles,peakCalls:s.calls,peakTriangles:s.triangles,shadow:shadow.current,visibleTriangles:r.triangles-shadow.current.triangles,geometries:gl.info.memory.geometries,textures:gl.info.memory.textures})
    data.measure='done'
  },1)
  return null
}
