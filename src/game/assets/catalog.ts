import {createContext} from 'react'
import type {Quality} from '../realm/quality'

export type AssetKind='master'|'gate'
export interface ArtSettings {quality:Quality; master:boolean; gate:boolean}
export const ArtContext=createContext<ArtSettings>({quality:'standard',master:true,gate:true})
export function assetUrl(kind:AssetKind,settings:ArtSettings){
  if(!settings[kind] || settings.quality==='low')return null
  return import.meta.env.BASE_URL+'models/cultivation/'+kind+'-'+settings.quality+'.glb'
}
