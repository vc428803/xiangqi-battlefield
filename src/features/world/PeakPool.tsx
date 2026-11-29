import {useCallback,useEffect,useRef,useState} from 'react'
import {cancelPeak,enterPeak,readPeak,type PeakStatus} from '../../lib/supabase/account'

const focusFreshMs=5000

export function PeakPool({mountainId,ready}:{mountainId:string;ready:boolean}){
 const [data,setData]=useState<PeakStatus|null>(null),[busy,setBusy]=useState(false),[error,setError]=useState(false)
 const [now,setNow]=useState(Date.now)
 const [offset,setOffset]=useState(0)
 const pendingRead=useRef<AbortController|null>(null),lastRead=useRef(-Infinity)
 const mounted=useRef(false),writing=useRef(false),missedDraw=useRef(false)
 const refresh=useCallback(async()=>{
  if(!mounted.current||writing.current||pendingRead.current)return
  const controller=new AbortController()
  pendingRead.current=controller
  try{
   const d=await readPeak(mountainId,controller.signal)
   if(controller.signal.aborted)return
   const received=Date.now()
   lastRead.current=received
   setOffset(Date.parse(d.serverTime)-received)
   setData(d);setNow(received);setError(false)
  }catch{if(!controller.signal.aborted){lastRead.current=Date.now();setError(true)}}
  finally{if(pendingRead.current===controller)pendingRead.current=null}
 },[mountainId])
 useEffect(()=>{
  mounted.current=true
  const onFocus=()=>{
   if(document.hidden)return
   if(missedDraw.current||Date.now()-lastRead.current>=focusFreshMs){
    missedDraw.current=false
    void refresh()
   }
  }
  const initial=setTimeout(onFocus,0)
  window.addEventListener('focus',onFocus)
  document.addEventListener('visibilitychange',onFocus)
  return ()=>{
   mounted.current=false
   clearTimeout(initial);window.removeEventListener('focus',onFocus)
   document.removeEventListener('visibilitychange',onFocus)
   pendingRead.current?.abort();pendingRead.current=null
  }
 },[refresh])
 useEffect(()=>{
  if(!data)return
  const tick=setInterval(()=>setNow(Date.now()),1000)
  const untilBoundary=Math.max(0,Date.parse(data.nextDraw)-Date.now()-offset)+1500
  // Only the player's own sealed, unresolved pool needs another read before the next boundary.
  const delay=data.awaitingWorker?2500+Math.random()*2000:untilBoundary
  const alarm=setTimeout(()=>{
   if(document.hidden)missedDraw.current=true
   else void refresh()
  },delay)
  return ()=>{clearInterval(tick);clearTimeout(alarm)}
 },[data,offset,refresh])
 async function apply(cancel:boolean){
  if(writing.current)return
  writing.current=true;setBusy(true)
  pendingRead.current?.abort();pendingRead.current=null
  lastRead.current=-Infinity
  try{
   await (cancel?cancelPeak:enterPeak)(mountainId)
   writing.current=false
   await refresh()
  }catch{if(mounted.current)setError(true)}
  finally{writing.current=false;if(mounted.current)setBusy(false)}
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
