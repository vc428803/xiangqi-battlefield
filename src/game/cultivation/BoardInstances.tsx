import {useContext,useEffect,useMemo} from 'react'
import {useFrame} from '@react-three/fiber'
import {PieceBatch} from './pieceBatch'
import {boardFurniture} from './boardFurniture'
import type {Faction} from '../pieces'

export function BoardInstances({choose,health=true}:{health?:boolean;choose:(id:string)=>boolean|void}){
  const entries=useContext(PieceBatch)!
  const items=useMemo(()=>boardFurniture(),[])
  useFrame(()=>items.update(entries.anchors.values(),entries.visible,health))
  useEffect(()=>()=>items.dispose(),[items])
  return <>{(['red','black'] as Faction[]).map(side=><primitive key={side} object={items[side]} dispose={null}
    onClick={(e:{instanceId?:number;stopPropagation:()=>void})=>{
      const id=entries.pick(side,e.instanceId)
      if(id&&choose(id)!==false)e.stopPropagation()
    }}/>)}
    <primitive object={items.plaques} dispose={null} raycast={()=>{}}/>
    {health&&<primitive object={items.hp} dispose={null} raycast={()=>{}}/>}</>
}
