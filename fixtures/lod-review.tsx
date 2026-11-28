import {createRoot} from 'react-dom/client'
import {useLayoutEffect} from 'react'
import {Canvas,useThree} from '@react-three/fiber'
import {OrthographicCamera} from 'three'
import {ArtContext,type AssetKind} from '../src/game/assets/catalog'
import {AssetModel} from '../src/game/assets/AssetModel'
import {useAsset} from '../src/game/assets/useAsset'
import type {DetailLevel} from '../src/game/assets/lod'

const params=new URLSearchParams(location.search)
const kind:AssetKind=params.get('kind')==='gate'?'gate':'master'
const close=params.has('close')
const level:DetailLevel=params.get('lod')==='1'?1:0
function frameCamera(camera:OrthographicCamera,width:number,height:number){
    const gate=kind==='gate',y=gate?(close?1.56:1.06):(close?.48:.39)
    const span=gate?(close?1.83:4.38):(close?.49:.78)
    camera.zoom=Math.min(width/span,height/(span*.95))
    camera.position.set(gate?1.6:.28,y+(gate?1.15:.18),gate?5:2)
    camera.lookAt(0,y,0)
    camera.updateProjectionMatrix()
}
export function Study(){
  const model=useAsset(kind),{camera,size}=useThree()
  useLayoutEffect(()=>{
    if(!(camera instanceof OrthographicCamera))return
    frameCamera(camera,size.width,size.height)
  },[camera,size])
  return <><color attach="background" args={['#1b2b2e']}/>
    <hemisphereLight args={['#fff5db','#b0c3c5',1.8]}/>
    <directionalLight position={[3,5,4]} intensity={2.2}/><directionalLight position={[-3,2,-1]} color="#b2dfec" intensity={1.6}/>
    {model && <AssetModel scene={model} faction={kind==='master'?'red':undefined}/>}</>
}
export function Comparison(){
  return <>{[true,false].map(legacy=><section key={String(legacy)}>
    <h1>{legacy?'07.1C.2':'07.1C.2A'} · {kind==='gate'?'宗門山門':'掌門'} · {legacy?(level===0?'高畫質':'標準畫質'):'LOD '+level}</h1>
    <Canvas orthographic dpr={1}><ArtContext.Provider value={{quality:level===0?'high':'standard',master:true,gate:true,detail:level,legacy}}>
      <Study/></ArtContext.Provider></Canvas>
  </section>)}</>
}
if(import.meta.env.DEV)createRoot(document.getElementById('root')!).render(<Comparison/>)
