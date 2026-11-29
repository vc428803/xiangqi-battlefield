import {lazy,Suspense,useEffect,useState} from 'react'

import {useGameStore} from '../../store/gameStore'
import {account} from '../../lib/supabase/account'
import {mountains,type Mountain} from './catalog'
import '../../styles.css'
const World=lazy(()=>import('./World'))
const Board=lazy(()=>import('../../App'))
const Arena=lazy(()=>import('../pvp/Arena'))
export default function Entry(){
 useEffect(()=>account.start(),[])
 const [hash,setHash]=useState(location.hash),[selected,select]=useState<Mountain|null>(null)
 useEffect(()=>{const change=()=>setHash(location.hash);window.addEventListener('hashchange',change);return ()=>window.removeEventListener('hashchange',change)},[])
 const board=hash==='#battle'||hash.startsWith('#battle/')
 const territory=mountains.find(p=>hash==='#battle/'+p.id)

 function enter(p:Mountain|null){
  const m=useGameStore.getState().match
  if((m.orders.length||m.roundNumber>1||m.phase!=='RED_PLANNING')&&!window.confirm('開始新對局會清除目前戰局。確定進入？'))return
  useGameStore.getState().restart('CULTIVATION');select(p);location.hash=p?'battle/'+p.id:'battle'
 }

 return <Suspense fallback={<p>載入界域…</p>}>{hash.startsWith('#peak-battle/')?<Arena matchId={hash.slice(13)}/>:hash==='#pvp'?<Arena/>:board?<Board worldLink={<>
 {territory&&<span data-territory={territory.territoryId}>{territory.name} · {territory.elevationMeters} m · 單機演武</span>}
 <button onClick={()=>{if(territory)select(territory);location.hash='world'}}>返回世界地圖</button></>}/>:<World initial={selected} battle={enter}/>}</Suspense>
}
