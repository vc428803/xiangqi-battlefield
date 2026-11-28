import {useGameStore,ANIMATION_MS} from '../../src/store/gameStore'

export function trialRound(){
  const store=useGameStore.getState()
  for(const side of ['red','black'] as const){
    store.strike(side+'-CANNON-1',(side==='red'?'black':'red')+'-HORSE-1')
    store.cast(side+'-SOLDIER-4',{skillId:'DEFENSIVE_FORMATION'})
    store.commitOrders(side)
    if(side==='red')store.acceptHandoff()
  }
  const result=useGameStore.getState()
  document.documentElement.dataset.orders=JSON.stringify(result.match.resolutionResults.map(r=>({type:r.order.type,error:r.error,damage:r.damage})))
  setTimeout(()=>store.complete(result.animationStart),ANIMATION_MS+30)
}
