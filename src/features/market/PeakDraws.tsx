import {useEffect,useRef,useState,type Ref} from 'react'
import {useStore} from 'zustand'
import {account} from '../../lib/supabase/account'
import {formatMarketDate} from './marketFormat'
import type {PeakDraw,PeakDrawResult} from './useMarket'
import {drawKey,usePeakDraws} from './usePeakDraws'
import {PeakDrawHeading,PeakDrawOutcome,PeakDrawReveal} from './PeakDrawReveal'
import PeakDrawParticipants from './PeakDrawParticipants'
import './market.css'
import './peak-draws.css'
import './market-spring.css'
import {MarketSpringFrame} from './MarketSpringFrame'
import {SpiritTicketIcon} from '../profile/SpiritTicketIcon'

const mountainPageSize=12
type FocusedMountain={id:string;name:string}

function focusSection(section:HTMLElement|null){
 section?.focus({preventScroll:true})
 section?.scrollIntoView?.({block:'start',behavior:'instant'})
}

function DrawCard({peak,visit}:{peak:PeakDraw;visit:(id:string)=>void}){
 const {id,name,progress,target,remaining,hasTicket,waitingDraw,waitingAward}=peak
 return <li className="peak-draw-card">
  <header><h3 className="peak-draw-mountain">{name}</h3></header>
  <div className="peak-draw-meter">
   <p className="peak-draw-distance">{remaining>0?<>還差 <strong>{remaining}</strong> 場抽選</>:'已達抽選門檻'}</p>
   <span>{progress} / {target} 場</span>
  </div>
  <progress aria-label={name+'本批累積'} value={Math.min(progress,target)} max={target}/>
  <footer className="peak-draw-details">
   <span className={hasTicket?'peak-draw-ticket':undefined}>{hasTicket?'已取得本批抽選資格':'本批尚未取得資格'}</span>
   <button type="button" className="peak-draw-quiet" onClick={()=>visit(id)}>前往山峰 <span aria-hidden="true">↗</span></button>
  </footer>
  {(waitingDraw>0||waitingAward>0)&&<p className="peak-draw-pending">
   {waitingDraw>0&&<span>{waitingDraw} 件保留至後續抽選</span>}
   {waitingAward>0&&<span>{waitingAward} 件已抽中、等待發放</span>}
  </p>}
 </li>
}

function MountainProgressList({peaks,visit}:{peaks:PeakDraw[];visit:(id:string)=>void}){
 const [limit,setLimit]=useState(mountainPageSize)
 const grid=useRef<HTMLOListElement>(null)
 const firstAdded=useRef<number|null>(null)
 const visible=peaks.slice(0,limit)
 const remaining=peaks.length-visible.length

 useEffect(()=>{
  const index=firstAdded.current
  if(index===null)return
  firstAdded.current=null
  const next=grid.current?.children.item(index)?.querySelector('button')
  next?.focus({preventScroll:true})
  next?.closest('li')?.scrollIntoView?.({block:'nearest',behavior:'instant'})
 },[limit])

 return <>
  <ol ref={grid} className="peak-draw-grid">{visible.map(peak=><DrawCard key={peak.id} peak={peak} visit={visit}/>)}</ol>
  {peaks.length>mountainPageSize&&<footer className="peak-draw-list-end">
   <span role="status">已顯示 {visible.length}／{peaks.length} 座山峰</span>
   {remaining>0&&<button type="button" className="peak-draw-quiet" onClick={()=>{
    firstAdded.current=visible.length
    setLimit(current=>current+mountainPageSize)
   }}>再顯示 {Math.min(mountainPageSize,remaining)} 座山峰</button>}
  </footer>}
 </>
}

function HistoryEntry({draw,player,replay}:{draw:PeakDrawResult;player:string;replay:(draw:PeakDrawResult)=>void}){
 return <li>
  <PeakDrawHeading draw={draw}/>
  <PeakDrawOutcome draw={draw}/>
  <button type="button" className="peak-draw-quiet" onClick={()=>replay(draw)}>重播開獎</button>
  <PeakDrawParticipants draw={draw} player={player}/>
 </li>
}

function DrawHistory({history,player,replay,sectionRef}:{history:PeakDrawResult[];player:string;replay:(draw:PeakDrawResult)=>void;sectionRef:Ref<HTMLElement>}){
 const [latest,...older]=history
 return <aside ref={sectionRef} tabIndex={-1} className="peak-draw-history market-panel" aria-labelledby="peak-draw-history-title" data-has-records={!!latest}>
  <header><h2 id="peak-draw-history-title">開獎紀錄</h2></header>
  {latest?<ol className="peak-draw-results"><HistoryEntry key={drawKey(latest)} draw={latest} player={player} replay={replay}/></ol>
   :<p className="peak-draw-empty">目前還沒有開獎紀錄。</p>}
  {older.length>0&&<details className="peak-draw-older">
   <summary>較早紀錄（{older.length}）</summary>
   <ol className="peak-draw-results" start={2}>{older.map(draw=><HistoryEntry key={drawKey(draw)} draw={draw} player={player} replay={replay}/>)}</ol>
  </details>}
 </aside>
}

