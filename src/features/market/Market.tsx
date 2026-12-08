import {useRef,useState,useSyncExternalStore} from 'react'
import {useStore} from 'zustand'
import {account} from '../../lib/supabase/account'
import {useCountdown} from '../../lib/useCountdown'
import {MarketBaskets,Treasure} from './MarketBaskets'
import {AuctionBidDesk} from './MarketBidSlip'
import {AuctionSettlement} from './AuctionSettlement'
import {MyAuctions} from './MyAuctions'
import MyTreasures from './MyTreasures'
import {MarketListingPanel,SelectedMarketListing} from './MarketListingPanel'
import {MarketCatalog} from './MarketCatalog'
import {initialCatalog, marketPageQuery, type CatalogNavigation} from './marketBrowse'
import {auctionStatusText,formatMarketDate,formatStoneAmount} from './marketFormat'
import {useMarket,type Auction} from './useMarket'
import './market.css'
import './market-spring.css'
import './auction-harbor.css'
import {MarketSpringFrame} from './MarketSpringFrame'
import {treasureCollectionHref} from './marketRoute'

const motionPreference='(prefers-reduced-motion: reduce)'
const reduceMotion=()=>window.matchMedia?.(motionPreference).matches??false

function subscribeMotion(notify:()=>void){
 const query=window.matchMedia?.(motionPreference)
 query?.addEventListener('change',notify)
 return ()=>query?.removeEventListener('change',notify)
}

function AuctionTime({end,status}:{end:number;status:Auction['status']}){
 const seconds=useCountdown(end)
 if(status!=='active')return <strong>{auctionStatusText[status]}</strong>
 if(!seconds)return <strong>核對結算中</strong>
 const days=Math.floor(seconds/86400)
 const hours=Math.floor(seconds/3600)%24
 const minutes=Math.floor(seconds/60)%60
 const value=days?days+' 天 '+hours+' 小時':hours?hours+' 小時 '+minutes+' 分':minutes+' 分 '+seconds%60+' 秒'
 return <strong role="timer" aria-label="剩餘時間">{value}</strong>
}

function AuctionPanel({auction,offset,signer,busy,reveal,onBid}:{
 auction:Auction;offset:number;signer:string;busy:boolean;reveal:boolean;onBid:(amount:number)=>Promise<boolean>
}){
 const end=Date.parse(auction.endsAt)-offset
 const stage=useRef<HTMLDivElement>(null)
 const reduced=useSyncExternalStore(subscribeMotion,reduceMotion,()=>true)
 const [dismissed,setDismissed]=useState(false)
 const revealing=reveal&&!reduced&&!dismissed&&auction.status!=='active'
 async function placeBid(amount:number){
  const accepted=await onBid(amount)
  if(accepted&&stage.current){
   const {top,bottom,height}=stage.current.getBoundingClientRect()
   const visible=Math.min(bottom,window.innerHeight)-Math.max(top,0)
   if(visible<height*.62)stage.current.scrollIntoView({block:'start',behavior:'instant'})
  }
  return accepted
 }
 return <section className="market-panel market-lot-panel">
  <header className="market-lot-head">
   <div className="market-lot-identity">
    <Treasure motif={auction.motif}/>
    <div><h2>{auction.name}</h2><p>賣家 · {auction.seller}</p></div>
   </div>
   <AuctionTime end={end} status={auction.status}/>
  </header>
  <div className="market-auction-layout">
   <div>
    <div ref={stage} className="market-scene-anchor">
     <MarketBaskets motif={auction.motif} bidCount={auction.bidCount} reduced={reduced} revealing={revealing}/>
    </div>
    <dl className="market-facts">
     <div><dt>起標價</dt><dd>{formatStoneAmount(auction.startPrice)} 靈石</dd></div>
     <div><dt>出價玩家</dt><dd>{auction.bidCount} 人</dd></div>
     <div><dt>我的出價</dt><dd>{auction.mine===null?'—':formatStoneAmount(auction.mine)+' 靈石'}</dd></div>
    </dl>
    <p className="market-dates"><span>開始 {formatMarketDate(auction.startsAt)}</span><span>截止 {formatMarketDate(auction.endsAt)}（台灣時間）</span></p>
   </div>
   {auction.status==='active'
    ?<AuctionBidDesk auction={auction} end={end} signer={signer} busy={busy} onBid={placeBid}/>
    :<AuctionSettlement auction={auction} revealing={revealing} onRevealEnd={()=>setDismissed(true)}/>}
  </div>
 </section>
}

