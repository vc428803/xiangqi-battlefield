import {loadArena} from '../pvp/loadArena'
import {lazy,Suspense,useEffect,useState} from 'react'

import {account} from '../../lib/supabase/account'
import {mountains,type Mountain} from './catalog'
import '../../styles.css'
const World=lazy(()=>import('./World'))
const Board=lazy(()=>import('../pvp/ChessPractice'))
const Arena=lazy(loadArena)
export default function Entry(){
 useEffect(()=>account.start(),[])
 const [hash,setHash]=useState(location.hash),[selected,select]=useState<Mountain|null>(null)
 useEffect(()=>{const change=()=>setHash(location.hash);window.addEventListener('hashchange',change);return ()=>window.removeEventListener('hashchange',change)},[])
 const board=hash==='#battle'||hash.startsWith('#battle/')
 const territory=mountains.find(p=>hash==='#battle/'+p.id)

 function enter(p:Mountain|null){
  select(p);location.hash=p?'battle/'+p.id:'battle'
 }

 return <Suspense fallback={<p>載入界域…</p>}>{hash.startsWith('#peak-battle/')?<Arena matchId={hash.slice(13)}/>:hash==='#pvp'?<Arena/>:board?<Board locationName={territory?.name}/>:<World initial={selected} battle={enter}/>}</Suspense>
}
