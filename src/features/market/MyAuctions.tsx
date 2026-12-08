import {useEffect, useState} from 'react'
import {Treasure} from './MarketBaskets'
import {formatMarketDate, formatStoneAmount} from './marketFormat'
import {MarketPagination} from './MarketNavigation'
import {
  readAuctionActivity, type AuctionActivity, type AuctionActivityCategory, type AuctionActivityPage, type AuctionActivityPhase,
} from './useMarket'
import './market-activity.css'

const categories = {
  bids: {title: '我的投標', empty: {active: '你目前沒有進行中的投標。', closed: '你還沒有已結束的投標紀錄。'}, openAmount: '已保留'},
  listings: {title: '我的上架', empty: {active: '你目前沒有進行中的上架。', closed: '你還沒有已結束的上架紀錄。'}, openAmount: '起標價'},
}
const statuses: Record<AuctionActivity['status'], {label: string; amountLabel?: string}> = {
  held: {label: '競標中', amountLabel: categories.bids.openAmount},
  listed: {label: '競標中', amountLabel: categories.listings.openAmount},
  settling: {label: '核對結算中'},
  won: {label: '已得標', amountLabel: '已扣款'},
  refund: {label: '已退款', amountLabel: '已退回'},
  sold: {label: '已成交', amountLabel: '實收'},
  unsold: {label: '已流標', amountLabel: ''},
}

function ActivityRow({row, category}: {row: AuctionActivity; category: AuctionActivityCategory}) {
  const status = statuses[row.status]
  const amountLabel = status.amountLabel ?? categories[category].openAmount
  const time = row.closedAt ?? row.endsAt
  return (
    <li>
      <a href={'#market/' + row.id} className="market-activity-row">
        <span className="market-activity-item">
          <Treasure motif={row.motif}/>
          <span className="market-activity-lot">
            <strong>{row.name}</strong>
            <small>{row.closedAt ? '結算' : '截止'} <time dateTime={time}>{formatMarketDate(time)}</time></small>
          </span>
        </span>
        <span className="market-activity-status" data-status={row.status}>{status.label}</span>
        {row.amount !== null
          ? <span className="market-activity-amount"><small>{amountLabel}</small>{' '}
            <span><strong>{formatStoneAmount(row.amount)}</strong> 顆靈石</span></span>
          : <span className="market-activity-amount" aria-hidden="true">—</span>}
      </a>
    </li>
  )
}

type PageRequest = {cursors: ReadonlyArray<string | null>}
type PageResult = {request: PageRequest} & (
  {status: 'ready'; page: AuctionActivityPage} | {status: 'failed'; message: string}
)

function ActivityHistory({player, category, phase}: {
  player: string; category: AuctionActivityCategory; phase: AuctionActivityPhase
}) {
  const [request, setRequest] = useState<PageRequest>({cursors: [null]})
  const [result, setResult] = useState<PageResult>()
  const current = result?.request === request ? result : undefined
  const page = current?.status === 'ready' ? current.page : undefined
  const {cursors} = request
  const nextCursor = page?.next

  useEffect(() => {
    const controller = new AbortController()
    const {signal} = controller
    const after = request.cursors.at(-1) ?? null
    void readAuctionActivity(player, category, phase, after, signal).then(page => {
      if (!signal.aborted) setResult({request, status: 'ready', page})
    }, cause => {
      if (signal.aborted) return
      const message = cause instanceof Error ? cause.message : '無法讀取我的拍賣。'
      setResult({request, status: 'failed', message})
    })
    return () => controller.abort()
  }, [player, category, phase, request])

  return (
    <>
      {!current && <p className="market-activity-message" role="status">讀取{categories[category].title}…</p>}
      {current?.status === 'failed' && <p className="market-activity-message" role="alert">{current.message}</p>}
      {page?.rows.length === 0 && <p className="market-activity-message">{categories[category].empty[phase]}</p>}
      {page && page.rows.length > 0 && (
        <>
          <div className="market-activity-column-head" aria-hidden="true"><span>寶物</span><span>狀態</span><span>靈石</span></div>
          <ul className="market-list market-activity">
            {page.rows.map(row => <ActivityRow key={row.id} row={row} category={category}/>)}
          </ul>
        </>
      )}
      <footer className="market-activity-footer">
        <button type="button" disabled={!current} onClick={() => setRequest({cursors})}>更新</button>
        <MarketPagination cursors={cursors} next={nextCursor} label="拍賣紀錄分頁" disabled={!current}
          onPageChange={cursors => setRequest({cursors})}/>
      </footer>
    </>
  )
}

export function MyAuctions({player}: {player: string}) {
  const [category, setCategory] = useState<AuctionActivityCategory>('bids')
  const [phase, setPhase] = useState<AuctionActivityPhase>('active')
  return (
    <section className="market-panel market-personal" aria-labelledby="my-auctions-heading">
      <h2 id="my-auctions-heading">我的拍賣</h2>
      <div className="market-activity-tabs market-activity-roles" role="group" aria-label="拍賣紀錄分類">
        <button type="button" aria-pressed={category === 'bids'} onClick={() => setCategory('bids')}>{categories.bids.title}</button>
        <button type="button" aria-pressed={category === 'listings'} onClick={() => setCategory('listings')}>{categories.listings.title}</button>
      </div>
      <div className="market-activity-filters">
        <div className="market-activity-tabs market-activity-phases" role="group" aria-label="拍賣進度">
          <button type="button" aria-pressed={phase === 'active'} onClick={() => setPhase('active')}>進行中</button>
          <button type="button" aria-pressed={phase === 'closed'} onClick={() => setPhase('closed')}>已結束</button>
        </div>
        <span>{phase === 'active' ? '依截止時間排序' : '依結算時間排序'}</span>
      </div>
      <ActivityHistory key={player + ':' + category + ':' + phase} player={player} category={category} phase={phase}/>
    </section>
  )
}
