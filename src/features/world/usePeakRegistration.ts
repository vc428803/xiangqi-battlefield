import {useCallback,useEffect,useRef,useState} from 'react'
import {cancelPeak,enterPeak,readPeak,type PeakStatus} from '../../lib/supabase/account'
import {warmBoardPortraits} from '../../game/cultivation/portraitUrls'
import {loadArena} from '../pvp/loadArena'
import {settledWallet} from '../profile/walletUpdates'

const focusFreshMs=5_000
const maxDeadlineChecks=3
const maxReadRetries=3
type PeakWrite='enter'|'cancel'

function confirmsWrite(status:PeakStatus,write:PeakWrite){
 if(write==='cancel')return status.status!=='waiting'&&status.status!=='selected'
 return status.status==='waiting'||(status.status==='selected'&&!!status.matchId)
}

function nextRefresh(data:PeakStatus,offset:number,deadlineChecks:{key:string;count:number}){
 const now=Date.now()
 const drawGrace=data.status==='waiting'?350+Math.random()*250:1500
 const deadline=data.status==='selected'&&data.turn?Date.parse(data.turn.deadline):null
 const key=data.matchId+'/'+deadline
 const count=key===deadlineChecks.key?deadlineChecks.count:0
 const checkTurn=deadline!==null&&count<maxDeadlineChecks

 // Prioritize the current turn deadline, then allow an awaiting draw worker time to finish.
 const delay=checkTurn?Math.max(1000*2**count,deadline-offset-now+250):
  data.awaitingWorker?2500+Math.random()*2000:Math.max(0,Date.parse(data.nextDraw)-now-offset)+drawGrace
 return {key,count,checkTurn,delay}
}

export function usePeakRegistration(mountainId:string,ready:boolean,playerId?:string,{warmArena=true}={}){
 const [snapshot,setSnapshot]=useState<{data:PeakStatus;offset:number}|null>(null)
 const [busy,setBusy]=useState(false)
 const [error,setError]=useState(false)
 const [readFailures,setReadFailures]=useState(0)
 const data=snapshot?.data??null
 const offset=snapshot?.offset??0
 const requests=useRef({mounted:false,writing:false,pendingRead:null as AbortController|null,
  lastResponseAt:-Infinity,unconfirmedWrite:null as PeakWrite|null})
 const refreshOnReturn=useRef(false)
 const deadlineChecks=useRef({key:'',count:0})

 const refresh=useCallback(async(afterWrite=false)=>{
  const request=requests.current
  if(!request.mounted||(request.writing&&!afterWrite)||request.pendingRead)return
  const controller=new AbortController()
  request.pendingRead=controller
  refreshOnReturn.current=false
  try{
   const status=await readPeak(mountainId,controller.signal,playerId)
   if(controller.signal.aborted)return
   const received=Date.now()
   request.lastResponseAt=received
   setSnapshot({data:status,offset:Date.parse(status.serverTime)-received})
   if(request.unconfirmedWrite&&confirmsWrite(status,request.unconfirmedWrite))request.unconfirmedWrite=null
   setError(request.unconfirmedWrite!==null)
   setReadFailures(0)
   return status
  }catch{
   if(!controller.signal.aborted){
    request.lastResponseAt=Date.now()
    setError(true)
    setReadFailures(count=>Math.min(count+1,maxReadRetries+1))
   }
  }finally{
   if(request.pendingRead===controller)request.pendingRead=null
  }
 },[mountainId,playerId])

 useEffect(()=>{
  const request=requests.current
  request.mounted=true
  const onFocus=()=>{
   if(document.hidden)return
   if(!navigator.onLine){refreshOnReturn.current=true;return}
   if(refreshOnReturn.current||Date.now()-request.lastResponseAt>=focusFreshMs)void refresh()
  }
  const onOffline=()=>{refreshOnReturn.current=true}
  const initial=setTimeout(onFocus,0)
  window.addEventListener('focus',onFocus)
  window.addEventListener('offline',onOffline)
  window.addEventListener('online',onFocus)
  document.addEventListener('visibilitychange',onFocus)
  return ()=>{
   request.mounted=false
   clearTimeout(initial)
   window.removeEventListener('focus',onFocus)
   window.removeEventListener('offline',onOffline)
   window.removeEventListener('online',onFocus)
   document.removeEventListener('visibilitychange',onFocus)
   request.pendingRead?.abort()
   request.pendingRead=null
  }
 },[refresh])

 useEffect(()=>{
  if(readFailures>maxReadRetries||(!data&&readFailures===0))return
  // Use the same timer for a draw boundary or a failed read. Never retry a registration write.
  const boundary=readFailures===0&&data?nextRefresh(data,offset,deadlineChecks.current):null
  const delay=boundary?.delay??(1000*2**(readFailures-1)+Math.random()*250)
  if(boundary)deadlineChecks.current={key:boundary.key,count:boundary.count}
  const alarm=setTimeout(()=>{
   if(document.hidden||!navigator.onLine){refreshOnReturn.current=true;return}
   if(boundary?.checkTurn)deadlineChecks.current.count++
   void refresh()
  },delay)
  return ()=>clearTimeout(alarm)
 },[data,offset,readFailures,refresh])

 async function submit(cancel:boolean){
  const request=requests.current
  if(request.writing)return
  request.writing=true
  setBusy(true)
  request.pendingRead?.abort()
  request.pendingRead=null
  request.lastResponseAt=-Infinity
  request.unconfirmedWrite=null
  try{
   try{
    await (cancel?cancelPeak:enterPeak)(mountainId,playerId)
   }catch{
    // The server may have committed before the response was lost. Check state without repeating the write.
    request.unconfirmedWrite=cancel?'cancel':'enter'
   }
   return await refresh(true)
  }finally{
   request.writing=false
   if(request.mounted)setBusy(false)
  }
 }

 useEffect(()=>{
  if(!warmArena||!ready||!playerId||data?.status!=='waiting')return
  const controller=new AbortController()
  const warm=()=>{if(!document.hidden)void warmBoardPortraits(controller.signal)}
  void loadArena().catch(()=>{})
  warm()
  document.addEventListener('visibilitychange',warm)
  return ()=>{
   controller.abort()
   document.removeEventListener('visibilitychange',warm)
  }
 },[data?.status,ready,playerId,warmArena])

 useEffect(()=>{
  if(ready&&playerId&&data?.status==='finished'&&data.matchId)settledWallet(playerId,data.matchId)
 },[data?.status,data?.matchId,ready,playerId])

 return {data,offset,busy,error,refresh,submit}
}
