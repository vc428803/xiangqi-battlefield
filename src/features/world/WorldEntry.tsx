import {lazy,Suspense,useEffect,useState} from 'react'

import {useGameStore} from '../../store/gameStore'
import {account} from '../../lib/supabase/account'
import {encounter,mountains,sects,type Mountain} from './catalog'
import '../../styles.css'
const World=lazy(()=>import('./World'))
const Board=lazy(()=>import('../../App'))
export default function Entry(){
 useEffect(()=>account.start(),[])
 const [hash,setHash]=useState(location.hash),[selected,select]=useState<Mountain|null>(null)
 useEffect(()=>{const change=()=>setHash(location.hash);window.addEventListener('hashchange',change);return ()=>window.removeEventListener('hashchange',change)},[])
 const board=hash==='#battle'||hash.startsWith('#battle/')
 const territory=mountains.find(p=>hash==='#battle/'+p.id)
 const context=territory?encounter(territory):null
 function enter(p:Mountain|null){
  const m=useGameStore.getState().match
  if((m.orders.length||m.roundNumber>1||m.phase!=='RED_PLANNING')&&!window.confirm('開始新對局會清除目前戰局。確定進入？'))return
  useGameStore.getState().restart('CULTIVATION');select(p);location.hash=p?'battle/'+p.id:'battle'
 }
 const faction=(id:string|null)=>sects.find(s=>s.sectId===id)?.sectName??'無駐守宗門'
 return <Suspense fallback={<p>載入界域…</p>}>{board?<Board worldLink={<>
 {context&&<span data-territory={context.territoryId}>{context.mountainName} · {context.elevationMeters} m · {faction(context.attackingSectId)} 攻／{faction(context.defendingSectId)} 守</span>}
 <button onClick={()=>{if(territory)select(territory);location.hash='world'}}>返回世界地圖</button></>}/>:<World initial={selected} battle={enter}/>}</Suspense>
}
