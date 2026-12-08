import {useEffect,useRef,useState} from 'react'
import {arenaAccessToken} from '../../lib/supabase/account'
import {readMarketEvents, type MarketStreamEvent} from './marketEventStream'

export type Motif='jade'|'pearl'|'seal'
type Status='active'|'ended'|'failed'
export interface Item {id:string;name:string;motif:Motif}
export interface ListingInventoryPage {items:Item[];next:string|null}
export interface OwnedTreasure extends Item {
 activeAuctionId:string|null
 acquisition:'draw'|'auction'|'unrecorded'
 acquiredAt:string|null
 origin:{mountainId:string;mountainName:string;milestone:number;awardedAt:string}|null
}
export interface TreasureCollectionPage {items:OwnedTreasure[];next:string|null}
export interface Listing extends Item {status:Status;startPrice:number}
export type SettlementReceipt = {kind: 'won' | 'refund' | 'sale'; amount: string} | {kind: 'unsold'}
export interface Auction extends Listing {
 seller:string;isSeller:boolean;startsAt:string;endsAt:string
 bidCount:number;won:boolean;mine:number|null;receipt:SettlementReceipt|null
}
interface Snapshot {serverTime:string;balance:string;listings?:Listing[];next?:string|null;auction?:Auction}
export type AuctionActivityCategory = 'bids' | 'listings'
export type AuctionActivityPhase = 'active' | 'closed'
export interface AuctionActivity {
 id:string;name:string;motif:Motif;endsAt:string;closedAt:string|null;amount:string|null
 status:'held'|'settling'|'listed'|'won'|'refund'|'sold'|'unsold'
}
export interface AuctionActivityPage {rows:AuctionActivity[];next:string|null}
export interface PeakDraw {
 id:string;name:string;target:number;progress:number;remaining:number
 waitingDraw:number;waitingAward:number;hasTicket:boolean
}
export interface PeakDrawResult {
 mountain:string;name:string;milestone:number;batch:number;drawnAt:string
 awardedAt:string|null;candidateCount:number|null;isWinner:boolean;canViewRoster:boolean;prize:{name:string;motif:Motif}|null
 awardItemId?:string|null
}
export interface PeakDrawDirectory {peaks:PeakDraw[];recentDraws:PeakDrawResult[];updatedAt:string}
export interface PeakDrawRoster {participants:{name:string;isWinner:boolean;isViewer:boolean}[]}

async function headers(player:string,signal:AbortSignal,json=false):Promise<Record<string,string>>{
 const token=await arenaAccessToken(player)
 signal.throwIfAborted()
 if(!token)throw Error('請重新登入後開啟拍賣場。')
 return json?{Authorization:'Bearer '+token,'Content-Type':'application/json'}:{Authorization:'Bearer '+token}
}

function waitForReadRetry(ms: number, signal: AbortSignal) {
 return new Promise<void>((resolve, reject) => {
  signal.throwIfAborted()
  const timer = setTimeout(() => {
   signal.removeEventListener('abort', cancel)
   resolve()
  }, ms)
  function cancel() {
   clearTimeout(timer)
   reject(signal.reason instanceof Error ? signal.reason : new DOMException('Request cancelled', 'AbortError'))
  }
  signal.addEventListener('abort', cancel, {once: true})
 })
}

async function request<T>(player:string,path:string,signal:AbortSignal,payload?:object):Promise<T>{
 const options: RequestInit = {
  method:payload?'POST':'GET',headers:await headers(player,signal,!!payload),
  body:payload?JSON.stringify(payload):undefined,signal,cache:'no-store',
 }
 let response=await fetch(path,options)
 const retryAfter=Number(response.headers.get('Retry-After'))
 if(!payload&&(response.status===429||response.status===503)&&retryAfter>0&&retryAfter<=3){
  await response.body?.cancel()
  await waitForReadRetry(retryAfter*1000+Math.random()*350,signal)
  response=await fetch(path,options)
 }
 if(!response.headers.get('content-type')?.includes('application/json'))throw Error('無法連線到拍賣場。')
 if(!response.ok){
  const result=await response.json() as {message?:string}
  throw Error(result.message??'拍賣操作未確認，請稍後重試。')
 }
 return response.json() as Promise<T>
}

