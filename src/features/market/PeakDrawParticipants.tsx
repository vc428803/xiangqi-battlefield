import {useEffect,useId,useRef,useState} from 'react'
import {readPeakDrawRoster,type PeakDrawResult,type PeakDrawRoster} from './useMarket'

export default function PeakDrawParticipants({player,draw}:{player:string;draw:PeakDrawResult}){
 const panelId=useId()
 const active=useRef<AbortController|null>(null)
 const [open,setOpen]=useState(false)
 const [busy,setBusy]=useState(false)
 const [error,setError]=useState('')
 const [roster,setRoster]=useState<PeakDrawRoster|null>(null)

 useEffect(()=>()=>active.current?.abort(),[])

 async function load(){
  if(active.current||roster)return
  const controller=new AbortController()
  active.current=controller
  setBusy(true)
  setError('')
  try{
   const data=await readPeakDrawRoster(player,draw,controller.signal)
   if(!controller.signal.aborted)setRoster(data)
  }catch{
   if(!controller.signal.aborted)setError('入籤名單暫時無法載入。')
  }finally{
   active.current=null
   if(!controller.signal.aborted)setBusy(false)
  }
 }

 if(!draw.canViewRoster)return null
 return <div className="peak-draw-participants">
  <button type="button" className="peak-draw-quiet" aria-expanded={open} aria-controls={panelId}
   onClick={()=>{setOpen(!open);if(!open&&!error)void load()}}>
   {open?'收起入籤名單':'查看入籤名單與得主'}
  </button>
  <section id={panelId} hidden={!open} aria-label="本批入籤名單">
   {busy&&<p role="status">讀取入籤名單…</p>}
   {error&&<p role="alert">{error} <button type="button" className="peak-draw-quiet" onClick={()=>void load()}>重新讀取名單</button></p>}
   {roster&&<>
    <header className="peak-draw-roster-heading"><h4>入籤名冊</h4><span>{roster.participants.length} 位修士</span></header>
    <ul aria-label={roster.participants.length+' 位入籤修士'}>
     {roster.participants.map(({name,isWinner,isViewer},index)=><li key={index} data-winner={isWinner}>
      <span>{name}</span>{isWinner&&<strong>中選得主</strong>}{isViewer&&<small>你</small>}
     </li>)}
    </ul>
   </>}
  </section>
 </div>
}
