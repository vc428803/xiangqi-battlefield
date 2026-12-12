import {useCallback,useEffect,useState,useSyncExternalStore} from 'react'
import {useStones,type Wallet} from './useStones'
import {formatHistoryTime} from './historyTime'
import {SpiritTicketIcon} from './SpiritTicketIcon'
import {confirmedBalance,observeBalance,settledWallet} from './walletUpdates'
import './spirit-stones.css'

interface PeakJourney {
 counted:boolean
 earnedTicket:boolean
 renewed:boolean
 expiresAt:string|null
}
interface Receipt extends Wallet {amount:number|null;journey?:PeakJourney|null}
interface Entry {id:string;mode:'private'|'peak'|'computer';matchId:string;amount:number;at:string}
interface History extends Wallet {entries:Entry[];next:string|null}

const stoneImageUrl=new URL('./spirit-stone.webp',import.meta.url).href
const stoneSources={peak:'山峰對決',private:'私人好友對決',computer:'電腦對局'} as const

function StoneGain({amount,lazy=false,size=22}:{amount:number;lazy?:boolean;size?:number}){
 return <span className="stone-gain">＋{amount}<img src={stoneImageUrl} alt="" width={size} height={size}
  loading={lazy?'lazy':'eager'} decoding="async"/></span>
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

const leaseDate=new Intl.DateTimeFormat('zh-TW',{dateStyle:'medium',timeStyle:'short',timeZone:'Asia/Taipei'})

function PeakJourneyFacts({journey}:{journey:PeakJourney}){
 return <ul className="peak-journey-facts" aria-label="本場山峰結算">
  <li><SpiritTicketIcon size={32}/><div>
   <strong>{journey.earnedTicket?'本場取得 1 張靈籤':'本場未新增靈籤'}</strong>
   <small>{journey.counted?'本場已計入山峰抽寶進度':'本場未計入山峰抽寶進度'}</small>
  </div></li>
  {journey.expiresAt&&<li className="peak-journey-lease"><div>
   <strong>{journey.renewed?'寄宿已續期 30 天':'目前寄宿期限'}</strong>
   <small><time dateTime={journey.expiresAt}>{leaseDate.format(new Date(journey.expiresAt))}</time>（台灣時間）</small>
  </div></li>}
 </ul>
}

export function PeakMatchReceipt({match,playerId,winner}:{match:string;playerId:string;winner:boolean}){
 const {value,error,disabled,retry}=useStones<Receipt>(playerId,'?'+new URLSearchParams({mode:'peak',match}).toString())
 const amount=value?.amount
 const confirmed=typeof amount==='number'&&Number.isInteger(amount)&&amount>=1&&amount<=5
 useEffect(()=>{
  if(confirmed)settledWallet(playerId,match)
 },[confirmed,match,playerId])
 const unconfirmed=error||(value && amount!==null)
 return <>
  {winner&&(value&&confirmed?<div className="peak-receipt" role="status">
   <p>本場獲得</p>
   <strong><StoneGain amount={amount} size={56}/> 靈石</strong>
   <p>目前持有 <b>{value.balance}</b> 顆靈石</p>
  </div>:<>
   <span role="status">{disabled?'此環境尚未啟用靈石':unconfirmed?'靈石結算尚未確認':!value?'正在確認本場靈石…':'此局無靈石獎勵'}</span>
   {unconfirmed&&<button onClick={retry}>重新查詢</button>}
  </>)}
  {value?.journey?<PeakJourneyFacts journey={value.journey}/>:!winner&&<>
   <span role="status">{disabled||value?'暫無寄宿或抽寶結算資料':error?'山峰結算尚未確認':'正在確認本場山峰結算…'}</span>
   {error&&<button onClick={retry}>重新查詢</button>}
  </>}
 </>
}
