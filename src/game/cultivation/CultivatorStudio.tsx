import {createContext,useContext,useEffect,useLayoutEffect,useMemo,useRef} from 'react'
import type {ReactNode} from 'react'
import {useFrame} from '@react-three/fiber'
import {Group,MeshStandardMaterial,PlaneGeometry} from 'three'
import {useGameStore} from '../../store/gameStore'
import {chargeVisual} from '../assets/riderPose'
import {swordStrike} from '../assets/swordPose'
import {useAsset} from '../assets/useAsset'
import {AssetModel} from '../assets/AssetModel'
import {PieceBatch} from './pieceBatch'
import {drawPlaque} from './plaque'
import {cultivatorModel} from './cultivatorModels'
import type {Piece} from '../pieces'
import {makeTexture} from '../texture'

type Appearance=Pick<Piece,'type'|'faction'> & {id?:string}

function asset(piece:Appearance,batched:boolean){
  const model=cultivatorModel(piece.type,piece.faction,batched)
  const label=batched?null:makeTexture(320,100,ctx=>drawPlaque(ctx,piece))
  const inscription=new MeshStandardMaterial({map:label,roughness:.78})
  return {...model,inscription,dispose(){model.body.dispose();model.base?.dispose();model.ornament?.dispose();inscription.dispose();label?.dispose()}}
}
function studio(){
  const assets=new Map<string,ReturnType<typeof asset>>(),animations=new Set<(t:number)=>void>()
  const finish=new MeshStandardMaterial({vertexColors:true,flatShading:true,roughness:.66,metalness:.12})
  const plaque=new PlaneGeometry(.299,.091)
  return {finish,plaque,animations,get(piece:Appearance,batched:boolean){
    const key=piece.faction+piece.type+batched
    let found=assets.get(key)
    if(!found){found=asset(piece,batched);assets.set(key,found)}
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
const sculpted={GENERAL:'master',ADVISOR:'advisor',SOLDIER:'wanderer',CHARIOT:'sword',HORSE:'rider'} as const
function Scholar({kind,faction,leading,pieceId,children}:{pieceId?:string;kind:typeof sculpted[keyof typeof sculpted];faction:Piece['faction'];leading:boolean;children:ReactNode}){
  const scene=useAsset(kind),idle=useContext(Idle)
  const strikeStart=useGameStore(s=>kind==='sword' && s.match.phase==='RESOLVING' && swordStrike(s.match.resolutionResults,pieceId)?s.animationStart:null)
  const charge=useGameStore(s=>kind==='rider' && s.match.phase==='RESOLVING'?chargeVisual(s.match.resolutionResults,pieceId):'idle')
  const posture=useRef<Group>(null)
  useFrame(()=>{if(posture.current && kind==='wanderer')posture.current.rotation.z=idle?.011*Math.sin(performance.now()*.0016):0})
  return scene?<group ref={posture} position={[0,.085,0]}><AssetModel scene={scene} faction={faction} rider={kind==='rider'} charge={charge} sword={kind==='sword'} strikeStart={strikeStart} advisor={kind==='advisor'} leading={leading} idle={idle}/></group>:children
}
export function Cultivator({piece,portrait=false,leading=false}:{piece:Appearance;portrait?:boolean;leading?:boolean}){
  const resources=useContext(Studio)!
  const batched=!!useContext(PieceBatch)
  const model=resources.get(piece,batched),moving=useRef<Group>(null)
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
  const kind=piece.type==='GENERAL' || piece.type==='ADVISOR' || piece.type==='SOLDIER' || piece.type==='CHARIOT' || piece.type==='HORSE'?sculpted[piece.type]:null
  const hover=piece.type==='HORSE'
  const figure=<><group ref={hover?moving:undefined}><mesh geometry={model.body} material={resources.finish} castShadow/></group>
    {model.ornament && <group ref={moving}><mesh geometry={model.ornament} material={resources.finish}/></group>}</>
  return <group dispose={null}>
    {!batched && model.base && <mesh geometry={model.base} material={resources.finish} castShadow/>}
    <group rotation={[0,portrait?.10:piece.faction==='red'?Math.PI+.22:.22,0]}>
      {kind?<Scholar pieceId={portrait?undefined:piece.id} kind={kind} faction={piece.faction} leading={leading}>{figure}</Scholar>:figure}
    </group>
    {!batched && <mesh position={[0,.099,.276]} rotation={[-Math.PI*.39,0,0]} geometry={resources.plaque} material={model.inscription}/>}
  </group>
}
