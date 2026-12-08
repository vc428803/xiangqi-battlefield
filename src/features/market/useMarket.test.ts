import {act, renderHook, waitFor} from '@testing-library/react'
import {afterEach, expect, it, vi} from 'vitest'
import {readListingItems, useMarket} from './useMarket'

vi.mock('../../lib/supabase/account', () => ({arenaAccessToken: () => Promise.resolve('test-token')}))

afterEach(() => {
  vi.useRealTimers()
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})

it('retries a rate-limited read once after the server delay', async () => {
  vi.useFakeTimers()
  const limited = () => new Response('{"code":"TRY_LATER"}', {status: 429, headers: {
    'Retry-After': '1', 'Content-Type': 'application/json',
  }})
  const fetch = vi.fn().mockResolvedValueOnce(limited()).mockResolvedValueOnce(limited())
  vi.stubGlobal('fetch', fetch)
  const read = readListingItems('seller', new AbortController().signal)
  const rejection = expect(read).rejects.toThrow()
  await vi.advanceTimersByTimeAsync(999)
  expect(fetch).toHaveBeenCalledTimes(1)
  await vi.advanceTimersByTimeAsync(400)
  await rejection
  expect(fetch).toHaveBeenCalledTimes(2)
})

it('distinguishes a slow inventory request from closing the form', async () => {
  const slow = new AbortController()
  const later = new AbortController()
  const timeout = vi.spyOn(AbortSignal, 'timeout').mockReturnValueOnce(slow.signal).mockReturnValueOnce(later.signal)
  const fetch = vi.fn((_url: string, {signal}: RequestInit) => new Promise<Response>((_resolve, reject) => {
    if (!signal) {reject(Error('Missing signal')); return}
    signal.addEventListener('abort', () => reject(signal.reason instanceof Error ? signal.reason : Error('Aborted')), {once: true})
  }))
  vi.stubGlobal('fetch', fetch)

  const first = readListingItems('seller', new AbortController().signal)
  await vi.waitFor(() => expect(fetch).toHaveBeenCalledTimes(1))
  const firstAssertion = expect(first).rejects.toThrow('讀取寶物逾時')
  slow.abort(new DOMException('Timeout', 'TimeoutError'))
  await firstAssertion
  expect(timeout).toHaveBeenCalledWith(8_000)

  const form = new AbortController()
  const second = readListingItems('seller', form.signal)
  await vi.waitFor(() => expect(fetch).toHaveBeenCalledTimes(2))
  const secondAssertion = expect(second).rejects.toHaveProperty('name', 'AbortError')
  form.abort()
  await secondAssertion
})

it('reuses the live connection across catalog pages and refreshes the selected page', async () => {
  const encoder = new TextEncoder()
  let stream: ReadableStreamDefaultController<Uint8Array> | undefined
  const fetch = vi.fn((url: string, {signal}: RequestInit) => {
    if (url === '/market-api/events') {
      const body = new ReadableStream<Uint8Array>({
        start(controller) {
          stream = controller
          controller.enqueue(encoder.encode('data: ready\n\n'))
          signal?.addEventListener('abort', () => controller.close(), {once: true})
        },
      })
      return Promise.resolve(new Response(body, {headers: {'content-type': 'text/event-stream'}}))
    }
    return Promise.resolve(Response.json({
      serverTime: new Date().toISOString(), balance: '50', listings: [], next: null,
    }))
  })
  vi.stubGlobal('fetch', fetch)
  const {result, rerender, unmount} = renderHook(({query}) => useMarket('seller', undefined, query), {
    initialProps: {query: ''},
  })
  await waitFor(() => expect(result.current.catalogCurrent).toBe(true))
  const revision = result.current.catalogRevision

  const query = '?category=closed'
  rerender({query})
  await waitFor(() => expect(result.current.catalogCurrent).toBe(true))
  expect(result.current.catalogRevision).toBe(revision)
  expect(fetch.mock.calls.map(([url]) => url)).toEqual([
    '/market-api/events', '/market-api/auction', '/market-api/auction' + query,
  ])

  act(() => {stream?.enqueue(encoder.encode('data: changed\n\n'))})
  await waitFor(() => expect(result.current.catalogRevision).toBe(revision + 1))
  expect(fetch.mock.calls.map(([url]) => url).slice(3)).toEqual(['/market-api/auction' + query])
  unmount()
})

it('processes catalog and wallet events from the same stream chunk without overlapping reads', async () => {
  const encoder = new TextEncoder()
  let stream!: ReadableStreamDefaultController<Uint8Array>
  let finishRefresh!: (response: Response) => void
  const snapshot = () => Response.json({serverTime: new Date().toISOString(), balance: '50', listings: [], next: null})
  const fetch = vi.fn<typeof globalThis.fetch>().mockImplementationOnce(() => Promise.resolve(new Response(new ReadableStream<Uint8Array>({
    start(controller) {
      stream = controller
      controller.enqueue(encoder.encode('data: ready\n\n'))
    },
  }), {headers: {'content-type': 'text/event-stream'}})))
    .mockImplementationOnce(() => Promise.resolve(snapshot()))
    .mockImplementationOnce(() => new Promise<Response>(resolve => {finishRefresh = resolve}))
    .mockImplementationOnce(() => Promise.resolve(Response.json({balance: '42'})))
  vi.stubGlobal('fetch', fetch)
  const {result, unmount} = renderHook(() => useMarket('seller'))
  await waitFor(() => expect(result.current.snapshot?.balance).toBe('50'))

  act(() => stream.enqueue(encoder.encode('data: changed\n\ndata: wallet\n\ndata: wallet\n\n')))
  await waitFor(() => expect(fetch).toHaveBeenCalledTimes(3))
  expect(fetch.mock.calls.map(([url]) => url)).toEqual([
    '/market-api/events', '/market-api/auction', '/market-api/auction',
  ])
  act(() => finishRefresh(snapshot()))
  await waitFor(() => expect(result.current.snapshot?.balance).toBe('42'))
  expect(fetch.mock.calls.map(([url]) => url).slice(3)).toEqual(['/pvp/stones'])
  unmount()
})
