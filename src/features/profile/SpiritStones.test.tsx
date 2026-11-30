import {act,cleanup,fireEvent,render,screen,within} from '@testing-library/react'
import {afterEach,beforeAll,expect,it,vi} from 'vitest'
import {StoneBalance,StoneHistory} from './SpiritStones'
import {MatchConclusion} from '../pvp/MatchConclusion'
import {advanceChess,startChess} from '../../game/online/xiangqi'

const victory=advanceChess(startChess(0),'black',{kind:'RESIGN'},1)

vi.mock('../../lib/supabase/account',()=>({arenaAccessToken:()=>Promise.resolve('test-session')}))
beforeAll(()=>{
 HTMLDialogElement.prototype.showModal=function(){this.open=true}
 HTMLDialogElement.prototype.close=function(){this.open=false}
})
afterEach(()=>{cleanup();vi.unstubAllGlobals();vi.restoreAllMocks()})

it('confirms a private win without requesting a reward receipt',()=>{
 const fetcher=vi.fn()
 vi.stubGlobal('fetch',fetcher)
 render(<MatchConclusion turn={victory} side="red" playerId="player-a"/>)
 expect(screen.getByText('已計入私人好友對決戰績')).toBeVisible()
 expect(screen.queryByAltText('')).not.toBeInTheDocument()
 expect(screen.getByRole('dialog',{name:'論道勝利'})).toHaveTextContent('對手已投降')
 expect(screen.getByRole('link',{name:'返回地圖'})).toBeVisible()
 expect(fetcher).not.toHaveBeenCalled()
})

it('coalesces four tab returns while the balance is fresh',async()=>{
 const fetcher=vi.fn().mockImplementation(()=>Promise.resolve(Response.json({balance:'7'})))
 vi.stubGlobal('fetch',fetcher)
 render(<StoneBalance playerId="player-a"/>)
 await screen.findByText(/靈石 7/)
 expect(screen.getByAltText('')).toHaveAttribute('width','18')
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
 render(<StoneBalance playerId="player-a"/>)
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
 const fetcher=vi.fn().mockResolvedValueOnce(new Response(null,{status:500}))
  .mockResolvedValueOnce(Response.json({amount:3,balance:'11'}))
 vi.stubGlobal('fetch',fetcher)
 render(<MatchConclusion turn={victory} side="red" playerId="player-a" peakMatch="example"/>)
 expect(screen.getByRole('status')).toHaveTextContent('正在確認')
 expect(screen.getByRole('dialog',{name:'論道勝利'})).toBeVisible()
 expect(screen.queryByAltText('')).not.toBeInTheDocument()
 fireEvent.click(await screen.findByRole('button',{name:'重新查詢'}))
 const dialog=await screen.findByRole('dialog',{name:'論道勝利'})
 const gained=await within(dialog).findByText('＋3')
 expect(within(gained).getByAltText('')).toHaveAttribute('src',expect.stringContaining('spirit-stone.webp'))
 expect(dialog).toHaveTextContent('目前持有 11 顆靈石')
 expect(within(dialog).getByRole('link',{name:'返回地圖'})).toHaveAttribute('href','#world')
 expect(screen.getAllByAltText('')).toHaveLength(1)
 fireEvent.click(within(dialog).getByRole('button',{name:'留在棋盤'}))
 expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
 fireEvent.click(screen.getByRole('button',{name:'查看本場結果'}))
 expect(screen.getByRole('dialog',{name:'論道勝利'})).toHaveTextContent('＋3')
 expect(fetcher).toHaveBeenCalledTimes(2)
})

it('distinguishes zero holdings, inactive environments and historical victories',async()=>{
 vi.stubGlobal('fetch',vi.fn().mockResolvedValueOnce(Response.json({balance:'0'}))
  .mockResolvedValueOnce(Response.json({balance:'7',amount:null}))
  .mockResolvedValueOnce(Response.json({code:'STONES_NOT_ENABLED'},{status:503})))
 const view=render(<StoneBalance playerId="player-a"/>)
 expect(await screen.findByText(/靈石 0/)).toBeVisible()
 view.rerender(<MatchConclusion turn={victory} side="red" playerId="player-a" peakMatch="old"/>)
 expect(await screen.findByText('此局無靈石獎勵')).toBeVisible()
 expect(screen.getByRole('dialog',{name:'論道勝利'})).toBeVisible()
 expect(screen.queryByAltText('')).not.toBeInTheDocument()
 view.rerender(<StoneHistory playerId="player-a"/>)
 expect(await screen.findByText('此環境尚未啟用靈石。')).toBeVisible()
})

