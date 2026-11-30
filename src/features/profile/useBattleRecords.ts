import { useCallback, useEffect, useRef, useState } from 'react'
import { arenaAccessToken } from '../../lib/supabase/account'

export type RecordMode = 'peak' | 'private'
interface Cursor {
  key: string
  ended: number
}
interface BattleRecord extends Cursor {
  started: number | null
  opponent: string | null
  mountain: string | null
  outcome: 'W' | 'L' | 'D'
  reason: string
  plies: number
}
interface Summary {
  count: number
  wins: number
  losses: number
  draws: number
  rate: number | null
}
interface RecordsPage {
  page: BattleRecord[]
  next: Cursor | null
  summary: Summary | null
}
export type FirstPageCache = Map<RecordMode, { page: RecordsPage; receivedAt: number }>

const firstPageLifetimeMs = 30_000
const readFailure = '無法讀取此分類的戰績，請確認對戰資料服務已連線。'

async function fetchPage(mode: RecordMode, signal: AbortSignal, cursor?: Cursor): Promise<RecordsPage> {
  const token = await arenaAccessToken()
  signal.throwIfAborted()
  if (!token) throw new Error('請重新登入後查看戰績。')

  const params = new URLSearchParams({ mode })
  if (cursor) {
    params.set('ended', String(cursor.ended))
    params.set('key', cursor.key)
  }
  const response = await fetch('/pvp/records?' + params.toString(), {
    headers: { Authorization: 'Bearer ' + token },
    signal,
    cache: 'no-store',
  })
  if (!response.ok || !response.headers.get('content-type')?.includes('application/json')) {
    throw new Error(readFailure)
  }
  return response.json() as Promise<RecordsPage>
}

// Results is keyed by mode. Each mount owns its requests; only the first page is shared across tabs.
export function useBattleRecords(mode: RecordMode, firstPages: FirstPageCache) {
  const [initialPage] = useState(() => {
    const cached = firstPages.get(mode)
    return cached && Date.now() - cached.receivedAt < firstPageLifetimeMs ? cached.page : null
  })
  const [records, setRecords] = useState(initialPage)
  const [isLoading, setLoading] = useState(!initialPage)
  const [error, setError] = useState('')
  const pending = useRef<AbortController | null>(null)

  const loadPage = useCallback((cursor?: Cursor) => {
    if (pending.current) return
    const controller = new AbortController()
    pending.current = controller

    return fetchPage(mode, controller.signal, cursor).then(page => {
      if (controller.signal.aborted) return
      if (cursor) {
        // Later pages extend the history. The first page supplies the totals.
        setRecords(current => current && {
          ...current, page: [...current.page, ...page.page], next: page.next,
        })
      } else {
        firstPages.set(mode, { page, receivedAt: Date.now() })
        setRecords(page)
      }
    }).catch((cause: unknown) => {
      if (!controller.signal.aborted) setError(cause instanceof Error ? cause.message : readFailure)
    }).finally(() => {
      if (!controller.signal.aborted) {
        pending.current = null
        setLoading(false)
      }
    })
  }, [mode, firstPages])

  useEffect(() => {
    if (!initialPage) void loadPage()
    return () => {
      pending.current?.abort()
      pending.current = null
    }
  }, [initialPage, loadPage])

  function requestPage(cursor?: Cursor) {
    setError('')
    setLoading(true)
    void loadPage(cursor)
  }

  return {
    records,
    isLoading,
    error,
    retry: () => requestPage(),
    loadMore: () => { if (records?.next) requestPage(records.next) },
  }
}
