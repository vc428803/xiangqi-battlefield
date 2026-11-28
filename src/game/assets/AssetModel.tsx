import {useEffect,useMemo} from 'react'
import {DirectionalLight,type Object3D} from 'three'
import {advisorPose} from './advisorPose'
import {useFrame,useThree} from '@react-three/fiber'
import {instantiate} from './cache'
import type {Faction} from '../pieces'

export function AssetModel({scene,faction,advisor=false,leading=false,idle=true}:{scene:Object3D;faction?:Faction;advisor?:boolean;leading?:boolean;idle?:boolean}){
  const instance=useMemo(()=>instantiate(scene,faction),[scene,faction])
  const pose=useMemo(()=>advisor?advisorPose(instance.object):null,[advisor,instance])
  useFrame(()=>pose?.(idle?performance.now()*.001:0,leading))
  const world=useThree(s=>s.scene)
  useEffect(()=>{
    const refreshShadow=()=>world.traverse(o=>{if(o instanceof DirectionalLight)o.shadow.needsUpdate=true})
    refreshShadow()
    return ()=>{instance.dispose();refreshShadow()}
  },[instance,world])
  return <primitive object={instance.object} dispose={null}/>
}
