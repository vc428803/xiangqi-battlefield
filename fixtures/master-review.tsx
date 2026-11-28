import {createRoot} from 'react-dom/client'
import {useEffect,useLayoutEffect,useMemo,Suspense} from 'react'
import {Canvas,useThree,useFrame} from '@react-three/fiber'
import {OrbitControls,useGLTF} from '@react-three/drei'
import {Mesh,MeshStandardMaterial,Vector3} from 'three'
import {realmCamera} from '../src/game/realm/framing'
import {Realm} from '../src/game/realm/Realm'
import {Lighting} from '../src/game/realm/Lighting'
import {PieceModel} from '../src/game/PieceModel'
import {CultivatorStudio} from '../src/game/cultivation/CultivatorStudio'
import {artisan} from '../src/game/cultivation/cultivatorKit'
import {drawPlaque} from '../src/game/cultivation/plaque'
import {makeTexture} from '../src/game/texture'
import {ArtContext} from '../src/game/assets/catalog'
import {initialPieces,type Faction} from '../src/game/pieces'
import {toWorld} from '../src/game/board'

const view=new URLSearchParams(location.search).get('view')??'gallery'
const board=view==='board'||view==='above'
const versions=['a','b','c','d']
const option=new URLSearchParams(location.search).get('model')??'d'
function Figure({version,faction}:{version:string;faction:Faction}){
  const {scene}=useGLTF('/fixtures/art03_1-local/'+version+'.glb')
  const model=useMemo(()=>{
    const instance=scene.clone(true),dyed=new Map<MeshStandardMaterial,MeshStandardMaterial>()
    function fabric(m:MeshStandardMaterial){
      if(faction==='red'||!/(Garnet|Oxide silk|Vermilion|Crimson)/i.test(m.name))return m
      let copy=dyed.get(m)
      if(!copy){copy=m.clone();copy.color.set('#344a53');dyed.set(m,copy)}
      return copy
    }
    instance.traverse(o=>{
      if(o instanceof Mesh){o.castShadow=true;const material=o.material as MeshStandardMaterial|MeshStandardMaterial[]
        o.material=Array.isArray(material)?material.map(fabric):fabric(material)}
    })
    return {instance,dyed}
  },[scene,faction])
  const base=useMemo(()=>{const kit=artisan(faction);kit.pedestal();return kit.finish()},[faction])
  const plaque=useMemo(()=>makeTexture(320,100,ctx=>drawPlaque(ctx,{type:'GENERAL',faction})),[faction])
  useEffect(()=>()=>{model.dyed.forEach(m=>m.dispose())},[model])
  useEffect(()=>()=>{base.dispose();plaque.dispose()},[base,plaque])
  return <><mesh geometry={base} castShadow><meshStandardMaterial vertexColors flatShading roughness={.66} metalness={.12}/></mesh>
    <mesh position={[0,.099,.276]} rotation={[-Math.PI*.39,0,0]}><planeGeometry args={[.299,.091]}/><meshStandardMaterial map={plaque}/></mesh>
    <primitive object={model.instance} dispose={null} scale={.786/1.91} position={[0,.085,0]} rotation={[0,board?(faction==='red'?Math.PI+.22:.22):.10,0]}/></>
}
function Master({version,faction}:{version:string;faction:Faction}){
  return version==='a'?<PieceModel rules="CULTIVATION" portrait={!board} piece={{type:'GENERAL',faction}}/>:<Figure version={version} faction={faction}/>
}
export function Review(){
  const {camera,size}=useThree()
  const fit=useMemo(()=>{
    if(view==='board')return realmCamera(size.width/size.height,48)
    if(view==='above')return {target:new Vector3(),position:new Vector3(0,15,3)}
    const distance=(view==='gallery'?1.50:Math.max(1.8,2.3*size.height/size.width/.445))
    return {target:new Vector3(0,.46,0),position:new Vector3(0,.55+distance*.15,distance)}
  },[size])
  useLayoutEffect(()=>{camera.position.copy(fit.position);camera.lookAt(fit.target)},[camera,fit])
  useFrame(()=>{document.documentElement.dataset.ready='true'})
  return <><OrbitControls target={fit.target} enableDamping={false}/>
    {board?<><Lighting realm quality="standard"/><Realm debug={false} hints={false} quality="standard"/>
      {initialPieces.map(p=><group key={p.id} position={toWorld(p.position)}>{p.type==='GENERAL'?<Master version={option} faction={p.faction}/>:<PieceModel rules="CULTIVATION" piece={p}/>}</group>)}</>:
    <><color attach="background" args={['#263438']}/><hemisphereLight args={['#fff5db','#b0c3c5',1.8]}/><directionalLight position={[3,5,4]} intensity={2.2}/><directionalLight position={[-3,2,-1]} color="#b2dfec" intensity={1.6}/>
      {(view==='gallery'?['d','d']:versions).map((v,i,all)=><group key={i} position={[(i-(all.length-1)/2)*.83,0,0]}><Master version={v} faction={view==='gallery'&&i===1?'black':'red'}/></group>)}</>}</>
}
if(import.meta.env.DEV)createRoot(document.getElementById('root')!).render(<><nav>{['gallery','lineup','board','above'].map((v,i)=><a key={v} href={'?view='+v}>{['紅黑掌門','原版 · 二版 · 五版 · 六版','棋盤距離','俯視'][i]}</a>)}</nav>
  <Canvas shadows camera={{fov:48}} dpr={1}><ArtContext.Provider value={{quality:'standard',detail:board?1:0,gate:true,master:true}}>
    <CultivatorStudio idle={false}><Suspense fallback={null}><Review/></Suspense></CultivatorStudio></ArtContext.Provider></Canvas></>)
