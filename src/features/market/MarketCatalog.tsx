import {Treasure} from './MarketBaskets'
import {auctionStatusText, formatStoneAmount} from './marketFormat'
import {MarketPagination, MarketSearch} from './MarketNavigation'
import type {CatalogNavigation} from './marketBrowse'
import type {Listing} from './useMarket'

export function MarketCatalog({navigation, onNavigate, listings, next, loading}: {
  navigation: CatalogNavigation
  onNavigate: (value: CatalogNavigation) => void
  listings?: Listing[]
  next?: string | null
  loading: boolean
}) {
  const {category, search, cursors} = navigation

  return (
    <section className="market-panel">
      <h2>拍賣清單</h2>
      <div className="market-activity-tabs" role="group" aria-label="拍賣清單分類">
        <button type="button" aria-pressed={category === 'active'} onClick={() => {
          if (category !== 'active') onNavigate({category: 'active', search, cursors: [null]})
        }}>競標中</button>
        <button type="button" aria-pressed={category === 'closed'} onClick={() => {
          if (category !== 'closed') onNavigate({category: 'closed', search, cursors: [null]})
        }}>已結束</button>
      </div>
      <MarketSearch search={search} label="寶物名稱" submitLabel="搜尋" clearLabel="清除搜尋" onSearch={query => {
        if (search !== query || cursors.length > 1) onNavigate({category, search: query, cursors: [null]})
      }}/>
      <div aria-busy={loading}>
        {loading && <p role="status">讀取拍賣清單…</p>}
        {listings?.length === 0 && <p>{search ? '本頁沒有符合名稱的拍賣。' : '這一頁沒有拍賣。'}</p>}
        {listings && listings.length > 0 && <ul className="market-list">{listings.map(item => (
          <li key={item.id}>
            <a href={'#market/' + item.id}>
              <Treasure motif={item.motif}/>
              <span><strong>{item.name}</strong><small>{auctionStatusText[item.status]}</small></span>
              <span>起標 {formatStoneAmount(item.startPrice)} 靈石</span>
            </a>
          </li>
        ))}</ul>}
      </div>
      <MarketPagination cursors={cursors} next={next} label="拍賣清單分頁"
        onPageChange={cursors => onNavigate({...navigation, cursors})}/>
    </section>
  )
}
