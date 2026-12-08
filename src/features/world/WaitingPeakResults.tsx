import {useEffect,useState,type KeyboardEvent,type RefObject} from 'react'
import {useCountdown} from '../../lib/useCountdown'
import {mountains,type Mountain} from './catalog'

interface WaitingPeak {
 mountainId:string
 participants:number
 remaining:number
}

interface WaitingSnapshot {
 enabled:boolean
 deadline:number
 peaks:WaitingPeak[]
}

const byId=new Map(mountains.map(peak=>[peak.id,peak]))

function parseSnapshot(value:unknown):WaitingSnapshot{
 if(!value||typeof value!=='object'||!('enabled' in value)||typeof value.enabled!=='boolean'
  ||!('nextDraw' in value)||typeof value.nextDraw!=='string'
  ||!('serverTime' in value)||typeof value.serverTime!=='string'
  ||!('peaks' in value)||!Array.isArray(value.peaks))throw Error('Invalid waiting peaks')
 const interval=Date.parse(value.nextDraw)-Date.parse(value.serverTime)
 if(!Number.isFinite(interval))throw Error('Invalid draw time')
 const peaks=value.peaks.map((peak:unknown):WaitingPeak=>{
  if(!peak||typeof peak!=='object'||!('mountainId' in peak)||typeof peak.mountainId!=='string'
   ||!('participants' in peak)||typeof peak.participants!=='number'||!Number.isSafeInteger(peak.participants)||peak.participants<1
   ||!('remaining' in peak)||typeof peak.remaining!=='number'||!Number.isInteger(peak.remaining)||peak.remaining<1||peak.remaining>10)
   throw Error('Invalid waiting peak')
  return {mountainId:peak.mountainId,participants:peak.participants,remaining:peak.remaining}
 })
 return {enabled:value.enabled,deadline:Date.now()+Math.max(0,interval),peaks}
}

function DrawCountdown({deadline}:{deadline:number}){
 const left=useCountdown(deadline)
 return <time>{Math.floor(left/60)}:{String(left%60).padStart(2,'0')}</time>
}

interface WaitingPeakResultsProps {
 list:RefObject<HTMLDivElement|null>
 results:readonly Mountain[]|null
 select:(peak:Mountain)=>void
 resultKey:(event:KeyboardEvent<HTMLButtonElement>,index:number)=>void
}

export function WaitingPeakResults({list,results,select,resultKey}:WaitingPeakResultsProps){
 const [request,refresh]=useState(0)
 const [response,setResponse]=useState<{request:number;snapshot:WaitingSnapshot|null}>()
 const pending=response?.request!==request
 const snapshot=pending?null:response.snapshot
 const deadline=snapshot?.enabled?snapshot.deadline:0

 useEffect(()=>{
  const controller=new AbortController()
  void fetch('/peak-api/waiting',{signal:controller.signal,credentials:'omit'}).then(async result=>{
   if(!result.ok)throw Error('Waiting peaks unavailable')
   return parseSnapshot(await result.json())
  }).then(snapshot=>{if(!controller.signal.aborted)setResponse({request,snapshot})})
   .catch(()=>{if(!controller.signal.aborted)setResponse({request,snapshot:null})})
  return ()=>controller.abort()
 },[request])

 useEffect(()=>{
  if(!deadline)return
  let timer:ReturnType<typeof setTimeout>|undefined
  const schedule=()=>{
   clearTimeout(timer)
   if(!document.hidden)timer=setTimeout(()=>refresh(value=>value+1),Math.max(750,deadline-Date.now()+250))
  }
  schedule()
  document.addEventListener('visibilitychange',schedule)
  return ()=>{clearTimeout(timer);document.removeEventListener('visibilitychange',schedule)}
 },[deadline])

 const matching=results&&new Set(results.map(peak=>peak.id))
 const rows=snapshot?.enabled?snapshot.peaks.flatMap(entry=>{
  const peak=byId.get(entry.mountainId)
  return peak&&(!matching||matching.has(peak.id))?[{entry,peak}]:[]
 }):[]
 const message=pending?'讀取候戰山峰…':!snapshot?'候戰山峰暫時無法讀取':!snapshot.enabled?'資源戰報名尚未開放':
  results?'沒有符合搜尋的候戰山峰':'目前沒有符合資格的候戰報名'

 return <div className="peak-results peak-waiting" ref={list} aria-label="候戰山峰" aria-busy={pending}>
  <div className="peak-waiting-heading">
   <span>{snapshot?.enabled?<>下輪抽選 <DrawCountdown deadline={deadline}/></>:'候戰山峰'}</span>
   <button type="button" onClick={()=>refresh(value=>value+1)} disabled={pending}>更新名單</button>
  </div>
  {rows?.length?rows.map(({entry,peak},index)=><button type="button" data-peak-result key={peak.id}
   onClick={()=>select(peak)} onKeyDown={event=>resultKey(event,index)}>{peak.name}
   <small>已有 {entry.participants} 位候戰 · 今日剩 {entry.remaining} 場</small>
  </button>):<p role="status">{message}</p>}
 </div>
}
