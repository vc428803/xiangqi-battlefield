import {createContext,useContext,useEffect,useLayoutEffect,useMemo,useRef} from 'react'
import type {ReactNode} from 'react'
import {useFrame} from '@react-three/fiber'
import {Group,MeshStandardMaterial,PlaneGeometry} from 'three'
import {useAsset} from '../assets/useAsset'
import {AssetModel} from '../assets/AssetModel'
import {classes} from './classes'
import {cultivatorModel} from './cultivatorModels'
import type {Piece} from '../pieces'
import {makeTexture} from '../texture'

type Appearance=Pick<Piece,'type'|'faction'>
const symbols={GENERAL:'日',ADVISOR:'陣',ELEPHANT:'山',CHARIOT:'劍',HORSE:'風',CANNON:'雷',SOLDIER:'行'}
function asset(piece:Appearance){
  const model=cultivatorModel(piece.type,piece.faction)
  const label=makeTexture(320,100,ctx=>{
    ctx.fillStyle=piece.faction==='red'?'#70292f':'#243540';ctx.fillRect(0,0,320,100)
    ctx.strokeStyle=piece.faction==='red'?'#f0ca7b':'#c8e4e0';ctx.lineWidth=5;ctx.strokeRect(4,4,312,92)
    ctx.fillStyle=ctx.strokeStyle;ctx.font='bold 64px serif';ctx.textBaseline='middle';ctx.textAlign='center'
    ctx.fillText(classes[piece.type][1],177,52);ctx.font='32px serif';ctx.fillText(symbols[piece.type],29,53)
  })
  const inscription=new MeshStandardMaterial({map:label,roughness:.78})
  return {...model,inscription,dispose(){model.body.dispose();model.base?.dispose();model.ornament?.dispose();inscription.dispose();label.dispose()}}
}
function studio(){
  const assets=new Map<string,ReturnType<typeof asset>>(),animations=new Set<(t:number)=>void>()
  const finish=new MeshStandardMaterial({vertexColors:true,flatShading:true,roughness:.66,metalness:.12})
  const plaque=new PlaneGeometry(.299,.091)
  return {finish,plaque,animations,get(piece:Appearance){
    const key=piece.faction+piece.type
    let found=assets.get(key)
    if(!found){found=asset(piece);assets.set(key,found)}
    return found
  },dispose(){assets.forEach(a=>a.dispose());finish.dispose();plaque.dispose()}}
}
const Idle=createContext(true)
const Studio=createContext<ReturnType<typeof studio>|null>(null)
export function CultivatorStudio({idle,children}:{idle:boolean;children:ReactNode}){
  const resources=useMemo(()=>studio(),[])
  useEffect(()=>()=>resources.dispose(),[resources])
  useFrame(()=>{if(idle){const t=performance.now()*.001;for(const animate of resources.animations)animate(t)}})
  useLayoutEffect(()=>{if(!idle)resources.animations.forEach(fn=>fn(0))},[idle,resources])
  return <Studio.Provider value={resources}><Idle.Provider value={idle}>{children}</Idle.Provider></Studio.Provider>
}
const sculpted={GENERAL:'master',ADVISOR:'advisor',SOLDIER:'wanderer'} as const
function Scholar({kind,faction,leading,children}:{kind:typeof sculpted[keyof typeof sculpted];faction:Piece['faction'];leading:boolean;children:ReactNode}){
  const scene=useAsset(kind),idle=useContext(Idle)
  const posture=useRef<Group>(null)
  useFrame(()=>{if(posture.current && kind==='wanderer')posture.current.rotation.z=idle?.011*Math.sin(performance.now()*.0016):0})
  return scene?<group ref={posture} position={[0,.085,0]}><AssetModel scene={scene} faction={faction} advisor={kind==='advisor'} leading={leading} idle={idle}/></group>:children
}
export function Cultivator({piece,portrait=false,leading=false}:{piece:Appearance;portrait?:boolean;leading?:boolean}){
  const resources=useContext(Studio)!
  const model=resources.get(piece),moving=useRef<Group>(null)
  useLayoutEffect(()=>{
    const type=piece.type
    const animate=(t:number)=>{
      const group=moving.current
      if(!group)return
      group.position.y=.015*Math.sin(t*1.65)
      if(type==='GENERAL' || type==='ADVISOR')group.rotation.z=.07*Math.sin(t)
    }
    resources.animations.add(animate)
    return ()=>{resources.animations.delete(animate)}
  },[piece.type,resources])
  const kind=piece.type==='GENERAL' || piece.type==='ADVISOR' || piece.type==='SOLDIER'?sculpted[piece.type]:null
  const hover=piece.type==='HORSE'
  const figure=<><group ref={hover?moving:undefined}><mesh geometry={model.body} material={resources.finish} castShadow/></group>
    {model.ornament && <group ref={moving}><mesh geometry={model.ornament} material={resources.finish}/></group>}</>
  return <group dispose={null}>
    {model.base && <mesh geometry={model.base} material={resources.finish} castShadow/>}
    <group rotation={[0,portrait?.10:piece.faction==='red'?Math.PI+.22:.22,0]}>
      {kind?<Scholar kind={kind} faction={piece.faction} leading={leading}>{figure}</Scholar>:figure}
    </group>
    <mesh position={[0,.099,.276]} rotation={[-Math.PI*.39,0,0]} geometry={resources.plaque} material={model.inscription}/>
  </group>
}
