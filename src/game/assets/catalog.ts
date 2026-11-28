import {createContext} from 'react'
import type {Quality} from '../realm/quality'

import type {DetailLevel} from './lod'
export type AssetKind='master'|'gate'|'advisor'|'wanderer'|'sword'|'rider'
export interface ArtSettings {quality:Quality; master:boolean; gate:boolean; advisor?:boolean; wanderer?:boolean; sword?:boolean; rider?:boolean; detail?:DetailLevel; legacy?:boolean}
export const ArtContext=createContext<ArtSettings>({quality:'standard',master:true,gate:true})
export function assetUrl(kind:AssetKind,settings:ArtSettings){
  if((kind==='advisor' || kind==='wanderer' || kind==='sword' || kind==='rider') && (settings.legacy || settings.detail===undefined))return null
  if(settings[kind]===false)return null
  if(!settings.legacy && settings.detail!==undefined)return import.meta.env.BASE_URL+'models/cultivation/lod/'+kind+'-'+settings.detail+'.glb'
  if(settings.quality==='low')return null
  return import.meta.env.BASE_URL+'models/cultivation/'+kind+'-'+settings.quality+'.glb'
}
