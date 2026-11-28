import {CombatLabel} from '../commands/CombatLabel'
import {OrbitControls,OrthographicCamera} from '@react-three/drei'
import {useThree} from '@react-three/fiber'
import {labels,type Faction,type PieceType} from '../pieces'
import {PieceModel} from '../PieceModel'
import {classes} from './classes'

import {useMemo,useRef,useLayoutEffect} from 'react'
import type {Group} from 'three'
import {initialPieces,type Piece} from '../pieces'
import {PaintedActors} from './PaintedActors'
import {PieceBatch,registry} from './pieceBatch'
import {BoardInstances} from './BoardInstances'
const noop=()=>{}
function Anchor({entries,piece,x}:{entries:ReturnType<typeof registry>;piece:Piece;x:number}){
  const ref=useRef<Group>(null)
  useLayoutEffect(()=>entries.register({piece,body:ref.current!,health:1}),[entries,piece])
  return <group ref={ref} position-x={x}/>
}
export function CultivationGallery({type,faction,lineup,painted=true,idle=true}:{painted?:boolean;idle?:boolean;type:PieceType;faction:Faction;lineup:boolean}){
  const entries=useMemo(()=>registry(),[])
  const size=useThree(s=>s.size)
  const zoom=lineup?Math.min(size.width/6.85,size.height/2.6):Math.min(size.width/1.48,size.height/1.55)
  const types=lineup?Object.keys(labels) as PieceType[]:[type]
  return <>
    <color attach="background" args={['#192d30']}/>
    <hemisphereLight args={['#fff5db','#b0c3c5',1.8]}/>
    <directionalLight position={[3,5,4]} intensity={2.2}/>
    <directionalLight position={[-3,2,-1]} color="#b2dfec" intensity={1.6}/>
    <OrthographicCamera key={String(lineup)} makeDefault position={[0,1.55,4.4]} zoom={zoom} near={.01} far={40}/>
    <OrbitControls key={String(lineup)+'orbit'} makeDefault target={[0,.43,0]} enablePan={false} minZoom={zoom*.6} maxZoom={zoom*2.8}/>
    {painted?<PieceBatch.Provider value={entries}>{types.map((role,i)=><Anchor key={role} entries={entries} x={(i-(types.length-1)/2)*.95} piece={initialPieces.find(p=>p.type===role&&p.faction===faction)!}/>)}{types.map(role=><PaintedActors key={role} entries={entries} role={role} selected="" select={noop} gallery idle={idle}/>)}<BoardInstances health={false} choose={noop}/></PieceBatch.Provider>:types.map((t,i)=><group key={t} position={[(i-(types.length-1)/2)*.95,0,0]}>
      <PieceModel rules="CULTIVATION" piece={{type:t,faction}} portrait/>
      {lineup && <group position={[0,-.15,0]} scale={.28}><CombatLabel text={classes[t][1]}/></group>}
    </group>)}
  </>
}
