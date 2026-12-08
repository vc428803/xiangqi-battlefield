import {useEffect,useRef,useState} from 'react'
import {arenaAccessToken} from '../../lib/supabase/account'
import {worldRead,type WorldCandidacy} from './worldSession'

type CandidateStatus=WorldCandidacy|{status:'claimed'}
const waitingInterval=30_000
const maxDelay=2_000_000_000

function nextCheck(status:CandidateStatus){
 if(status.status==='waiting')return waitingInterval
 if(status.status==='offered'){
  const untilClaimCloses=Date.parse(status.claimBy)-Date.parse(status.serverTime)
  return Math.min(maxDelay,Math.max(1000,untilClaimCloses+250))
 }
 return null
}

export function useWorldCandidacy(player:string|null,initial:WorldCandidacy|null){
 const [reading,setReading]=useState<{player:string;initial:WorldCandidacy;status:CandidateStatus;error:boolean}>()
 const refreshRef=useRef<()=>void>(()=>{})
 useEffect(()=>{
  if(!player||!initial||initial.status==='offer-expired')return
  const owner=player
  const original=initial
  const controller=new AbortController()
  let current:CandidateStatus=original
  let timer:ReturnType<typeof setTimeout>|undefined
  let running=false
  let resumeAt=0
  function schedule(delay:number|null){
   clearTimeout(timer)
   if(delay!==null&&!document.hidden&&navigator.onLine)
    timer=setTimeout(()=>void refresh(),delay)
  }
  async function refresh(){
   if(running||document.hidden||!navigator.onLine||controller.signal.aborted)return
   clearTimeout(timer)
   running=true
   let delay:number|null=60_000
   try{
    const token=await arenaAccessToken(owner)
    if(!token)throw Error('Missing session')
    current=await worldRead<CandidateStatus>('candidacy',controller.signal,token)
    delay=nextCheck(current)
    if(!controller.signal.aborted)setReading({player:owner,initial:original,status:current,error:false})
   }catch{
    if(!controller.signal.aborted)setReading({player:owner,initial:original,status:current,error:true})
   }finally{
    running=false
    resumeAt=performance.now()+1000
    if(!controller.signal.aborted)schedule(delay)
   }
  }
  function onVisibility(){
   if(document.hidden){clearTimeout(timer);return}
   if(!running)schedule(Math.max(0,resumeAt-performance.now()))
  }
  refreshRef.current=()=>void refresh()
  document.addEventListener('visibilitychange',onVisibility)
  window.addEventListener('online',onVisibility)
  void refresh()
  return ()=>{
   controller.abort()
   clearTimeout(timer)
   refreshRef.current=()=>{}
   document.removeEventListener('visibilitychange',onVisibility)
   window.removeEventListener('online',onVisibility)
  }
 },[player,initial])
 const result=reading?.player===player&&reading.initial===initial?reading:undefined
 return {status:result?.status??initial,error:result?.error??false,refresh:()=>refreshRef.current()}
}
