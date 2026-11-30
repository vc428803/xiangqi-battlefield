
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
 expect(screen.getAllByRole('option').map(o=>o.textContent)).toEqual(['山峰對決','私人好友對決'])
 expect(screen.getAllByRole('combobox')).toHaveLength(1)
 expect(await screen.findByText('0%')).toBeVisible()
 expect(screen.getByText(/對手名稱未留存/)).toBeVisible()
 fireEvent.change(screen.getByLabelText('對戰分類'),{target:{value:'peak'}})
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
  fireEvent.change(screen.getByLabelText('對戰分類'),{target:{value}})
  await screen.findByText('此分類尚無有效完成對局。')
 }
 expect(fetcher).toHaveBeenCalledTimes(2)
 view.unmount()
 render(<BattleRecords/>)
 await screen.findByText('此分類尚無有效完成對局。')
 expect(fetcher).toHaveBeenCalledTimes(3)
})

it('revalidates an expired first page and paginates with the current server cursor',async()=>{
 const now=vi.spyOn(Date,'now').mockReturnValue(100000)
 const empty={summary:{count:0,wins:0,losses:0,draws:0,rate:null},page:[],next:null}
 const game={key:'private:2',started:1000,ended:2000,outcome:'W',opponent:'對手乙',mountain:null,reason:'timeout',plies:4}
 const fetcher=vi.fn().mockResolvedValueOnce(Response.json(empty)).mockResolvedValueOnce(Response.json(empty))
  .mockResolvedValueOnce(Response.json({summary:{count:2,wins:2,losses:0,draws:0,rate:1},page:[game],next:{key:game.key,ended:game.ended}}))
  .mockResolvedValueOnce(Response.json({summary:null,page:[{...game,key:'private:1',opponent:'對手甲'}],next:null}))
 vi.stubGlobal('fetch',fetcher)
 render(<BattleRecords/>)
 await screen.findByText('此分類尚無有效完成對局。')
 fireEvent.change(screen.getByLabelText('對戰分類'),{target:{value:'peak'}})
 await screen.findByText('此分類尚無有效完成對局。')
 now.mockReturnValue(131000)
 fireEvent.change(screen.getByLabelText('對戰分類'),{target:{value:'private'}})
 fireEvent.click(await screen.findByRole('button',{name:'載入較早對局'}))
 expect(await screen.findByText(/對手甲/)).toBeVisible()
 expect(screen.getByText(/對手乙/)).toBeVisible()
 expect(fetcher.mock.calls[3]?.[0]).toBe('/pvp/records?mode=private&ended=2000&key=private%3A2')
})

it('cancels pending pagination when switching categories and keeps the cached first page intact', async () => {
  const game = { key: 'private:2', ended: 2000, started: 1000, outcome: 'W', opponent: '首場對手', plies: 4, reason: 'timeout' }
  const firstPage = {
    summary: { count: 2, wins: 2, losses: 0, draws: 0, rate: 1 },
    page: [game],
    next: { key: game.key, ended: game.ended },
  }
  let finishOlder!: (response: Response) => void
  const olderPage = new Promise<Response>(resolve => { finishOlder = resolve })
  const fetcher = vi.fn<typeof fetch>()
    .mockResolvedValueOnce(Response.json(firstPage))
    .mockReturnValueOnce(olderPage)
    .mockResolvedValueOnce(Response.json({
      summary: { count: 0, wins: 0, losses: 0, draws: 0, rate: null }, page: [], next: null,
    }))
  vi.stubGlobal('fetch', fetcher)
  render(<BattleRecords/>)
  fireEvent.click(await screen.findByRole('button', { name: '載入較早對局' }))
  await vi.waitFor(() => expect(fetcher).toHaveBeenCalledTimes(2))
  const signal = fetcher.mock.calls[1]?.[1]?.signal
  expect(signal?.aborted).toBe(false)
  fireEvent.change(screen.getByLabelText('對戰分類'), { target: { value: 'peak' } })
  expect(await screen.findByText('此分類尚無有效完成對局。')).toBeVisible()
  expect(signal?.aborted).toBe(true)
  await act(async () => {
    finishOlder(Response.json({ page: [{ ...game, key: 'private:1', opponent: '較早對手' }], next: null, summary: null }))
    await olderPage
  })
  expect(screen.queryByText(/較早對手/)).toBeNull()
  fireEvent.change(screen.getByLabelText('對戰分類'), { target: { value: 'private' } })
  expect(await screen.findByText(/首場對手/)).toBeVisible()
  expect(screen.queryByText(/較早對手/)).toBeNull()
  expect(fetcher).toHaveBeenCalledTimes(3)
})
