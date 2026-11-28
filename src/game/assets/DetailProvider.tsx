import {useRef,useState,type ReactNode} from 'react'
import {useFrame} from '@react-three/fiber'
import {Vector3} from 'three'
import {ArtContext,type ArtSettings} from './catalog'
import {boardLevel,type DetailLevel} from './lod'

const focus=new Vector3(0,.35,.85)
export function DetailProvider({settings,gallery,children}:{settings:ArtSettings;gallery:boolean;children:ReactNode}){
  const [level,setLevel]=useState<DetailLevel>(1)
  const elapsed=useRef(0)
  useFrame(({camera},dt)=>{
    if(gallery || settings.legacy)return
    elapsed.current+=dt
    if(elapsed.current<.15)return
    elapsed.current=0
    const next=boardLevel(camera.position.distanceTo(focus),settings.quality,level)
    if(next!==level)setLevel(next)
  })
  const detail=gallery?0:settings.quality==='low'?2:level
  return <ArtContext.Provider value={{...settings,detail}}>{children}</ArtContext.Provider>
}
