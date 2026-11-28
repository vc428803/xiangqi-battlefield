import type {Quality} from '../realm/quality'
export type DetailLevel=0|1|2
export const shadowLayer=1

// The home view sits in the middle band. Separate enter/leave distances
// keep wheel jitter from repeatedly loading two files at a boundary.
export function boardLevel(distance:number,quality:Quality,previous:DetailLevel):DetailLevel{
  if(quality==='low')return 2
  if(distance>(previous===2?21:25))return 2
  if(quality==='high' && distance<(previous===0?9:7))return 0
  return 1
}
