import {useEffect,useRef,useState} from 'react'
import {readPeakDraws,watchPeakDraws,type PeakDrawDirectory,type PeakDrawResult} from './useMarket'

export const drawKey=(draw:PeakDrawResult)=>draw.mountain+'/'+draw.milestone

export function usePeakDraws(player:string,mountain?:string){
 const [data,setData]=useState<PeakDrawDirectory|null>(null)
 const [error,setError]=useState('')
 const [busy,setBusy]=useState(true)
 const [reveal,setReveal]=useState<string|null>(null)
 const manual=useRef<()=>void>(()=>{})

 useEffect(()=>{
  const controller=new AbortController()
  const {signal}=controller
  let previous:PeakDrawDirectory|null=null
  let reading=false,queued:boolean|null=null,attempts=0
  let retry:ReturnType<typeof setTimeout>|undefined

  async function refresh(animate:boolean){
   if(signal.aborted)return
   if(reading){queued=animate||queued===true;return}
   reading=true
   setBusy(true)
   setError('')
   try{
    const result=await (mountain?readPeakDraws(player,signal,mountain):readPeakDraws(player,signal))
    if(signal.aborted)return
    if(animate&&previous&&!document.hidden){
     const seen=new Set(previous.recentDraws.map(drawKey))
     const latest=result.recentDraws.find(draw=>!seen.has(drawKey(draw)))
     if(latest)setReveal(drawKey(latest))
    }
    previous=result
    setData(result)
   }catch(cause){
    if(!signal.aborted)setError(cause instanceof Error?cause.message:'暫時無法讀取山峰抽寶進度。')
   }finally{
    reading=false
    if(!signal.aborted){
     setBusy(false)
     if(queued!==null){const next=queued;queued=null;void refresh(next)}
    }
   }
  }

  // On a slow or unavailable stream, a standalone snapshot still opens the page.
  const firstRead=setTimeout(()=>{if(!previous&&!reading)void refresh(false)},1500)
  async function connect(){
   try{
    await watchPeakDraws(player,signal,ready=>{
     attempts=0
     clearTimeout(firstRead)
     void refresh(!ready)
    })
   }catch{ /* Reconnect and refresh when the server confirms the new stream. */ }
   if(signal.aborted)return
   clearTimeout(firstRead)
   if(!previous&&!reading&&attempts===0)void refresh(false)
   retry=setTimeout(()=>void connect(),Math.min(30_000,1500*2**Math.min(attempts++,5)))
  }
  manual.current=()=>void refresh(false)
  void connect()
  return ()=>{controller.abort();clearTimeout(firstRead);clearTimeout(retry)}
 },[player,mountain])

 return {data,error,busy,reveal,setReveal,refresh:()=>manual.current()}
}