function DrawDirectory({player,visit,mountain}:{player:string;visit:(id:string)=>void;mountain?:FocusedMountain}){
 const {data,error,busy,reveal,setReveal,refresh}=usePeakDraws(player,mountain?.id)
 const [query,setQuery]=useState('')
 const [replay,setReplay]=useState(0)
 const [myTickets,setMyTickets]=useState(false)
 const spotlight=useRef<HTMLElement>(null)
 const historySection=useRef<HTMLElement>(null)
 const focusedHistory=useRef(false)
 const search=query.trim()
 const results=data?.peaks.filter(peak=>(!myTickets||peak.hasTicket)&&peak.name.includes(search))
 const ticketCount=data?.peaks.filter(peak=>peak.hasTicket).length??0
 const recent=data?.recentDraws??[]
 const active=recent.find(draw=>drawKey(draw)===reveal)
 const history=recent.filter(draw=>draw!==active)
 useEffect(()=>{
  if(replay)focusSection(spotlight.current)
 },[replay])
 useEffect(()=>{
  if(!mountain||!data||focusedHistory.current)return
  focusedHistory.current=true
  focusSection(historySection.current)
 },[mountain,data])
 function showReplay(draw:PeakDrawResult){
  setReveal(drawKey(draw))
  setReplay(n=>n+1)
 }
 return <>
  {active&&<section ref={spotlight} tabIndex={-1} className="market-panel peak-draw-current" aria-labelledby="peak-draw-stage-title">
   <header><span className="peak-draw-stage-seal" aria-hidden="true">籤</span>
    <div><h2 id="peak-draw-stage-title">開獎台</h2><PeakDrawHeading draw={active}/></div>
    <button type="button" className="peak-draw-quiet" onClick={()=>showReplay(active)}>重播開獎</button>
   </header>
   <PeakDrawReveal key={drawKey(active)+'/'+replay} draw={active} player={player}/>
  </section>}
  <div className="peak-draw-layout">
   <section className="market-panel peak-draw-directory" aria-labelledby="peak-draw-directory-title">
    <header className="peak-draw-directory-head"><h2 id="peak-draw-directory-title">山峰進度</h2>
     {data&&<div className="peak-draw-directory-tools">
      <span aria-live="polite">{results?.length??0} 座山峰</span>
      {(history.length>0||active)&&<button className="peak-draw-quiet" type="button" onClick={()=>
       focusSection(active?spotlight.current:historySection.current)
      }>{active?'查看開獎台':'查看開獎紀錄'}</button>}
     </div>}
    </header>
    <div className="peak-draw-toolbar">
     {!mountain&&<label>搜尋山峰 <input type="search" placeholder="輸入山峰名稱" maxLength={60} value={query} onChange={event=>setQuery(event.target.value)}/></label>}
     <button type="button" className="peak-draw-quiet" disabled={busy} onClick={refresh}>{busy?'更新中…':'更新進度'}</button>
    </div>
    {data&&<div className="peak-draw-controls">
     {!mountain&&<div className="peak-draw-filters" role="group" aria-label="山峰篩選">
      <button type="button" aria-pressed={!myTickets} onClick={()=>setMyTickets(false)}>全部山峰</button>
      <button type="button" className="peak-draw-mine" aria-pressed={myTickets} onClick={()=>setMyTickets(true)}>
       <SpiritTicketIcon/> 我的靈籤 <span>{ticketCount}</span>
      </button>
     </div>}
     <small>更新於 <time dateTime={data.updatedAt}>{formatMarketDate(data.updatedAt)}</time></small>
    </div>}
    {busy&&!data&&<p role="status">讀取山峰抽寶進度…</p>}
    {error&&<p role="alert" className="market-message">{error}{data&&' 下方為上次讀取的資料。'}</p>}
    {results?.length
     ?<MountainProgressList key={String(myTickets)+search} peaks={results} visit={visit}/>
     :data&&<p className="peak-draw-empty">{!data.peaks.length?'目前沒有開放抽寶的山峰。':myTickets&&!ticketCount?'你還沒有本批有效靈籤。':'找不到符合的山峰。'}</p>}
   </section>
   {data&&(history.length>0||!active)&&<DrawHistory history={history} player={player} replay={showReplay} sectionRef={historySection}/>}
  </div>
 </>
}

export default function PeakDraws({visit,mountain}:{visit:(id:string)=>void;mountain?:FocusedMountain}){
 const player=useStore(account.store,state=>state.id)
 const phase=useStore(account.store,state=>state.phase)
 return <main className="market-page market-page--spring peak-draw-page">
  <header className="market-header peak-draw-header">
   <MarketSpringFrame/>
   <nav aria-label="山峰抽寶導覽">
    {mountain?<button className="peak-draw-map-link" onClick={()=>visit(mountain.id)}>← 返回山峰地圖</button>:<a href="#world">← 返回世界地圖</a>}
    {mountain&&<a href="#peak-draws">全部山峰</a>}
    <a href="#market">山海拍賣場 ↗</a>
   </nav>
   <h1>{mountain?.name??'山峰抽寶'}</h1>
   <p>每座山達到合格場次門檻即開獎。本批在該山贏過合格對局的玩家，各有一張靈籤。</p>
  </header>
  {phase==='ready'&&player?<DrawDirectory key={player+'/'+(mountain?.id??'')} player={player} visit={visit} mountain={mountain}/>
   :<p>{phase==='loading'?'讀取修士身分中…':'請先在世界地圖登入並完成建角。'}</p>}
 </main>
}
