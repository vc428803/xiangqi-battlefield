import {loadArena} from '../pvp/loadArena'
import {lazy,Suspense,useEffect,useState} from 'react'
import {useStore} from 'zustand'

import {account} from '../../lib/supabase/account'
import {mountains,type Mountain} from './catalog'
import {peakComputerRoute,worldPeakRoute} from './peakRoute'
import '../../styles.css'
const World=lazy(()=>import('./World'))
const Board=lazy(()=>import('../pvp/ChessPractice'))
const peakRegistrationEnabled=import.meta.env.VITE_PEAK_REGISTRATION==='enabled'
const PeakComputerMatch=peakRegistrationEnabled?lazy(()=>import('./PeakComputerMatch')):null
const PendingComputerRewards=peakRegistrationEnabled?lazy(()=>import('../pvp/ComputerReward').then(
 module=>({default:module.PendingComputerRewards})
)):null
const Arena=lazy(loadArena)
export default function Entry(){
 useEffect(()=>account.start(),[])
 const [hash,setHash]=useState(location.hash),[selected,select]=useState<Mountain|null>(null)
 const playerId=useStore(account.store,state=>state.phase==='ready'?state.id:null)
 useEffect(()=>{const change=()=>setHash(location.hash);window.addEventListener('hashchange',change);return ()=>window.removeEventListener('hashchange',change)},[])
 const board=hash==='#battle'||hash.startsWith('#battle/')
 const territory=mountains.find(p=>hash==='#battle/'+p.id)
 const computerPeakId=peakComputerRoute.exec(hash)?.[1]
 const computerPeak=computerPeakId?mountains.find(peak=>peak.id===computerPeakId):undefined
 const peakId=worldPeakRoute.exec(hash)?.[1]
 const focusedPeak=peakId?mountains.find(peak=>peak.id===peakId):undefined
 const onlineBoard=hash==='#pvp'||hash.startsWith('#peak-battle/')

 function enter(p:Mountain|null){
  select(p);location.hash=p?'battle/'+p.id:'battle'
 }

 return <>
 {PendingComputerRewards&&playerId&&!board&&!onlineBoard&&<Suspense fallback={null}>
  <PendingComputerRewards key={playerId} playerId={playerId}/>
 </Suspense>}
 <Suspense fallback={<p>載入界域…</p>}>
  {hash.startsWith('#peak-battle/')?<Arena matchId={hash.slice(13)}/>:
   hash==='#pvp'?<Arena/>:
   PeakComputerMatch&&computerPeak?<PeakComputerMatch key={computerPeak.id} mountain={computerPeak}/>:
   board?<Board locationName={territory?.name}/>:
   <World key={focusedPeak?.id??'atlas'} initial={focusedPeak??selected} battle={enter}/>}
 </Suspense>
 </>
}
