import {loadArena} from '../pvp/loadArena'
import {lazy,Suspense,useEffect,useState} from 'react'
import {useStore} from 'zustand'

import {account} from '../../lib/supabase/account'
import {mountains,type Mountain} from './catalog'
import {peakDrawRoute} from '../market/peakDrawRoute'
import {matchMarketRoute} from '../market/marketRoute'
import {peakComputerRoute,worldPeakHref,worldPeakRoute} from './peakRoute'
import {guestRelease} from '../../release'
import '../../styles.css'
const World=lazy(()=>import('./World'))
const Board=lazy(()=>import('../pvp/ChessPractice'))
const peakRegistrationEnabled=import.meta.env.VITE_PEAK_REGISTRATION==='enabled'
const PeakComputerMatch=peakRegistrationEnabled?lazy(()=>import('./PeakComputerMatch')):null
const PendingComputerRewards=peakRegistrationEnabled&&import.meta.env.VITE_COMPUTER_STONES==='enabled'?lazy(()=>import('../pvp/ComputerReward').then(
 module=>({default:module.PendingComputerRewards})
)):null
const Arena=guestRelease?null:lazy(loadArena)
const Market=import.meta.env.VITE_MARKET_AUCTION==='enabled'?lazy(()=>import('../market/Market')):null
const PeakDraws=import.meta.env.VITE_MARKET_AUCTION==='enabled'?lazy(()=>import('../market/PeakDraws')):null
const incarnationEnabled=import.meta.env.VITE_WORLD_INCARNATION==='enabled'
const IncarnationGate=incarnationEnabled?lazy(()=>import('../incarnation/IncarnationGate')):null
const WorldRoster=incarnationEnabled?lazy(()=>import('../incarnation/WorldRoster')):null
export default function Entry(){
 useEffect(()=>account.start(),[])
 const [hash,setHash]=useState(location.hash),[selected,select]=useState<Mountain|null>(null)
 const phase=useStore(account.store,state=>state.phase)
 const playerId=useStore(account.store,state=>state.phase==='ready'?state.id:null)
 const life=useStore(account.store,state=>state.incarnation)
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

 const market=Market&&matchMarketRoute(hash)
 const drawRoute=PeakDraws&&peakDrawRoute.exec(hash)
 const focused=drawRoute?.[1]
 const drawMountain=focused?mountains.find(mountain=>mountain.id===focused):undefined
 const roster=WorldRoster&&/^#world-roster(?:\/(\d{5}))?$/.exec(hash)
 if(roster&&WorldRoster)return <Suspense fallback={<p>載入輪迴名冊…</p>}><WorldRoster number={roster[1]}/></Suspense>
 if(incarnationEnabled&&phase==='loading')return <p role="status">讀取修士身分…</p>
 if(IncarnationGate&&life&&(life.status!=='inhabiting'||life.reveal)){
  return <Suspense fallback={<p>載入輪迴…</p>}><IncarnationGate/></Suspense>
 }
 return <>
 {PendingComputerRewards&&playerId&&!board&&!onlineBoard&&<Suspense fallback={null}>
  <PendingComputerRewards key={playerId} playerId={playerId}/>
 </Suspense>}
 <Suspense fallback={<p>載入界域…</p>}>{drawRoute&&PeakDraws
  ?<PeakDraws mountain={drawMountain} visit={id=>{
   const mountain=mountains.find(p=>p.id===id)
   if(mountain)location.hash=worldPeakHref(mountain.id)
  }}/>
  :market&&Market
  ?<Market auctionId={market.view==='auction'?market.id:undefined} showActivity={market.view==='activity'}
   showCollection={market.view==='collection'} treasureId={market.view==='collection'?market.id:undefined}
   listingItemId={market.view==='listing'?market.id:undefined}/>
  :Arena&&hash.startsWith('#peak-battle/')?<Arena matchId={hash.slice(13)}/>
  :Arena&&hash==='#pvp'?<Arena/>
  :PeakComputerMatch&&computerPeak?<PeakComputerMatch key={computerPeak.id} mountain={computerPeak}/>
  :board?<Board locationName={territory?.name}/>
  :<World key={focusedPeak?.id??'atlas'} initial={focusedPeak??selected} battle={enter}/>}</Suspense>
 </>
}
