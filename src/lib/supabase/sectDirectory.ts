import type {PublicSect} from './account'

// Only public rows are shared. A character creation starts a new generation,
// including when the older directory request is still in flight.
export function publicDirectory(fetchRows:()=>Promise<PublicSect[]>,now=Date.now){
 let current:Promise<PublicSect[]>|undefined,freshUntil=0
 return {
  read(){
   if(current&&now()<freshUntil)return current
   freshUntil=Infinity
   const pending=fetchRows().then(rows=>{
    if(current===pending)freshUntil=now()+30000
    return rows
   }).catch(error=>{
    if(current===pending)current=undefined
    throw error
   })
   current=pending
   return pending
  },
  invalidate(){current=undefined},
 }
}
