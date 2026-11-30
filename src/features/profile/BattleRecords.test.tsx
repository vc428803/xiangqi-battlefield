
import {afterEach,expect,it,vi} from 'vitest'
import {act,cleanup,fireEvent,render,screen} from '@testing-library/react'
import {BattleRecords} from './BattleRecords'
vi.mock('../../lib/supabase/account',()=>({arenaAccessToken:()=>Promise.resolve('test-session')}))
afterEach(()=>{cleanup();vi.unstubAllGlobals();vi.restoreAllMocks()})
it('shows only the two personal histories, totals, and actual results',async()=>{
 const fetcher=vi.fn().mockResolvedValueOnce(Response.json({
  summary:{count:1,wins:0,losses:0,draws:1,rate:0},
  page:[{key:'private:1',ended:10,started:null,opponent:null,mountain:null,outcome:'D',plies:8,reason:'repetition'}],next:null
 })).mockResolvedValueOnce(new Response('',{status:503}))
 vi.stubGlobal('fetch',fetcher)
 render(<BattleRecords/>)
 expect(screen.getByRole('button',{name:'私人好友對決'})).toHaveAttribute('aria-pressed','true')
 expect(screen.getByRole('button',{name:'山峰對決'})).toBeVisible()
 expect(await screen.findByText('0%')).toBeVisible()
 expect(screen.getByText(/對手名稱未留存/)).toBeVisible()
 fireEvent.click(screen.getByRole('button',{name:'山峰對決'}))
 expect(await screen.findByRole('alert')).toHaveTextContent('無法讀取')
 expect(screen.queryByText(/對手名稱未留存/)).toBeNull()
 expect(fetcher.mock.calls[1]?.[0]).toBe('/pvp/records?mode=peak')
})
it('shows a dash and no invented matches for an empty category',async()=>{
 vi.stubGlobal('fetch',vi.fn().mockResolvedValue(Response.json({summary:{count:0,wins:0,losses:0,draws:0,rate:null},page:[],next:null})))
 render(<BattleRecords/>)
 expect(await screen.findByText('此分類尚無有效完成對局。')).toBeVisible()
 expect(screen.getByText('—')).toBeVisible()
})

it('reads each recent category once in the same panel and reads again after reopening',async()=>{
 const empty={summary:{count:0,wins:0,losses:0,draws:0,rate:null},page:[],next:null}
 const fetcher=vi.fn().mockImplementation(()=>Promise.resolve(Response.json(empty)))
 vi.stubGlobal('fetch',fetcher)
 const view=render(<BattleRecords/>)
 await screen.findByText('此分類尚無有效完成對局。')
 for(const value of ['peak','private']){
  fireEvent.click(screen.getByRole('button',{name:value==='peak'?'山峰對決':'私人好友對決'}))
  await screen.findByText('此分類尚無有效完成對局。')
 }
 expect(fetcher).toHaveBeenCalledTimes(2)
 view.unmount()
 render(<BattleRecords/>)
 await screen.findByText('此分類尚無有效完成對局。')
 expect(fetcher).toHaveBeenCalledTimes(3)
})

it('revalidates an expired category when returning to it',async()=>{
 const now=vi.spyOn(Date,'now').mockReturnValue(100000)
 const empty={summary:{count:0,wins:0,losses:0,draws:0,rate:null},page:[],next:null}
 const game={key:'private:2',started:1000,ended:2000,outcome:'W',opponent:'對手乙',mountain:null,reason:'timeout',plies:4}
 const fetcher=vi.fn().mockResolvedValueOnce(Response.json(empty)).mockResolvedValueOnce(Response.json(empty))
  .mockResolvedValueOnce(Response.json({summary:{count:1,wins:1,losses:0,draws:0,rate:1},page:[game],next:null}))
 vi.stubGlobal('fetch',fetcher)
 render(<BattleRecords/>)
 await screen.findByText('此分類尚無有效完成對局。')
 fireEvent.click(screen.getByRole('button',{name:'山峰對決'}))
 await screen.findByText('此分類尚無有效完成對局。')
 now.mockReturnValue(131000)
 fireEvent.click(screen.getByRole('button',{name:'私人好友對決'}))
 expect(await screen.findByText(/對手乙/)).toBeVisible()
 expect(screen.getByRole('heading',{name:'最近對局（1 筆）'})).toBeVisible()
 expect(fetcher).toHaveBeenCalledTimes(3)
})

