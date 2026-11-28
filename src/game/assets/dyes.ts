import {MeshStandardMaterial} from 'three'
import type {Faction} from '../pieces'
import {wandererDye} from './wandererAppearance'

const clothes=new Set(['FactionSilk','WovenMantle','ScholarSilk','ScholarBrocade'])
const variants=new WeakMap<MeshStandardMaterial,Map<Faction,MeshStandardMaterial>>()

// The cache owns the source material and its immutable dyes. A piece owns its animated gem.
export function factionMaterial(source:MeshStandardMaterial,faction:Faction){
  const palette:Record<string,readonly [string,string]>={WindBlade:['#fff1d4','#d2f4ff'],WindSilk:['#ede6d5','#84979c'],WindBrocade:['#ede6d5','#84979c'],WindSash:['#913c3d','#3b505e'],BladeSilk:['#ebdcc6','#566772'],BladeBrocade:['#ebdcc6','#566772'],SwordFacing:['#883c3e','#283741'],SwordFittings:['#d1ad70','#c2d1d8'],EdgeMist:['#a5d4c9','#9cd9f5']}
  const dye=palette[source.name]?.[faction==='red'?0:1]??wandererDye(source.name,faction)??(clothes.has(source.name)?(faction==='red'?'#943b37':'#344653'):null)
  if(!dye)return source
  let colors=variants.get(source)
  if(!colors){
    const owned=new Map<Faction,MeshStandardMaterial>()
    const release=()=>{
      owned.forEach(m=>m.dispose())
      variants.delete(source)
      source.removeEventListener('dispose',release)
    }
    source.addEventListener('dispose',release)
    colors=owned
    variants.set(source,owned)
  }
  let material=colors.get(faction)
  if(!material){
    material=source.clone()
    material.color.set(dye)
    colors.set(faction,material)
  }
  return material
}