export function readAuctionActivity(player:string,category:AuctionActivityCategory,phase:AuctionActivityPhase,after:string|null,signal:AbortSignal){
 const query=new URLSearchParams({category,phase})
 if(after)query.set('after',after)
 return request<AuctionActivityPage>(player,'/market-api/mine?'+query.toString(),signal)
}

export function readPeakDraws(player:string,signal:AbortSignal,mountain?:string){
 const query=mountain?'?'+new URLSearchParams({mountain}).toString():''
 return request<PeakDrawDirectory>(player,'/market-api/draws'+query,AbortSignal.any([signal,AbortSignal.timeout(8_000)]))
}

export function readPeakDrawRoster(player:string,{mountain,milestone}:PeakDrawResult,signal:AbortSignal){
 const query=new URLSearchParams({mountain,milestone:String(milestone)})
 return request<PeakDrawRoster>(player,'/market-api/draw-roster?'+query.toString(),AbortSignal.any([signal,AbortSignal.timeout(8_000)]))
}

export async function readListingItems(player: string, signal: AbortSignal, query = '') {
 const timeout = AbortSignal.timeout(8_000)
 try {
  return await request<ListingInventoryPage>(player, '/market-api/inventory' + query, AbortSignal.any([signal, timeout]))
 } catch (cause) {
  if (timeout.aborted && !signal.aborted) throw Error('讀取寶物逾時，請重新讀取。', {cause})
  throw cause
 }
}

export function readTreasureCollection(player:string,signal:AbortSignal,query='',selected?:string){
 const path=selected?'/market-api/collection/'+selected:'/market-api/collection'+query
 return request<TreasureCollectionPage>(player,path,AbortSignal.any([signal,AbortSignal.timeout(8_000)]))
}

type RefreshScope = 'snapshot' | 'catalog' | 'balance'
const refreshPriority: Record<RefreshScope, number> = {balance: 0, catalog: 1, snapshot: 2}

async function subscribe(player:string,path:string,signal:AbortSignal,notify:(event:MarketStreamEvent)=>void){
 const response=await fetch(path,{headers:await headers(player,signal),signal,cache:'no-store'})
 if(!response.ok||!response.body||!response.headers.get('content-type')?.startsWith('text/event-stream'))
  throw Error('Live updates unavailable')
 await readMarketEvents(response.body,signal,notify)
}

export function watchPeakDraws(player:string,signal:AbortSignal,notify:(ready:boolean)=>void){
 return subscribe(player,'/market-api/draw-events',signal,event=>{
  if(event!=='wallet')notify(event==='ready')
 })
}

const errorMessage = (cause: unknown) => cause instanceof Error ? cause.message : '拍賣操作未確認。'

