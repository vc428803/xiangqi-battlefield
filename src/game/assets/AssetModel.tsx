import {useEffect,useMemo} from 'react'
import {DirectionalLight,type Object3D} from 'three'
import {useThree} from '@react-three/fiber'
import {instantiate} from './cache'
import type {Faction} from '../pieces'

export function AssetModel({scene,faction}:{scene:Object3D;faction?:Faction}){
  const instance=useMemo(()=>instantiate(scene,faction),[scene,faction])
  const world=useThree(s=>s.scene)
  useEffect(()=>{
    const refreshShadow=()=>world.traverse(o=>{if(o instanceof DirectionalLight)o.shadow.needsUpdate=true})
    refreshShadow()
    return ()=>{instance.dispose();refreshShadow()}
  },[instance,world])
  return <primitive object={instance.object} dispose={null}/>
}
