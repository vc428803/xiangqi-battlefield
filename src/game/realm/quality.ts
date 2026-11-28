import {bridgeWorldX,river} from '../terrain/strategy'
import type {RulesMode} from '../cultivation/classes'
export const presets={
 low:{name:'低',shadow:512,clouds:1,peaks:9,tiles:9,leaves:6,cliffs:28},
 standard:{name:'標準',shadow:1024,clouds:2,peaks:19,tiles:17,leaves:12,cliffs:64},
 high:{name:'高',shadow:2048,clouds:3,peaks:33,tiles:25,leaves:19,cliffs:88},
} as const
export type Quality=keyof typeof presets
export function bridgeLift(x:number,z:number){
  return bridgeWorldX.some(axis=>Math.abs(axis-x)<=river.halfWidth)?Math.max(0,.058*(1-(z/.5)**2)):0
}
export const realmVisible=(rules:RulesMode,battlefield:boolean)=>rules==='CULTIVATION' && battlefield
