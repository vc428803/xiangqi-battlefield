import {useEffect,useMemo} from 'react'
import {DirectionalLight,type Object3D} from 'three'
import {swordPose} from './swordPose'
import {MOVE_MS,ANIMATION_MS} from '../../store/gameStore'
import {advisorPose} from './advisorPose'
import {useFrame,useThree} from '@react-three/fiber'
import {instantiate} from './cache'
import type {Faction} from '../pieces'

export function AssetModel({scene,faction,advisor=false,sword=false,strikeStart=null,leading=false,idle=true}:{scene:Object3D;faction?:Faction;advisor?:boolean;sword?:boolean;strikeStart?:number|null;leading?:boolean;idle?:boolean}){
  const instance=useMemo(()=>instantiate(scene,faction),[scene,faction])
  const pose=useMemo(()=>advisor?advisorPose(instance.object):null,[advisor,instance])
  const fly=useMemo(()=>sword?swordPose(instance.object):null,[sword,instance])
  useFrame(()=>{
    const now=performance.now(),t=idle?now*.001:0
    pose?.(t,leading)
    if(fly){
      const progress=strikeStart===null?0:Math.max(0,Math.min(1,(now-strikeStart-MOVE_MS)/(ANIMATION_MS-MOVE_MS)))
      fly(t,Math.sin(progress*Math.PI))
    }
  })
  const world=useThree(s=>s.scene)
  useEffect(()=>{
    const refreshShadow=()=>world.traverse(o=>{if(o instanceof DirectionalLight)o.shadow.needsUpdate=true})
    refreshShadow()
    return ()=>{instance.dispose();refreshShadow()}
  },[instance,world])
  return <primitive object={instance.object} dispose={null}/>
}
