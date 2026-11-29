import {useCallback,useSyncExternalStore} from 'react'

/** Clamp to the allotted duration if the estimated server clock precedes the start. */
export function remainingTurnSeconds(start:number,deadline:number,serverNow:number){
 return Math.max(0,Math.ceil((deadline-Math.max(start,serverNow))/1000))
}

/** Inputs are absolute timestamps adjusted into the browser's clock domain. */
export function useCountdown(deadline:number,start=-Infinity){
 const read=useCallback(()=>remainingTurnSeconds(start,deadline,Date.now()),[start,deadline])
 const subscribe=useCallback((notify:()=>void)=>{
  let timer:ReturnType<typeof setTimeout>|undefined
  function update(){
   clearTimeout(timer)
   if(document.hidden)return
   notify()
   const now=Date.now()
   const seconds=remainingTurnSeconds(start,deadline,now)
   if(seconds>0)timer=setTimeout(update,deadline-(seconds-1)*1000-now)
  }
  document.addEventListener('visibilitychange',update)
  update()
  return ()=>{clearTimeout(timer);document.removeEventListener('visibilitychange',update)}
 },[start,deadline])
 return useSyncExternalStore(subscribe,read)
}
