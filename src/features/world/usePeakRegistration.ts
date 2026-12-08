import {useCallback,useEffect,useRef,useState} from 'react'
import {cancelPeak,enterPeak,readPeak,type PeakStatus} from '../../lib/supabase/account'
import {warmBoardPortraits} from '../../game/cultivation/portraitUrls'
import {loadArena} from '../pvp/loadArena'
import {settledWallet} from '../profile/walletUpdates'

const focusFreshMs=5_000
const maxDeadlineChecks=3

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

export function usePeakRegistration(mountainId:string,ready:boolean,playerId?:string){
 const [snapshot,setSnapshot]=useState<{data:PeakStatus;offset:number}|null>(null)
 const [busy,setBusy]=useState(false)
 const [error,setError]=useState(false)
 const data=snapshot?.data??null
 const offset=snapshot?.offset??0
 const requests=useRef({mounted:false,writing:false,pendingRead:null as AbortController|null,lastResponseAt:-Infinity})
 const refreshOnReturn=useRef(false)
 const deadlineChecks=useRef({key:'',count:0})

 const refresh=useCallback(async()=>{
  const request=requests.current
  if(!request.mounted||request.writing||request.pendingRead)return
  const controller=new AbortController()
  request.pendingRead=controller
  try{
   const status=await readPeak(mountainId,controller.signal)
   if(controller.signal.aborted)return
   const received=Date.now()
   request.lastResponseAt=received
   setSnapshot({data:status,offset:Date.parse(status.serverTime)-received})
   setError(false)
  }catch{
   if(!controller.signal.aborted){
    request.lastResponseAt=Date.now()
    setError(true)
   }
  }finally{
   if(request.pendingRead===controller)request.pendingRead=null
  }
 },[mountainId])

 useEffect(()=>{
  const request=requests.current
  request.mounted=true
  const onFocus=()=>{
   if(document.hidden)return
   if(refreshOnReturn.current||Date.now()-request.lastResponseAt>=focusFreshMs){
    refreshOnReturn.current=false
    void refresh()
   }
  }
  const initial=setTimeout(onFocus,0)
  window.addEventListener('focus',onFocus)
  document.addEventListener('visibilitychange',onFocus)
  return ()=>{
   request.mounted=false
   clearTimeout(initial)
   window.removeEventListener('focus',onFocus)
   document.removeEventListener('visibilitychange',onFocus)
   request.pendingRead?.abort()
   request.pendingRead=null
  }
 },[refresh])

 useEffect(()=>{
  if(!data)return
  const {key,count,checkTurn,delay}=nextRefresh(data,offset,deadlineChecks.current)
  deadlineChecks.current={key,count}
  const alarm=setTimeout(()=>{
   if(document.hidden){refreshOnReturn.current=true;return}
   if(checkTurn)deadlineChecks.current.count++
   void refresh()
  },delay)
  return ()=>clearTimeout(alarm)
 },[data,offset,refresh])

 async function submit(cancel:boolean){
  const request=requests.current
  if(request.writing)return
  request.writing=true
  setBusy(true)
  request.pendingRead?.abort()
  request.pendingRead=null
  request.lastResponseAt=-Infinity
  try{
   await (cancel?cancelPeak:enterPeak)(mountainId)
   request.writing=false
   await refresh()
  }catch{
   if(request.mounted)setError(true)
  }finally{
   request.writing=false
   if(request.mounted)setBusy(false)
  }
 }

 useEffect(()=>{
  if(!ready||!playerId||data?.status!=='waiting')return
  const controller=new AbortController()
  const warm=()=>{if(!document.hidden)void warmBoardPortraits(controller.signal)}
  void loadArena().catch(()=>{})
  warm()
  document.addEventListener('visibilitychange',warm)
  return ()=>{
   controller.abort()
   document.removeEventListener('visibilitychange',warm)
  }
 },[data?.status,ready,playerId])

 useEffect(()=>{
  if(ready&&playerId&&data?.status==='finished'&&data.matchId)settledWallet(playerId,data.matchId)
 },[data?.status,data?.matchId,ready,playerId])

 return {data,offset,busy,error,refresh,submit}
}
