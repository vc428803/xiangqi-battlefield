import {useEffect,useId,useRef,useState} from 'react'
import {arenaAccessToken} from '../../lib/supabase/account'
import {formatHistoryTime} from './historyTime'
import './spirit-stones.css'

interface Wallet {balance:string}
interface Receipt extends Wallet {amount:number|null}
interface Entry {id:string;mode:'private'|'peak';matchId:string;amount:number;at:string}
interface History extends Wallet {entries:Entry[];next:string|null}
const balanceFreshMs=5000

const stoneImageUrl=new URL('./spirit-stone.webp',import.meta.url).href

function StoneGain({amount,lazy=false,size=22}:{amount:number;lazy?:boolean;size?:number}){
 return <span className="stone-gain">＋{amount}<img src={stoneImageUrl} alt="" width={size} height={size}
  loading={lazy?'lazy':'eager'} decoding="async"/></span>
}

function useStones<T extends Wallet>(query:string,refreshOnReturn=false){
 const [attempt,setAttempt]=useState(0)
 const [result,setResult]=useState<{query:string;attempt:number;value?:T;error?:boolean;disabled?:boolean}>()
 const pending=useRef(false),lastRead=useRef(-Infinity)
 useEffect(()=>{
  if(!refreshOnReturn)return
  const refresh=()=>{
   if(document.visibilityState!=='visible'||pending.current||Date.now()-lastRead.current<balanceFreshMs)return
   pending.current=true
   setAttempt(n=>n+1)
  }
  document.addEventListener('visibilitychange',refresh)
  return ()=>document.removeEventListener('visibilitychange',refresh)
 },[refreshOnReturn])
 useEffect(()=>{
  const controller=new AbortController()
  pending.current=true
  async function read(){
   const token=await arenaAccessToken()
   if(!token||controller.signal.aborted)throw Error()
   const response=await fetch('/pvp/stones'+query,{headers:{Authorization:'Bearer '+token},signal:controller.signal,cache:'no-store'})
   if(response.status===503){
    const failure=await response.json() as {code?:string}
    if(failure.code==='STONES_NOT_ENABLED'){
     if(!controller.signal.aborted)setResult({query,attempt,disabled:true})
     return
    }
   }
   if(!response.ok)throw Error()
   const value=await response.json() as T
   if(!/^\d+$/.test(value.balance))throw Error()
   if(!controller.signal.aborted)setResult({query,attempt,value})
  }
  void read().catch(()=>{if(!controller.signal.aborted)setResult({query,attempt,error:true})})
   .finally(()=>{if(!controller.signal.aborted){lastRead.current=Date.now();pending.current=false}})
  return ()=>controller.abort()
 },[query,attempt])
 const current=result?.query===query&&result.attempt===attempt?result:undefined
 return {...current,retry:()=>setAttempt(n=>n+1)}
}

export function StoneBalance(){
 const {value,error,disabled}=useStones<Wallet>('',true)
 return <span className="stone-balance" title={error?'靈石餘額暫時無法讀取':'持有靈石'}>靈石 {disabled?'待啟用':value?.balance??(error?'—':'…')}</span>
}

export function StoneHistory(){
 const [pages,setPages]=useState<string[]>([])
 const cursor=pages.at(-1)
 const {value,error,disabled,retry}=useStones<History>('?history=1'+(cursor?'&before='+cursor:''))
 return <section aria-label="靈石紀錄"><h3>靈石紀錄</h3>
  {disabled?<p>此環境尚未啟用靈石。</p>:error?<p role="alert">無法讀取靈石紀錄。 <button onClick={retry}>重試</button></p>:value?<>
   <p>持有靈石 <strong>{value.balance}</strong> 顆</p>
   {value.entries.length?<ol className="record-list">{value.entries.map(entry=><li key={entry.id}>
    <strong><StoneGain amount={entry.amount} lazy/> 靈石</strong> · {entry.mode==='peak'?'山峰對決':'私人好友對決'}勝利<br/>
    <time dateTime={entry.at}>{formatHistoryTime(entry.at)}</time>
   </li>)}</ol>:<p>尚無靈石取得紀錄。</p>}
   {value.next&&<button onClick={()=>setPages([...pages,value.next!])}>較早紀錄</button>}
  </>:<p role="status">讀取靈石紀錄中…</p>}
  {cursor&&<button onClick={()=>setPages(p=>p.slice(0,-1))}>較新紀錄</button>}
 </section>
}

function RewardDialog({amount,balance}:{amount:number;balance:string}){
 const dialog=useRef<HTMLDialogElement>(null)
 const trigger=useRef<HTMLButtonElement>(null)
 const title=useId()
 useEffect(()=>{
  if(dialog.current&&!dialog.current.open)dialog.current.showModal()
 },[])
 return <>
  <button type="button" ref={trigger} aria-haspopup="dialog" onClick={()=>dialog.current?.showModal()}>查看本場獎勵</button>
  <dialog ref={dialog} className="stone-reward-dialog" aria-labelledby={title} onClose={()=>trigger.current?.focus()}>
   <h2 id={title}>論道勝利</h2>
   <div className="stone-reward-item">
    <p>本場獲得</p>
    <strong><StoneGain amount={amount} size={64}/> 靈石</strong>
   </div>
   <p className="stone-reward-balance">目前持有 <strong>{balance}</strong> 顆靈石</p>
   <div className="stone-reward-actions">
    <button type="button" onClick={()=>dialog.current?.close()}>留在棋盤</button>
    <a href="#world">返回世界地圖</a>
   </div>
  </dialog>
 </>
}

function PeakVictoryReceipt({match}:{match:string}){
 const {value,error,disabled,retry}=useStones<Receipt>('?'+new URLSearchParams({mode:'peak',match}).toString())
 if(value&&value.amount!==null)return <RewardDialog amount={value.amount} balance={value.balance}/>
 return <>
  <span role="status">{disabled?'此環境尚未啟用靈石':error?'靈石結算尚未確認':!value?'正在確認本場靈石…':'此局無靈石獎勵'}</span>
  {error&&<button onClick={retry}>重新查詢</button>}
 </>
}

export function VictorySummary({peakMatch}:{peakMatch?:string}){
 return <section className="victory-stones" aria-label="勝利結算">
  <strong>論道勝利</strong>
  {peakMatch?<PeakVictoryReceipt match={peakMatch}/>:<span>已計入私人好友對決戰績</span>}
  <a href="#world">返回地圖</a>
 </section>
}
