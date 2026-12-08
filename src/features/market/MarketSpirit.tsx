import type {RefObject} from 'react'
import {AdditiveBlending,type Group,type InstancedMesh,type MeshBasicMaterial} from 'three'
import {MarketSigil} from './MarketSigil'
import {spiritCount} from './marketSpiritMotion'

interface SpiritRefs {
 seal:RefObject<Group|null>
 sealInk:RefObject<MeshBasicMaterial|null>
 particles:RefObject<InstancedMesh|null>
 array:RefObject<Group|null>
 arrayInk:RefObject<MeshBasicMaterial|null>
}

export function MarketSpirit({seal,sealInk,particles,array,arrayInk}:SpiritRefs){
 return <>
  <group ref={seal} visible={false}><MarketSigil material={sealInk}/></group>
  <instancedMesh ref={particles} args={[undefined,undefined,spiritCount]} visible={false} frustumCulled={false}>
   <octahedronGeometry args={[1,0]}/>
   <meshBasicMaterial blending={AdditiveBlending} transparent opacity={.85} depthWrite={false} toneMapped={false}/>
  </instancedMesh>
  <group ref={array} visible={false}><MarketSigil material={arrayInk}/></group>
 </>
}
