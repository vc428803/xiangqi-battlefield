import {useState} from 'react'
import {Treasure} from './MarketBaskets'
import {MarketPagination,MarketSearch} from './MarketNavigation'
import {marketPageQuery,type PageNavigation} from './marketBrowse'
import {formatMarketDate} from './marketFormat'
import {treasureCollectionHref} from './marketRoute'
import {peakDrawHref} from './peakDrawRoute'
import type {OwnedTreasure} from './useMarket'
import {useTreasureCollection} from './useTreasureCollection'
import './market-treasures.css'

const acquisitionText = {draw:'山峰抽寶',auction:'拍賣得標',unrecorded:'來源未記錄'}

function TreasureCard({item,selected}:{item:OwnedTreasure;selected:boolean}){
 const {id,name,motif,origin,acquiredAt,acquisition,activeAuctionId}=item
 return <li className="treasure-case" data-selected={selected}>
  <div className="treasure-case-display">
   <Treasure motif={motif}/>
   <span className="treasure-case-status" data-listed={!!activeAuctionId}>{activeAuctionId?'拍賣中':'可上架'}</span>
  </div>
  <div className="treasure-case-body">
   <h3>{selected?name:<a href={treasureCollectionHref+'/'+id}>{name}</a>}</h3>
   <dl>
    <div><dt>取得方式</dt><dd>{acquisitionText[acquisition]}</dd></div>
    {origin&&<div><dt>{acquisition==='draw'?'取得山峰':'原產山峰'}</dt>
     <dd><a href={peakDrawHref(origin.mountainId)}>{origin.mountainName}</a> · 第 {origin.milestone} 場</dd></div>}
    <div><dt>取得時間</dt><dd>{acquiredAt?<time dateTime={acquiredAt}>{formatMarketDate(acquiredAt)}</time>:'未記錄'}</dd></div>
   </dl>
  </div>
  <div className="treasure-case-actions">
   <a href={activeAuctionId?'#market/'+activeAuctionId:'#market/list/'+id}>
    {activeAuctionId?'查看拍賣':'前往上架'} <span aria-hidden="true">↗</span>
   </a>
  </div>
 </li>
}

export default function MyTreasures({player,selected}:{player:string;selected?:string}){
 const [navigation,setNavigation]=useState<PageNavigation>({search:'',cursors:[null]})
 const {search,cursors}=navigation
 const {page,error,loading,refresh}=useTreasureCollection(player,selected?'':marketPageQuery(navigation),selected)
 return <section className="market-panel market-treasures" data-detail={!!selected} aria-labelledby="my-treasures-title">
  <header className="treasure-vault-heading">
   <span className="treasure-vault-seal" aria-hidden="true">藏</span>
   <h2 id="my-treasures-title">我的寶物</h2>
   {selected?<a href={treasureCollectionHref}>← 返回全部寶物</a>
    :<button type="button" disabled={loading} onClick={refresh}>更新庫存</button>}
  </header>
  {!selected&&<MarketSearch search={search} label="寶物名稱" submitLabel="搜尋寶物" clearLabel="清除搜尋"
   onSearch={value=>{if(value!==search||cursors.length>1)setNavigation({search:value,cursors:[null]})}}/>}
  {loading&&<p role="status">正在讀取寶物…</p>}
  {error&&<p role="alert">{error} <button type="button" onClick={refresh}>重新讀取</button></p>}
  {page?.items.length===0&&<p>{selected?'這件寶物目前不在你的庫存。':search?'沒有符合名稱的寶物。':'你的寶庫目前是空的。'}</p>}
  {page&&page.items.length>0&&<ul className="treasure-vault-grid" data-detail={!!selected} aria-label="持有寶物">
   {page.items.map(item=><TreasureCard key={item.id} item={item} selected={item.id===selected}/>)}
  </ul>}
  {!selected&&<MarketPagination cursors={cursors} next={page?.next} label="寶物分頁" disabled={loading}
   onPageChange={next=>setNavigation({search,cursors:next})}/>}
 </section>
}
