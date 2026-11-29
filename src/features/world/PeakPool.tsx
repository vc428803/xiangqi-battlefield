import {useCallback,useEffect,useRef,useState} from 'react'
import {cancelPeak,enterPeak,readPeak,type PeakStatus} from '../../lib/supabase/account'

export function PeakPool({mountainId,ready}:{mountainId:string;ready:boolean}){
 const [data,setData]=useState<PeakStatus|null>(null),[busy,setBusy]=useState(false),[error,setError]=useState(false)
 const [now,setNow]=useState(Date.now)
 const [offset,setOffset]=useState(0),version=useRef(0)
 const refresh=useCallback(async()=>{
  const n=++version.current
  try{
   const d=await readPeak(mountainId)
   if(n!==version.current)return
   setOffset(Date.parse(d.serverTime)-Date.now())
   setData(d);setNow(Date.now());setError(false)
  }catch{if(n===version.current)setError(true)}
 },[mountainId])
 useEffect(()=>{
  const onFocus=()=>{void refresh()}
  const initial=setTimeout(onFocus,0)
  window.addEventListener('focus',onFocus)
  return ()=>{clearTimeout(initial);window.removeEventListener('focus',onFocus)}
 },[refresh])
 useEffect(()=>{
  if(!data)return
  const tick=setInterval(()=>setNow(Date.now()),1000)
  const untilBoundary=Math.max(0,Date.parse(data.nextDraw)-Date.now()-offset)+1500
  // Only the player's own sealed, unresolved pool needs another read before the next boundary.
  const delay=data.awaitingWorker?2500+Math.random()*2000:untilBoundary
  const alarm=setTimeout(()=>void refresh(),delay)
  return ()=>{clearInterval(tick);clearTimeout(alarm)}
 },[data,offset,refresh])
 async function apply(cancel:boolean){
  setBusy(true)
  try{await (cancel?cancelPeak:enterPeak)(mountainId);await refresh()}catch{setError(true)}finally{setBusy(false)}
 }
 const waiting=data?.status==='waiting',selected=data?.status==='selected'
 return <section aria-label="個人資源戰">{data&&<>
 <p>今日已成立 {data.used}/10 場 · 剩餘 {10-data.used} 場 · 目前報名 {data.participants} 人</p>
 <p>下次抽選 {Math.max(0,Math.ceil((Date.parse(data.nextDraw)-now-offset)/1000))} 秒 · 個人今日 {data.personal}{data.personalLimit>0?'/'+data.personalLimit:'（不限場次）'} 場</p>
 <p role="status">{{waiting:'已報名，等待抽選',selected:'已入選',lost:'本輪未入選',finished:'上一場已結算',idle:''}[data.status]} {data.used>=10?'今日額滿':''}</p>
 {data.matchId&&(selected||data.status==='finished')&&<a href={'#peak-battle/'+data.matchId}>{selected?'前往戰場':'查看戰果'}</a>}
 <button disabled={!ready||!data.enabled||busy||selected||(!waiting&&(data.used>=10||(data.personalLimit>0&&data.personal>=data.personalLimit)))} onClick={()=>void apply(waiting)}>{waiting?'取消報名':'報名此山個人資源戰'}</button>
 </>}{!data&&!error&&<p>讀取山峰名額中…</p>}{error&&<p role="alert">報名或狀態未確認。<button onClick={()=>void refresh()}>重新讀取</button></p>}{!ready&&<small>請先登入並完成建角</small>}</section>
}
