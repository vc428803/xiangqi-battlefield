import {useCallback,useEffect,useRef,useState,useSyncExternalStore} from 'react'
import {arenaAccessToken} from '../../lib/supabase/account'
import {formatHistoryTime} from './historyTime'
import {confirmBalance,confirmedBalance,listenWallet,nextWalletRead,observeBalance,settledWallet} from './walletUpdates'
import './spirit-stones.css'

interface Wallet {balance:string}
interface Receipt extends Wallet {amount:number|null}
interface Entry {id:string;mode:'private'|'peak'|'computer';matchId:string;amount:number;at:string}
interface History extends Wallet {entries:Entry[];next:string|null}
const balanceFreshMs=5000

const stoneImageUrl=new URL('./spirit-stone.webp',import.meta.url).href
const stoneSources={peak:'山峰對決',private:'私人好友對決',computer:'電腦對局'} as const

function StoneGain({amount,lazy=false,size=22}:{amount:number;lazy?:boolean;size?:number}){
 return <span className="stone-gain">＋{amount}<img src={stoneImageUrl} alt="" width={size} height={size}
  loading={lazy?'lazy':'eager'} decoding="async"/></span>
}

function useStones<T extends Wallet>(playerId:string,query:string,refreshOnReturn=false){
 const [attempt,setAttempt]=useState(0)
 const [result,setResult]=useState<{query:string;playerId:string;attempt:number;value?:T;error?:boolean;disabled?:boolean}>()
 const pending=useRef(false),lastRead=useRef(-Infinity)
 useEffect(()=>{
  if(!refreshOnReturn)return
  const refresh=()=>{
   if(document.visibilityState!=='visible'||pending.current||Date.now()-lastRead.current<balanceFreshMs)return
   pending.current=true
   setAttempt(n=>n+1)
  }
  const stop=listenWallet(playerId,()=>{setAttempt(n=>n+1)})
  window.addEventListener('focus',refresh)
  document.addEventListener('visibilitychange',refresh)
  return ()=>{stop();window.removeEventListener('focus',refresh);document.removeEventListener('visibilitychange',refresh)}
 },[refreshOnReturn,playerId])
 useEffect(()=>{
  const controller=new AbortController(),readOrder=nextWalletRead()
  pending.current=true
  async function read(){
   const token=await arenaAccessToken(playerId)
   if(!token||controller.signal.aborted)throw Error()
   const response=await fetch('/pvp/stones'+query,{headers:{Authorization:'Bearer '+token},signal:controller.signal,cache:'no-store'})
   if(response.status===503){
    const failure=await response.json() as {code?:string}
    if(failure.code==='STONES_NOT_ENABLED'){
     if(!controller.signal.aborted)setResult({query,playerId,attempt,disabled:true})
     return
    }
   }
   if(!response.ok)throw Error()
   const value=await response.json() as T
   if(!/^\d+$/.test(value.balance))throw Error()
   if(!controller.signal.aborted){
    confirmBalance(playerId,readOrder,value.balance)
    setResult({query,playerId,attempt,value})
   }
  }
  void read().catch(()=>{if(!controller.signal.aborted)setResult({query,playerId,attempt,error:true})})
   .finally(()=>{if(!controller.signal.aborted){lastRead.current=Date.now();pending.current=false}})
  return ()=>controller.abort()
 },[query,attempt,playerId])
 const current=result?.playerId===playerId&&result.query===query&&result.attempt===attempt?result:undefined
 return {...current,retry:()=>setAttempt(n=>n+1)}
}

export function StoneBalance({playerId}:{playerId:string}){
 const subscribe=useCallback((listener:()=>void)=>observeBalance(playerId,listener),[playerId])
 const balance=useSyncExternalStore(subscribe,()=>confirmedBalance(playerId))
 const {error,disabled}=useStones<Wallet>(playerId,'',true)
 return <span className="stone-balance" title={error?'靈石餘額暫時無法讀取':'持有靈石'}>
  <img src={stoneImageUrl} width={18} height={18} decoding="async" alt=""/>
  靈石 {disabled?'待啟用':error?'—':balance??'…'}
 </span>
}

export function StoneHistory({playerId}:{playerId:string}){
 const [pages,setPages]=useState<string[]>([])
 const cursor=pages.at(-1)
 const {value,error,disabled,retry}=useStones<History>(playerId,'?history=1'+(cursor?'&before='+cursor:''),true)
 return <section className="stone-ledger" aria-label="靈石紀錄">
  {disabled?<p>此環境尚未啟用靈石。</p>:error?<p role="alert">無法讀取靈石紀錄。 <button onClick={retry}>重試</button></p>:value?<>
   <p className="stone-ledger-balance"><img src={stoneImageUrl} width={38} height={38} decoding="async" alt=""/>
    持有靈石 <strong>{value.balance}</strong> 顆
   </p>
   {value.entries.length?<ol className="stone-ledger-entries">{value.entries.map(entry=><li key={entry.id}>
    <span>{stoneSources[entry.mode]}勝利</span>
    <time dateTime={entry.at}>{formatHistoryTime(entry.at)}</time>
    <strong><StoneGain amount={entry.amount} lazy/> 靈石</strong>
   </li>)}</ol>:<p>尚無靈石取得紀錄。</p>}
   {value.next&&<button onClick={()=>setPages([...pages,value.next!])}>較早紀錄</button>}
  </>:<p role="status">讀取靈石紀錄中…</p>}
  {cursor&&<button onClick={()=>setPages(p=>p.slice(0,-1))}>較新紀錄</button>}
 </section>
}

export function PeakVictoryReceipt({match,playerId}:{match:string;playerId:string}){
 const {value,error,disabled,retry}=useStones<Receipt>(playerId,'?'+new URLSearchParams({mode:'peak',match}).toString())
 const amount=value?.amount
 const confirmed=typeof amount==='number'&&Number.isInteger(amount)&&amount>=1&&amount<=5
 useEffect(()=>{
  if(confirmed)settledWallet(playerId,match)
 },[confirmed,match,playerId])
 if(value&&confirmed)return <div className="peak-receipt" role="status">
  <p>本場獲得</p>
  <strong><StoneGain amount={amount} size={56}/> 靈石</strong>
  <p>目前持有 <b>{value.balance}</b> 顆靈石</p>
 </div>
 const unconfirmed=error||(value && amount!==null)
 return <>
  <span role="status">{disabled?'此環境尚未啟用靈石':unconfirmed?'靈石結算尚未確認':!value?'正在確認本場靈石…':'此局無靈石獎勵'}</span>
  {unconfirmed&&<button onClick={retry}>重新查詢</button>}
 </>
}