function MarketDesk({player,signer,auctionId,listingItemId,navigation,onNavigate}:{
 player:string;signer:string;auctionId?:string;listingItemId?:string;navigation:CatalogNavigation;onNavigate:(value:CatalogNavigation)=>void
}){
 const query=auctionId?'':marketPageQuery(navigation)
 const {snapshot,catalogCurrent,catalogRevision,offset,error,live,busy,revealAuctionId,refresh,submit}=useMarket(player,auctionId,query)
 const [notice,setNotice]=useState('')
 async function perform(kind:'create'|'bid',payload:object){
  if(kind==='create')setNotice('')
  try{
   const result=await submit(kind,payload)
   if(!result)return false
   if(kind==='create')location.hash='market/'+result.id
   return true
  }catch(cause){
   if(cause instanceof DOMException&&cause.name==='AbortError')return false
   refresh()
   if(kind==='bid')throw cause
   setNotice(cause instanceof Error?cause.message:'操作未確認。')
   return false
  }
 }
 return <>
  {snapshot&&<div className="market-counter"><span>可用靈石 <strong>{formatStoneAmount(snapshot.balance)}</strong></span>
   {!live&&<button type="button" onClick={refresh}>即時連線恢復中 · 更新</button>}
  </div>}
  {error&&<p role="alert" className="market-message">{error} <button onClick={refresh}>重新讀取</button></p>}
  {notice&&<p role="alert" className="market-message">{notice}</p>}
  {auctionId&&!snapshot&&!error&&<p role="status">正在載入拍賣場…</p>}
  {snapshot?.auction&&<AuctionPanel auction={snapshot.auction} offset={offset} signer={signer} busy={busy}
   reveal={revealAuctionId===snapshot.auction.id}
   onBid={amount=>perform('bid',{amount})}/>}
  {listingItemId?<SelectedMarketListing player={player} selected={listingItemId} busy={busy} onCreate={input=>void perform('create',input)}/>
   :!auctionId&&<div className="market-index">
   <MarketCatalog navigation={navigation} onNavigate={onNavigate} loading={!catalogCurrent&&!error}
    listings={catalogCurrent?snapshot?.listings:undefined} next={catalogCurrent?snapshot?.next:undefined}/>
   {snapshot&&<MarketListingPanel player={player} revision={catalogRevision} busy={busy} onCreate={input=>void perform('create',input)}/>}
  </div>}
 </>
}

type MarketProps = {auctionId?:string;showActivity?:boolean;showCollection?:boolean;treasureId?:string;listingItemId?:string}

function MarketSession({player,signer,auctionId,showActivity,showCollection,treasureId,listingItemId}:MarketProps&{player:string;signer:string}){
 const [navigation,navigate]=useState(initialCatalog)
 if(showCollection)return <MyTreasures key={treasureId??'collection'} player={player} selected={treasureId}/>
 if(showActivity)return <MyAuctions player={player}/>
 return <MarketDesk key={auctionId??listingItemId??'catalog'} player={player} signer={signer} auctionId={auctionId} listingItemId={listingItemId}
  navigation={navigation} onNavigate={navigate}/>
}

export default function Market({auctionId,showActivity=false,showCollection=false,treasureId,listingItemId}:MarketProps){
 const player=useStore(account.store,state=>state.id)
 const phase=useStore(account.store,state=>state.phase)
 const signer=useStore(account.store,state=>state.profile?.display_name)
 const view=showActivity||showCollection?'ledger':auctionId||listingItemId?'lot':'catalog'
 return <main className={'market-page market-page--spring'+(showActivity?' market-page--personal':'')}>
  <header className="market-header auction-harbor" data-view={view}>
   <MarketSpringFrame/>
   <h1>山海拍賣場</h1>
   <nav aria-label="拍賣場導覽">
    <a href="#world">返回世界地圖</a>
    <a href="#market" aria-current={!auctionId&&!showActivity&&!showCollection&&!listingItemId?'page':undefined}>所有拍賣</a>
    <a href="#market/mine" aria-current={showActivity?'page':undefined}>我的拍賣</a>
    <a href={treasureCollectionHref} aria-current={showCollection?'page':undefined}>我的寶物</a>
    <a href="#peak-draws">山峰抽寶</a>
   </nav>
  </header>
  {phase==='ready'&&player
   ?<MarketSession key={player} player={player} signer={signer??'登入修士'} auctionId={auctionId}
    showActivity={showActivity} showCollection={showCollection} treasureId={treasureId} listingItemId={listingItemId}/>:
   <p>{phase==='loading'?'讀取修士身分中…':'請先在世界地圖登入並完成建角。'}</p>}
 </main>
}