it('cancels an unfinished category request without caching a late response', async () => {
  const game = { key: 'private:2', ended: 2000, started: 1000, outcome: 'W', opponent: '首場對手', plies: 4, reason: 'timeout' }
  const firstPage = {
    summary: { count: 2, wins: 2, losses: 0, draws: 0, rate: 1 },
    page: [game],
    next: { key: game.key, ended: game.ended },
  }
  let finishOlder!: (response: Response) => void
  const olderPage = new Promise<Response>(resolve => { finishOlder = resolve })
  const fetcher = vi.fn<typeof fetch>()
    .mockReturnValueOnce(olderPage)
    .mockResolvedValueOnce(Response.json({
      summary: { count: 0, wins: 0, losses: 0, draws: 0, rate: null }, page: [], next: null,
    })).mockResolvedValueOnce(Response.json(firstPage))
  vi.stubGlobal('fetch', fetcher)
  render(<BattleRecords/>)
  await vi.waitFor(() => expect(fetcher).toHaveBeenCalledTimes(1))
  const signal = fetcher.mock.calls[0]?.[1]?.signal
  expect(signal?.aborted).toBe(false)
  fireEvent.click(screen.getByRole('button',{name:'山峰對決'}))
  expect(await screen.findByText('此分類尚無有效完成對局。')).toBeVisible()
  expect(signal?.aborted).toBe(true)
  await act(async () => {
    finishOlder(Response.json({ page: [{ ...game, key: 'private:1', opponent: '較早對手' }], next: null, summary: null }))
    await olderPage
  })
  expect(screen.queryByText(/較早對手/)).toBeNull()
  fireEvent.click(screen.getByRole('button',{name:'私人好友對決'}))
  expect(await screen.findByText(/首場對手/)).toBeVisible()
  expect(screen.queryByText(/較早對手/)).toBeNull()
  expect(fetcher).toHaveBeenCalledTimes(3)
})

it('shows the latest five per category and keeps the lifetime totals including draws', async () => {
  const fetcher = vi.fn((url: string) => {
    const mode = new URL(url, 'http://localhost').searchParams.get('mode')
    const page = Array.from({ length: 10 }, (_, i) => ({
      key: mode + ':' + (10 - i), ended: 10 - i, started: null, opponent: mode + '-' + (10 - i),
      mountain: null, outcome: i < 5 ? 'L' : 'W', plies: 3, reason: 'general-captured',
    }))
    return Promise.resolve(Response.json({ page, next: page.at(-1), summary: { count: 24, wins: 12, losses: 8, draws: 4, rate: 0.5 } }))
  })
  vi.stubGlobal('fetch', fetcher)
  render(<BattleRecords/>)
  for (const mode of ['private', 'peak']) {
    if (mode === 'peak') fireEvent.click(screen.getByRole('button',{name:'山峰對決'}))
    await screen.findByText(mode + '-10')
    const rows = screen.getAllByRole('listitem')
    expect(rows).toHaveLength(5)
    rows.forEach((row, i) => expect(row).toHaveTextContent(mode + '-' + (10 - i)))
    expect(screen.getByText('50%')).toBeVisible()
    expect(screen.getByText('24')).toBeVisible()
    expect(screen.queryByRole('button', { name: '載入較早對局' })).toBeNull()
  }
  expect(fetcher).toHaveBeenCalledTimes(2)
})
