import {useEffect,useMemo} from 'react'
import {useFrame} from '@react-three/fiber'
import {registry} from '../../src/game/cultivation/pieceBatch'
import {furniture} from '../art032/furniture'
export function Plinths({entries,gallery=false,choose}:{entries:ReturnType<typeof registry>;gallery?:boolean;choose:(id:string)=>void}){
  const art=useMemo(()=>furniture(gallery,true,true),[gallery])
  useEffect(()=>()=>art.dispose(),[art])
  useFrame(()=>art.update(entries))
  return <>{(['red','black'] as const).map(side=><primitive key={side} object={art.kit[side]} dispose={null} onClick={(e:{instanceId:number;stopPropagation:()=>void})=>{
    const id=entries.pick(side,e.instanceId)
    if(id){e.stopPropagation();choose(id)}
  }}/>)}
    <primitive object={art.kit.plaques} dispose={null} raycast={()=>null}/>
    {!gallery&&<primitive object={art.kit.hp} dispose={null} raycast={()=>null}/>}
    {art.ao&&<primitive object={art.ao} dispose={null}/>}</>
}
