import {useEffect, useId, useRef, useState} from 'react'
import {MarketPagination, MarketSearch} from './MarketNavigation'
import {marketPageQuery, type PageNavigation} from './marketBrowse'
import {readListingItems, type Item, type ListingInventoryPage} from './useMarket'
import {useTreasureCollection} from './useTreasureCollection'
import {treasureCollectionHref} from './marketRoute'

export interface ListingInput {
  itemId: string
  startPrice: number
  days: number | null
}

function ListingForm({items, busy, inventoryReady, onCreate,initialItemId=''}: {
  items: Item[]
  busy: boolean
  inventoryReady: boolean
  onCreate: (input: ListingInput) => void
  initialItemId?:string
}) {
  const [itemId, setItemId] = useState(initialItemId)
  const selected = items.some(item => item.id === itemId) ? itemId : ''
  if (itemId !== selected) setItemId(selected)

  return (
    <form className="market-form" onSubmit={event => {
      event.preventDefault()
      if (!selected || busy || !inventoryReady) return
      const data = new FormData(event.currentTarget)
      const days = data.get('days')
      onCreate({itemId: selected, startPrice: Number(data.get('startPrice')), days: days ? Number(days) : null})
    }}>
      <label>我的寶物
        <select name="item" required value={selected} onChange={event => setItemId(event.target.value)}>
          <option value="" disabled>請選擇寶物</option>
          {items.map(item => <option key={item.id} value={item.id}>{item.name}</option>)}
        </select>
      </label>
      <label>起標價<input name="startPrice" type="number" min="1" max="1000000000" required inputMode="numeric"/></label>
      <label>拍賣天數（選填）<input name="days" type="number" min="1" max="90" placeholder="預設兩個月" inputMode="numeric"/></label>
      <button type="submit" disabled={busy || !inventoryReady || !selected}>{busy ? '上架中…' : '上架寶物'}</button>
    </form>
  )
}

type InventoryResult = {revision: number; attempt: number; query: string; page?: ListingInventoryPage; error?: string}
type PanelProps = {player: string; revision: number; busy: boolean; onCreate: (input: ListingInput) => void}

function ListingInventory({player, revision, busy, onCreate}: PanelProps) {
  const [attempt, setAttempt] = useState(0)
  const [navigation, setNavigation] = useState<PageNavigation>({search: '', cursors: [null]})
  const [result, setResult] = useState<InventoryResult>()
  const pending = useRef<AbortController | null>(null)
  const {search, cursors} = navigation
  const query = marketPageQuery(navigation)
  const current = result?.query === query && result.revision === revision && result.attempt === attempt
  const error = current ? result.error : undefined
  const page = result?.query === query ? result.page : undefined
  const items = page?.items ?? []

  useEffect(() => {
    return () => {
      pending.current?.abort()
      pending.current = null
    }
  }, [])

  useEffect(() => {
    if (current || pending.current) return
    const controller = new AbortController()
    pending.current = controller
    const {signal} = controller
    void readListingItems(player, signal, query).then(page => {
      if (signal.aborted) return
      pending.current = null
      setResult({revision, attempt, query, page})
    }, cause => {
      if (signal.aborted) return
      pending.current = null
      const error = cause instanceof Error ? cause.message : '無法讀取可上架的寶物。'
      setResult(previous => ({revision, attempt, query, page: previous?.query === query ? previous.page : undefined, error}))
    })
  }, [player, revision, attempt, query, current, result])

  return (
    <>
      <MarketSearch search={search} label="庫存寶物名稱" submitLabel="搜尋庫存" clearLabel="清除庫存搜尋" disabled={busy}
        onSearch={query => {
          if (search !== query || cursors.length > 1) setNavigation({search: query, cursors: [null]})
        }}/>
      {!current && <p role="status">讀取可上架的寶物…</p>}
      {error && <p role="alert">{error} <button type="button" onClick={() => setAttempt(attempt + 1)}>重新讀取</button></p>}
      {current && !error && items.length === 0 && <p>{search ? '本頁沒有符合名稱的可上架寶物。' : '目前沒有可上架的寶物。'}</p>}
      <MarketPagination cursors={cursors} next={current && !error ? page?.next : undefined} label="可上架寶物分頁"
        disabled={busy} onPageChange={cursors => setNavigation({search, cursors})}/>
      <div hidden={items.length === 0}>
        <ListingForm items={items} busy={busy} inventoryReady={current && !error} onCreate={onCreate}/>
      </div>
    </>
  )
}

export function SelectedMarketListing({player,selected,busy,onCreate}:Omit<PanelProps,'revision'>&{selected:string}){
 const {page,error,loading,refresh}=useTreasureCollection(player,'',selected)
 const item=page?.items.find(item=>item.id===selected)
 return <section className="market-panel" aria-labelledby="selected-listing-title">
  <h2 id="selected-listing-title">上架寶物</h2>
  <a href={treasureCollectionHref+'/'+selected}>← 返回寶物詳情</a>
  {loading&&<p role="status">核對寶物庫存…</p>}
  {error&&<p role="alert">{error} <button type="button" onClick={refresh}>重新讀取</button></p>}
  {page&&!item&&<p>這件寶物目前不在你的庫存。</p>}
  {item?.activeAuctionId&&<p>這件寶物已在拍賣中。 <a href={'#market/'+item.activeAuctionId}>查看拍賣 ↗</a></p>}
  {item&&!item.activeAuctionId&&<ListingForm items={[item]} initialItemId={item.id} busy={busy} inventoryReady onCreate={onCreate}/>}
 </section>
}

export function MarketListingPanel(props: PanelProps) {
  const [open, setOpen] = useState(false)
  const contentId = useId()

  return (
    <section className="market-panel">
      <h2>上架寶物</h2>
      <button className="market-listing-toggle" type="button" aria-expanded={open} aria-controls={contentId} disabled={props.busy}
        onClick={() => setOpen(previous => !previous)}>
        {open ? '收起上架表單' : '選擇上架寶物'}
      </button>
      <div id={contentId} hidden={!open}>
        {open && <ListingInventory key={props.player} {...props}/>}
      </div>
    </section>
  )
}
