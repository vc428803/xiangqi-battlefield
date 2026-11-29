import {act,cleanup,fireEvent,render,screen} from '@testing-library/react'
import {afterEach,expect,it,vi} from 'vitest'
import {StoneBalance,StoneHistory,VictorySummary} from './SpiritStones'

vi.mock('../../lib/supabase/account',()=>({arenaAccessToken:()=>Promise.resolve('test-session')}))
afterEach(()=>{cleanup();vi.unstubAllGlobals();vi.restoreAllMocks()})

it('confirms a private win without requesting a reward receipt',()=>{
 const fetcher=vi.fn()
 vi.stubGlobal('fetch',fetcher)
 render(<VictorySummary/>)
 expect(screen.getByText('已計入私人好友對決戰績')).toBeVisible()
 expect(screen.getByRole('link',{name:'返回地圖'})).toBeVisible()
 expect(fetcher).not.toHaveBeenCalled()
})

it('coalesces four tab returns while the balance is fresh',async()=>{
 const fetcher=vi.fn().mockImplementation(()=>Promise.resolve(Response.json({balance:'7'})))
 vi.stubGlobal('fetch',fetcher)
 render(<StoneBalance/>)
 await screen.findByText(/靈石 7/)
 for(let i=0;i<4;i++){
  fireEvent(document,new Event('visibilitychange'))
  await screen.findByText(/靈石 7/)
 }
 expect(fetcher).toHaveBeenCalledTimes(1)
})

it('refreshes a stale balance once even when visibility changes again before the response',async()=>{
 let finish!: (response:Response)=>void
 const now=vi.spyOn(Date,'now').mockReturnValue(100000)
 const fetcher=vi.fn().mockResolvedValueOnce(Response.json({balance:'7'}))
  .mockReturnValueOnce(new Promise(resolve=>{finish=resolve}))
 vi.stubGlobal('fetch',fetcher)
 render(<StoneBalance/>)
 await screen.findByText(/靈石 7/)
 now.mockReturnValue(106000)
 fireEvent(document,new Event('visibilitychange'))
 await vi.waitFor(()=>expect(fetcher).toHaveBeenCalledTimes(2))
 fireEvent(document,new Event('visibilitychange'))
 await act(()=>Promise.resolve().then(()=>finish(Response.json({balance:'9'}))))
 expect(await screen.findByText(/靈石 9/)).toBeVisible()
 expect(fetcher).toHaveBeenCalledTimes(2)
})

it('shows a pending receipt followed by the confirmed amount and total, and can retry after a failure',async()=>{
 vi.stubGlobal('fetch',vi.fn().mockResolvedValueOnce(new Response(null,{status:500}))
  .mockResolvedValueOnce(Response.json({amount:3,balance:'11'})))
 render(<VictorySummary peakMatch="example"/>)
 expect(screen.getByRole('status')).toHaveTextContent('正在確認')
 fireEvent.click(await screen.findByRole('button',{name:'重新查詢'}))
 expect(await screen.findByText('本場獲得 3 顆靈石 · 持有 11 顆')).toBeVisible()
 expect(screen.getByRole('link',{name:'返回地圖'})).toHaveAttribute('href','#world')
})

it('distinguishes zero holdings, inactive environments and historical victories',async()=>{
 vi.stubGlobal('fetch',vi.fn().mockResolvedValueOnce(Response.json({balance:'0'}))
  .mockResolvedValueOnce(Response.json({balance:'7',amount:null}))
  .mockResolvedValueOnce(Response.json({code:'STONES_NOT_ENABLED'},{status:503})))
 const view=render(<StoneBalance/>)
 expect(await screen.findByText(/靈石 0/)).toBeVisible()
 view.rerender(<VictorySummary peakMatch="old"/>)
 expect(await screen.findByText('此局無靈石獎勵')).toBeVisible()
 view.rerender(<StoneHistory/>)
 expect(await screen.findByText('此環境尚未啟用靈石。')).toBeVisible()
})

it('pages through confirmed private and peak rewards using the server cursor',async()=>{
 const entry={id:'22',mode:'private',matchId:'m',amount:2,at:'2026-11-29T10:00:00Z'}
 const fetcher=vi.fn().mockResolvedValueOnce(Response.json({balance:'51',entries:[entry],next:'22'}))
  .mockResolvedValueOnce(Response.json({balance:'51',entries:[{...entry,id:'2',mode:'peak'}],next:null}))
 vi.stubGlobal('fetch',fetcher)
 render(<StoneHistory/>)
 fireEvent.click(await screen.findByRole('button',{name:'較早紀錄'}))
 expect(await screen.findByText(/山峰對決勝利/)).toBeVisible()
 expect(fetcher.mock.calls[1]?.[0]).toBe('/pvp/stones?history=1&before=22')
 expect(screen.queryByText(/私人好友對決勝利/)).toBeNull()
})
