import {useCallback,useEffect,useRef,useState} from 'react'
import {cancelPeak,enterPeak,readPeak,type PeakStatus} from '../../lib/supabase/account'
import {useCountdown} from '../../lib/useCountdown'

const focusFreshMs=5000

function DrawCountdown({deadline}:{deadline:number}){
 const seconds=useCountdown(deadline)
 const minutes=String(Math.floor(seconds/60)).padStart(2,'0')
 return <strong role="timer" aria-label="下次抽選倒數">{minutes}:{String(seconds%60).padStart(2,'0')}</strong>
}

export function PeakPool({mountainId,ready}:{mountainId:string;ready:boolean}){
 const [data,setData]=useState<PeakStatus|null>(null),[busy,setBusy]=useState(false),[error,setError]=useState(false)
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
   setData(d);setError(false)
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
  const untilBoundary=Math.max(0,Date.parse(data.nextDraw)-Date.now()-offset)+1500
  // Only the player's own sealed, unresolved pool needs another read before the next boundary.
  const delay=data.awaitingWorker?2500+Math.random()*2000:untilBoundary
  const alarm=setTimeout(()=>{
   if(document.hidden)missedDraw.current=true
   else void refresh()
  },delay)
  return ()=>clearTimeout(alarm)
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
 const personalFull=!!data&&data.personalLimit>0&&data.personal>=data.personalLimit
 const feedback=data&&{waiting:'已報名，等待抽選',selected:'已入選',lost:'本輪未入選',finished:'上一場已結算',idle:''}[data.status]
 return <section aria-label="個人資源戰" className="peak-pool">{data&&<>
   <div className="peak-stats">
     <div><span>今日剩餘</span><strong>{10-data.used}<small>場</small></strong></div>
     <div><span>下次抽選</span><DrawCountdown deadline={Date.parse(data.nextDraw)-offset}/></div>
   </div>
   <div className="peak-quota" aria-hidden="true">{Array.from({length:10},(_,i)=><i key={i} className={i<data.used?'used':undefined}/>)}</div>
   <div className="peak-ledger"><span>今日已成立 {data.used}/10 場</span><span>目前報名 {data.participants} 人</span></div>
   {feedback&&<p className="peak-notice" role="status">{feedback}</p>}
   {selected&&data.matchId ? <a className="peak-primary" href={'#peak-battle/'+data.matchId}>前往戰場</a> :
     <button className="peak-primary" disabled={!ready||!data.enabled||busy||selected||(!waiting&&(data.used>=10||personalFull))}
       aria-label={waiting?'取消報名':'報名此山個人資源戰'} onClick={()=>void apply(waiting)}>
       {waiting?'取消報名':!data.enabled?'報名尚未開放':data.used>=10?'今日額滿':personalFull?'個人今日額滿':'報名此山'}
     </button>}
   <div className="peak-personal">{ready?'個人今日 '+data.personal+(data.personalLimit>0?' / '+data.personalLimit+' 場':' 場（不限場次）'):'請先登入並完成建角'}
     {data.status==='finished'&&data.matchId&&<> · <a href={'#peak-battle/'+data.matchId}>查看戰果</a></>}
   </div>
 </>}{!data&&!error&&<p className="peak-notice">讀取山峰名額中…</p>}{error&&<p className="peak-notice" role="alert">報名或狀態未確認。<button onClick={()=>void refresh()}>重新讀取</button></p>}</section>
}