it('keeps the result visible without displaying an unconfirmed reward amount or balance',async()=>{
 vi.stubGlobal('fetch',vi.fn().mockResolvedValue(Response.json({balance:'18'})))
 render(<MatchConclusion turn={victory} side="red" playerId="player-a" peakMatch="missing-amount"/>)
 const dialog=screen.getByRole('dialog',{name:'論道勝利'})
 expect(await within(dialog).findByText('靈石結算尚未確認')).toBeVisible()
 expect(within(dialog).queryByText(/目前持有|本場獲得/)).toBeNull()
 expect(within(dialog).getByRole('button',{name:'重新查詢'})).toBeEnabled()
})

it('pages through confirmed private and peak rewards using the server cursor',async()=>{
 const entry={id:'22',mode:'private',matchId:'m',amount:2,at:'2026-11-29T10:00:00Z'}
 const fetcher=vi.fn().mockResolvedValueOnce(Response.json({balance:'51',entries:[entry],next:'22'}))
  .mockResolvedValueOnce(Response.json({balance:'51',entries:[{...entry,id:'2',mode:'peak'}],next:null}))
 vi.stubGlobal('fetch',fetcher)
 render(<StoneHistory playerId="player-a"/>)
 fireEvent.click(await screen.findByRole('button',{name:'較早紀錄'}))
 expect(await screen.findByText(/山峰對決勝利/)).toBeVisible()
 const gained=within(screen.getByRole('listitem')).getByText('＋2')
 expect(within(gained).getByAltText('')).toHaveAttribute('loading','lazy')
 expect(screen.getAllByAltText('')).toHaveLength(2)
 expect(fetcher.mock.calls[1]?.[0]).toBe('/pvp/stones?history=1&before=22')
 expect(screen.queryByText(/私人好友對決勝利/)).toBeNull()
})

it('renders the balance icon without reward entries for an empty history',async()=>{
 vi.stubGlobal('fetch',vi.fn().mockResolvedValue(Response.json({balance:'0',entries:[],next:null})))
 render(<StoneHistory playerId="player-a"/>)
 expect(await screen.findByText('尚無靈石取得紀錄。')).toBeVisible()
 expect(screen.getByAltText('')).toHaveAttribute('width','38')
 expect(screen.queryByRole('listitem')).not.toBeInTheDocument()
})

it('refreshes a settled wallet once, isolates other players and rereads on remount',async()=>{
 const {settledWallet}=await import('./walletUpdates')
 const fetcher=vi.fn().mockResolvedValueOnce(Response.json({balance:'9'}))
  .mockResolvedValueOnce(Response.json({balance:'13'})).mockResolvedValueOnce(Response.json({balance:'0'}))
  .mockResolvedValueOnce(Response.json({balance:'13'}))
 vi.stubGlobal('fetch',fetcher)
 const page=render(<StoneBalance playerId="player-a"/>)
 await screen.findByText('靈石 9')
 act(()=>{settledWallet('player-b','b-only');settledWallet('player-a','own-match');settledWallet('player-a','own-match')})
 await screen.findByText('靈石 13')
 expect(fetcher).toHaveBeenCalledTimes(2)
 page.rerender(<StoneBalance playerId="player-b"/>)
 expect(screen.queryByText('靈石 13')).toBeNull()
 await screen.findByText('靈石 0')
 page.unmount()
 render(<StoneBalance playerId="player-a"/>)
 await screen.findByText('靈石 13')
 expect(fetcher).toHaveBeenCalledTimes(4)
})
it('rereads the authenticated balance on a matching cross-tab event and coalesces duplicates',async()=>{
 const channel=new BroadcastChannel('dao-stone-settlement:tab-player')
 try{
  const fetcher=vi.fn().mockResolvedValueOnce(Response.json({balance:'9'})).mockResolvedValueOnce(Response.json({balance:'14'}))
  vi.stubGlobal('fetch',fetcher)
  render(<StoneBalance playerId="tab-player"/>)
  await screen.findByText('靈石 9')
  channel.postMessage('cross-tab-match');channel.postMessage('cross-tab-match')
  await screen.findByText('靈石 14')
  expect(fetcher).toHaveBeenCalledTimes(2)
 }finally{channel.close()}
})

it('uses the later authenticated statement for the map total when an earlier balance read arrives last',async()=>{
 let finish!:(response:Response)=>void
 const fetcher=vi.fn().mockReturnValueOnce(new Promise(resolve=>{finish=resolve}))
  .mockResolvedValueOnce(Response.json({balance:'13',entries:[],next:null}))
 vi.stubGlobal('fetch',fetcher)
 const page=render(<StoneBalance playerId="shared-wallet"/>)
 await vi.waitFor(()=>expect(fetcher).toHaveBeenCalledTimes(1))
 page.rerender(<><StoneBalance playerId="shared-wallet"/><StoneHistory playerId="shared-wallet"/></>)
 await screen.findByText('靈石 13')
 await act(()=>Promise.resolve().then(()=>finish(Response.json({balance:'9'}))))
 expect(screen.getByText('靈石 13')).toBeVisible()
 expect(fetcher).toHaveBeenCalledTimes(2)
})
