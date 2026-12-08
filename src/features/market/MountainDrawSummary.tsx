import {useEffect,useState} from 'react'
import {peakDrawHref} from './peakDrawRoute'
import {SpiritTicketIcon} from '../profile/SpiritTicketIcon'
import {readPeakDraws,type PeakDraw} from './useMarket'
import './mountain-draw-summary.css'

const freshnessMs=30_000
const selectionDelayMs=220
type Summary = {peak:PeakDraw|null;expiresAt:number}
export type MountainDrawCache=Map<string,Summary>

export default function MountainDrawSummary({mountain,player,cache}:{
 mountain:string;player:string|null;cache:MountainDrawCache
}){
 const [entry,setEntry]=useState(()=>cache.get(mountain))
 const [failed,setFailed]=useState(false)
 const [retry,setRetry]=useState(0)

 useEffect(()=>{
  if(!player)return
  const viewer=player
  const controller=new AbortController()
  const {signal}=controller
  let reading=false
  const refresh=async()=>{
   if(reading||signal.aborted||document.hidden||(cache.get(mountain)?.expiresAt??0)>Date.now())return
   reading=true
   try{
    const result=await readPeakDraws(viewer,signal,mountain)
    if(signal.aborted)return
    const next={peak:result.peaks.find(peak=>peak.id===mountain)??null,expiresAt:Date.now()+freshnessMs}
    cache.set(mountain,next)
    setEntry(next)
    setFailed(false)
   }catch{
    if(!signal.aborted)setFailed(true)
   }finally{reading=false}
  }
  const timer=window.setTimeout(()=>void refresh(),selectionDelayMs)
  const onVisibility=()=>void refresh()
  document.addEventListener('visibilitychange',onVisibility)
  return ()=>{
   clearTimeout(timer)
   document.removeEventListener('visibilitychange',onVisibility)
   controller.abort()
  }
 },[cache,mountain,player,retry])

 const peak=entry?.peak
 if(entry&&!peak&&!failed)return null
 return <section className="mountain-draw-summary" aria-label="山峰抽寶進度">
  <div className="mountain-draw-heading">
   <SpiritTicketIcon size={30}/>
   <h4>山峰抽寶</h4>
   {player&&peak&&!failed&&<span className="mountain-draw-ticket" data-held={peak.hasTicket}>
    {peak.hasTicket?'本批已持籤':'本批尚未入籤'}
   </span>}
  </div>
  {!player?<p>登入後查看進度與持籤狀態。</p>:failed?<p role="status">暫時無法讀取抽寶進度。 <button type="button"
   onClick={()=>{setFailed(false);setRetry(value=>value+1)}}>重試</button></p>:peak?<>
   <div className="mountain-draw-count">
    <span><strong>{peak.progress}</strong> / {peak.target} 場</span>
    <span>{peak.remaining>0?'再 '+peak.remaining+' 場開獎':'已達抽選門檻'}</span>
   </div>
   <progress aria-label="本批合格場次" value={Math.min(peak.progress,peak.target)} max={peak.target}/>
  </>:<p role="status">正在讀取抽寶進度…</p>}
  {player&&<a className="mountain-draw-link" href={peakDrawHref(mountain)}>查看開獎紀錄 <span aria-hidden="true">↗</span></a>}
 </section>
}
