import {useEffect,useMemo} from 'react'
import type {Object3D} from 'three'
import {instantiate} from './cache'
import type {Faction} from '../pieces'

export function AssetModel({scene,faction}:{scene:Object3D;faction?:Faction}){
  const instance=useMemo(()=>instantiate(scene,faction),[scene,faction])
  useEffect(()=>()=>instance.dispose(),[instance])
  return <primitive object={instance.object} dispose={null}/>
}
