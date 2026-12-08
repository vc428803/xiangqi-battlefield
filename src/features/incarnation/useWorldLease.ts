import {useEffect,useRef,useState} from 'react'
import {arenaAccessToken} from '../../lib/supabase/account'
import type {WorldLease} from './worldSession'

const day=86_400_000
const checkInterval=30_000
const focusCooldown=15_000
const offsets={normal:10*day,unstable:3*day,ending:0}

function nextCheck(lease:WorldLease|null){
 if(!lease)return null
 if(lease.condition==='completing')return checkInterval
 const boundary=Date.parse(lease.expiresAt)-offsets[lease.condition]
 const now=lease.serverTime?Date.parse(lease.serverTime):Date.now()
 return Math.min(2_000_000_000,Math.max(1000,boundary-now+250))
}

export function useWorldLease(player:string|null,initial:WorldLease|null){
 const [reading,setReading]=useState<{key:string;lease:WorldLease|null;error:boolean}>()
 const key=player+'/'+(initial?.expiresAt??'')
 const refreshRef=useRef<()=>void>(()=>{})
 useEffect(()=>{
  if(!player||!initial)return
  const account=player
  const controller=new AbortController()
  let current:WorldLease|null=initial
  let running=false,last=-Infinity
  let nextAt:number|null=null
  let timer:ReturnType<typeof setTimeout>|undefined
  function schedule(delay:number|null){
   clearTimeout(timer)
   nextAt=delay===null?null:performance.now()+delay
   if(delay!==null&&!controller.signal.aborted&&!document.hidden&&navigator.onLine)
    timer=setTimeout(()=>void refresh(),delay)
  }
  async function refresh(){
   if(running||document.hidden||!navigator.onLine||controller.signal.aborted)return
   clearTimeout(timer)
   running=true
   try{
    const token=await arenaAccessToken(account)
    if(!token)throw Error('Missing session')
    const signal=AbortSignal.any([controller.signal,AbortSignal.timeout(8000)])
    const response=await fetch('/world-api/lease',{headers:{Authorization:'Bearer '+token},signal,cache:'no-store'})
    if(!response.ok)throw Error('Lease unavailable')
    const {lease}=await response.json() as {lease:WorldLease|null}
    if(!controller.signal.aborted){
     current=lease
     setReading({key,lease,error:false})
     schedule(nextCheck(lease))
    }
   }catch{
    if(!controller.signal.aborted){
     setReading({key,lease:current,error:true})
     schedule(60_000)
    }
   }finally{running=false;last=performance.now()}
  }
  function onForeground(){
   if(document.hidden){clearTimeout(timer);return}
   if(performance.now()-last>=focusCooldown)void refresh()
   else if(nextAt!==null&&!running)schedule(Math.max(0,nextAt-performance.now()))
  }
  refreshRef.current=()=>void refresh()
  document.addEventListener('visibilitychange',onForeground)
  window.addEventListener('focus',onForeground)
  window.addEventListener('online',onForeground)
  void refresh()
  return ()=>{
   controller.abort()
   clearTimeout(timer)
   refreshRef.current=()=>{}
   document.removeEventListener('visibilitychange',onForeground)
   window.removeEventListener('focus',onForeground)
   window.removeEventListener('online',onForeground)
  }
 },[player,initial,key])
 const result=reading?.key===key?reading:undefined
 return {lease:result?result.lease:initial,error:result?.error??false,refresh:()=>refreshRef.current()}
}