export function useMarket(player: string, auctionId?: string, catalogQuery = '') {
  const [snapshot, setSnapshot] = useState<Snapshot | null>(null)
  const [loadedQuery, setLoadedQuery] = useState('')
  const [catalogRevision, setCatalogRevision] = useState(0)
  const [offset, setOffset] = useState(0)
  const [error, setError] = useState('')
  const [live, setLive] = useState(false)
  const [busy, setBusy] = useState(false)
  const [revealAuctionId, setRevealAuctionId] = useState<string | null>(null)
  const refresh = useRef<(target: RefreshScope) => void>(() => {})
  const requestedCatalog = useRef(catalogQuery)
  const activeSubmission = useRef<AbortController | null>(null)
  const lastSubmission = useRef<{fingerprint: string; key: string} | null>(null)
  const auctionPath = auctionId ? '/' + auctionId : ''

  useEffect(() => {
    const scope = new AbortController()
    const {signal} = scope
    let refreshInProgress = false
    let queuedRefresh: RefreshScope | null = null
    let reconnectAttempts = 0
    let reconnectTimer: ReturnType<typeof setTimeout> | undefined
    let streamGeneration = 0
    let streamReady = false
    let hasSnapshot = false
    let observedActiveAuction: string | null = null

    async function refreshMarket(target: RefreshScope) {
      if (refreshInProgress) {
        if (queuedRefresh === null || refreshPriority[target] > refreshPriority[queuedRefresh]) queuedRefresh = target
        return
      }
      refreshInProgress = true
      if (target === 'catalog') setError('')
      const sourceStream = streamReady ? streamGeneration : null
      const query = auctionId ? '' : requestedCatalog.current

      try {
        if (target === 'balance' && hasSnapshot) {
          const {balance} = await request<{balance: string}>(player, '/pvp/stones', signal)
          if (signal.aborted) return
          setSnapshot(current => current && {...current, balance})
          setError('')
          return
        }

        const data = await request<Snapshot>(player, '/market-api/auction' + auctionPath + query, signal)
        if (signal.aborted) return
        if (!auctionId && target === 'snapshot') setCatalogRevision(revision => revision + 1)
        if (!auctionId && query !== requestedCatalog.current) return
        hasSnapshot = true
        // Only reveal a transition observed on the same uninterrupted live connection.
        if (streamReady && sourceStream === streamGeneration && data.auction) {
          const {id, status} = data.auction
          if (status === 'active') observedActiveAuction = id
          else if (observedActiveAuction === id) {
            observedActiveAuction = null
            if (!document.hidden) setRevealAuctionId(id)
          }
        }
        setOffset(Date.parse(data.serverTime) - Date.now())
        setSnapshot(data)
        setLoadedQuery(query)
        setError('')
      } catch (cause) {
        if (!signal.aborted && (target === 'balance' || query === requestedCatalog.current || auctionId)) {
          setError(errorMessage(cause))
        }
      } finally {
        refreshInProgress = false
        if (queuedRefresh && !signal.aborted) {
          const next = queuedRefresh
          queuedRefresh = null
          void refreshMarket(next)
        }
      }
    }

    function onMarketEvent(event: MarketStreamEvent) {
      streamReady = true
      reconnectAttempts = 0
      setLive(true)
      void refreshMarket(event === 'wallet' ? 'balance' : 'snapshot')
    }

    async function connectLiveUpdates() {
      streamGeneration++
      try {
        await subscribe(player, '/market-api/events'+auctionPath, signal, onMarketEvent)
      } catch {
        // Fall back to an HTTP snapshot on the first disconnect.
      }
      if (signal.aborted) return
      const wasLive = streamReady
      streamReady = false
      observedActiveAuction = null
      setLive(false)
      // If the initial stream fails, render one snapshot as a fallback.
      // A previously live stream will refresh once when its replacement is ready.
      if (!wasLive && reconnectAttempts === 0) void refreshMarket('snapshot')

      const delay = Math.min(30_000, 1_500 * 2 ** Math.min(reconnectAttempts, 5))
      reconnectAttempts++
      reconnectTimer = setTimeout(() => void connectLiveUpdates(), delay)
    }

    refresh.current = target => {
      if (!signal.aborted) void refreshMarket(target)
    }
    void connectLiveUpdates()
    return () => {
      scope.abort()
      activeSubmission.current?.abort()
      clearTimeout(reconnectTimer)
    }
  }, [player, auctionId, auctionPath])

  useEffect(() => {
    if (catalogQuery === requestedCatalog.current) return
    requestedCatalog.current = catalogQuery
    if (!auctionId) refresh.current('catalog')
  }, [auctionId, catalogQuery])

  async function submit(kind: 'create' | 'bid', payload: object) {
    if (activeSubmission.current) return
    const controller = new AbortController()
    activeSubmission.current = controller
    const path = kind === 'create' ? kind : kind + auctionPath
    const fingerprint = JSON.stringify([path, payload])
    // A failed response may follow a successful write, so retry with the same key.
    if (lastSubmission.current?.fingerprint !== fingerprint) {
      lastSubmission.current = {fingerprint, key: crypto.randomUUID()}
    }
    const {key} = lastSubmission.current
    setBusy(true)

    try {
      const result = await request<{id: string}>(player, '/market-api/' + path, controller.signal, {...payload, key})
      lastSubmission.current = null
      if (kind === 'bid' && !live) refresh.current('snapshot')
      return result
    } finally {
      if (activeSubmission.current === controller) {
        activeSubmission.current = null
        if (!controller.signal.aborted) setBusy(false)
      }
    }
  }

  return {
    snapshot, catalogCurrent: snapshot !== null && loadedQuery === catalogQuery,
    catalogRevision, offset, error, live, busy, revealAuctionId,
    refresh: () => refresh.current('snapshot'), submit,
  }
}
