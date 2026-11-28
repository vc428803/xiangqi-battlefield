import {MeshStandardMaterial} from 'three'
import type {Faction} from '../pieces'
import {wandererDye} from './wandererAppearance'

const clothes=new Set(['FactionSilk','WovenMantle','ScholarSilk','ScholarBrocade'])
const variants=new WeakMap<MeshStandardMaterial,Map<Faction,MeshStandardMaterial>>()

// The cache owns the source material and its immutable dyes. A piece owns its animated gem.
export function factionMaterial(source:MeshStandardMaterial,faction:Faction){
  const dye=wandererDye(source.name,faction)??(clothes.has(source.name)?(faction==='red'?'#943b37':'#344653'):null)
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
