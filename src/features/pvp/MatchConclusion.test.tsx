import {cleanup,fireEvent,render,screen} from '@testing-library/react'
import {afterEach,beforeAll,beforeEach,expect,it,vi} from 'vitest'
import {startChess,type ChessTurn} from '../../game/online/xiangqi'
import type {Faction} from '../../game/pieces'
import Arena from './Arena'
import {useArena} from './useArena'
import type {OnlineHud} from './ArenaHud'

vi.mock('./useArena')
vi.mock('./ChessBoardPlay',()=>({ChessBoardPlay:({online}:{online:OnlineHud})=>online.conclusion}))
vi.mock('../../lib/supabase/account',async()=>{
  const {createStore}=await import('zustand/vanilla')
  return {account:{store:createStore(()=>({id:'player',phase:'ready'}))},arenaAccessToken:()=>Promise.resolve('test-session')}
})

const fetcher=vi.fn()
beforeAll(()=>{
  HTMLDialogElement.prototype.showModal=function(){this.open=true}
  HTMLDialogElement.prototype.close=function(){this.open=false}
})
beforeEach(()=>{vi.stubGlobal('fetch',fetcher.mockReset())})
afterEach(()=>{cleanup();vi.unstubAllGlobals();vi.unstubAllEnvs();vi.restoreAllMocks()})

function snapshot(side:Faction,phase:'playing'|'finished',result:ChessTurn['match']['result'],timeoutLoser:Faction|null=null,mountainId?:string){
  const turn=startChess(0)
  turn.match.result=result
  turn.actionSequence=41
  turn.timeoutLoser=timeoutLoser
  vi.mocked(useArena).mockReturnValue({
    room:{code:'match',side,phase,state:turn,serverTime:0,mountainId},status:'已連線',message:'',offset:0,send:vi.fn(),act:vi.fn(),
  })
}

it('opens only on the finished server snapshot and keeps a dismissed result closed on duplicate snapshots',()=>{
  const result={winner:'RED',criterion:'general-captured'} as const
  snapshot('black','playing',null)
  const page=render(<Arena matchId="match"/>)
  expect(screen.queryByRole('dialog')).toBeNull()
  snapshot('black','finished',result)
  page.rerender(<Arena matchId="match"/>)
  const dialog=screen.getByRole('dialog',{name:'惜敗'})
  expect(dialog).toHaveTextContent('你的掌門遭吃')
  expect(dialog).toHaveTextContent('共 41 手')
  fireEvent.click(screen.getByRole('button',{name:'留在棋盤'}))
  snapshot('black','finished',result)
  page.rerender(<Arena matchId="match"/>)
  expect(screen.queryByRole('dialog')).toBeNull()
  fireEvent.click(screen.getByRole('button',{name:'查看本場結果'}))
  expect(screen.getByRole('dialog',{name:'惜敗'})).toBeVisible()
  expect(fetcher).not.toHaveBeenCalled()
})

it.each([
  [{winner:'DRAW',criterion:'repetition'},null,'和棋','同一局面重複出現'],
  [{winner:'DRAW',criterion:'no-progress'},null,'和棋','雙方達到無進展手數上限'],
  [{winner:'BLACK',criterion:'resignation'},null,'惜敗','你已投降'],
  [null,'red','惜敗','你的行棋時間已到'],
] as const)('shows a settled non-winning snapshot without querying the wallet', (result,loser,title,reason)=>{
  snapshot('red','finished',result,loser)
  render(<Arena matchId="match"/>)
  expect(screen.getByRole('dialog',{name:title})).toHaveTextContent(reason)
  expect(fetcher).not.toHaveBeenCalled()
})

it('uses the winning seat and real peak match id when a timeout arrives without a capture result',async()=>{
  snapshot('black','finished',null,'red')
  fetcher.mockResolvedValue(Response.json({amount:5,balance:'12'}))
  render(<Arena matchId="match"/>)
  expect(screen.getByRole('dialog',{name:'論道勝利'})).toHaveTextContent('對手行棋超時')
  expect(await screen.findByText('＋5')).toBeVisible()
  expect(fetcher).toHaveBeenCalledExactlyOnceWith('/pvp/stones?mode=peak&match=match',expect.anything())
})

it.each(['red','black'] as const)('shows the authenticated peak receipt for the %s seat with one read',async side=>{
  vi.stubEnv('VITE_MARKET_AUCTION','enabled')
  vi.stubEnv('VITE_WORLD_INCARNATION','enabled')
  const won=side==='red',mountainId='test-mountain'
  snapshot(side,'finished',{winner:'RED',criterion:'general-captured'},null,mountainId)
  fetcher.mockResolvedValue(Response.json({amount:won?2:null,balance:won?'3':'1',journey:{
    counted:true,earnedTicket:won,renewed:true,expiresAt:'2027-04-01T12:00:00Z',
  }}))
  render(<Arena matchId="match"/>)
  expect(await screen.findByText(won?'本場取得 1 張靈籤':'本場未新增靈籤')).toBeVisible()
  expect(screen.getByText('寄宿已續期 30 天')).toBeVisible()
  expect(screen.getByRole('link',{name:'查看此山開獎'})).toHaveAttribute('href','#peak-draws/'+mountainId)
  expect(screen.getByRole('link',{name:'返回此山'})).toHaveAttribute('href','#world/'+mountainId)
  fireEvent.click(screen.getByRole('button',{name:'留在棋盤'}))
  fireEvent.click(screen.getByRole('button',{name:'查看本場結果'}))
  expect(fetcher).toHaveBeenCalledExactlyOnceWith('/pvp/stones?mode=peak&match=match',expect.anything())
})
