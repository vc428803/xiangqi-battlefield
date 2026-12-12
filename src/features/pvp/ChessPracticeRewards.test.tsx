import {act,cleanup,fireEvent,render,screen,waitFor} from '@testing-library/react'
import {afterEach,expect,it,vi} from 'vitest'
import type {ComputerMove} from '../../game/online/chessAi'
import {arenaAccessToken} from '../../lib/supabase/account'
import {confirmedBalance,observeBalance} from '../profile/walletUpdates'
import ChessPractice from './ChessPractice'
import {ComputerReward,PendingComputerRewards} from './ComputerReward'
import {pendingComputerRewards} from './computerRewardReceipts'

const winningMove:ComputerMove={kind:'MOVE',pieceId:'red-general',to:{column:4,row:0}}
const matchId='d1a66b0f-eed8-41eb-a17e-00f345e9ed67'

vi.mock('../../lib/supabase/account',()=>({arenaAccessToken:vi.fn(()=>Promise.resolve('current-session'))}))
vi.mock('../../game/online/xiangqi',async importOriginal=>{
 const chess=await importOriginal<typeof import('../../game/online/xiangqi')>()
 return {...chess,startChess:()=>{
  const state=chess.startChess(0)
  // Two exposed generals let the red player win through a real capture-v1 move.
  return {...state,match:{...state.match,pieces:[
   {id:'red-general',faction:'red',type:'GENERAL',position:{column:4,row:9}},
   {id:'black-general',faction:'black',type:'GENERAL',position:{column:4,row:0}},
  ]}}
 }}
})
vi.mock('./ChessBoardPlay',()=>({ChessBoardPlay:({enabled,act:move}:{
 enabled:boolean;act:(move:ComputerMove)=>void
})=><button disabled={!enabled} onClick={()=>move(winningMove)}>吃掉掌門</button>}))
afterEach(()=>{cleanup();localStorage.clear();vi.clearAllMocks();vi.restoreAllMocks();vi.unstubAllGlobals()})

it('claims the red capture once and refreshes the same authenticated wallet',async()=>{
 const fetcher=vi.fn<(url:string,options:RequestInit)=>Promise<Response>>()
  .mockResolvedValue(Response.json({amount:1,balance:'8'}))
 vi.stubGlobal('fetch',fetcher)
 vi.spyOn(crypto,'randomUUID').mockReturnValue(matchId)
 const refresh=vi.fn()
 const stop=observeBalance('winning-player',refresh)
 try{
  render(<ChessPractice computer rewardPlayerId="winning-player"/>)
  expect(fetcher).not.toHaveBeenCalled()
  fireEvent.click(screen.getByRole('button',{name:'吃掉掌門'}))
  expect(await screen.findByText(/電腦首勝獲得 1 顆靈石/)).toHaveTextContent('目前持有 8 顆')
  expect(fetcher).toHaveBeenCalledTimes(1)
  expect(arenaAccessToken).toHaveBeenCalledExactlyOnceWith('winning-player')
  const [path,options]=fetcher.mock.calls[0]!
  expect(path).toBe('/pvp/computer-stones')
  expect(options.method).toBe('POST')
  expect(options.headers).toMatchObject({Authorization:'Bearer current-session'})
  expect(options.body).toBe(JSON.stringify({matchId,moves:[winningMove]}))
  expect(confirmedBalance('winning-player')).toBe('8')
  expect(refresh).toHaveBeenCalledTimes(1)
 }finally{stop()}
})

it('keeps ordinary practice and guest victories independent of the reward service',()=>{
 const fetcher=vi.fn()
 vi.stubGlobal('fetch',fetcher)
 const table=render(<ChessPractice rewardPlayerId="winning-player"/>)
 fireEvent.click(screen.getByRole('button',{name:'吃掉掌門'}))
 table.rerender(<ChessPractice key="guest" computer/>)
 fireEvent.click(screen.getByRole('button',{name:'吃掉掌門'}))
 expect(fetcher).not.toHaveBeenCalled()
})

it('does not submit a claim after the player resigns',()=>{
 const fetcher=vi.fn()
 vi.stubGlobal('fetch',fetcher)
 vi.spyOn(window,'confirm').mockReturnValue(true)
 render(<ChessPractice computer rewardPlayerId="winning-player"/>)
 fireEvent.click(screen.getByRole('button',{name:'投降'}))
 expect(fetcher).not.toHaveBeenCalled()
})

it('retries the same receipt after a transient failure and shows the server limit',async()=>{
 const fetcher=vi.fn<(url:string,options:RequestInit)=>Promise<Response>>()
  .mockResolvedValueOnce(Response.json({}, {status:503}))
  .mockResolvedValueOnce(Response.json({amount:0,balance:'8'}))
 vi.stubGlobal('fetch',fetcher)
 render(<ComputerReward playerId="winning-player" matchId={matchId} moves={[winningMove]}/>)
 fireEvent.click(await screen.findByRole('button',{name:'重試結算'}))
 expect(await screen.findByText(/今日電腦首勝獎勵已領取/)).toBeVisible()
 expect(fetcher.mock.calls[1]?.[1].body).toBe(fetcher.mock.calls[0]?.[1].body)
})

it('leaves the board usable when the environment has no reward service',async()=>{
 vi.stubGlobal('fetch',vi.fn().mockResolvedValue(Response.json({code:'COMPUTER_STONES_NOT_ENABLED'},{status:503})))
 render(<ChessPractice computer rewardPlayerId="winning-player"/>)
 fireEvent.click(screen.getByRole('button',{name:'吃掉掌門'}))
 expect(await screen.findByText('此環境尚未啟用電腦首勝獎勵。')).toBeVisible()
 expect(screen.getByRole('button',{name:'重新開局'})).toBeEnabled()
})

it('leaves an unverified victory unpaid without offering to resubmit it',async()=>{
 const fetcher=vi.fn().mockResolvedValue(Response.json({code:'COMPUTER_VICTORY_NOT_VERIFIED'},{status:422}))
 vi.stubGlobal('fetch',fetcher)
 render(<ComputerReward playerId="winning-player" matchId={matchId} moves={[winningMove]}/>)
 expect(await screen.findByText(/伺服器未能驗證此局勝利/)).toBeVisible()
 expect(screen.queryByRole('button',{name:'重試結算'})).toBeNull()
 expect(fetcher).toHaveBeenCalledTimes(1)
})

it('ignores a reward response after leaving that player’s board',async()=>{
 let finish!:(value:Response)=>void
 const fetcher=vi.fn().mockReturnValue(new Promise<Response>(resolve=>{finish=resolve}))
 vi.stubGlobal('fetch',fetcher)
 const refresh=vi.fn()
 const stop=observeBalance('former-player',refresh)
 try{
  const reward=render(<ComputerReward playerId="former-player" matchId={matchId} moves={[winningMove]}/>)
  await waitFor(()=>expect(fetcher).toHaveBeenCalledTimes(1))
  reward.unmount()
  await act(()=>Promise.resolve().then(()=>finish(Response.json({amount:1,balance:'7'}))))
  expect(confirmedBalance('former-player')).toBeUndefined()
  expect(refresh).not.toHaveBeenCalled()
 }finally{stop()}
})

it('recovers a pending victory after reloading or leaving the board for the map',async()=>{
 const fetcher=vi.fn<(url:string,options:RequestInit)=>Promise<Response>>()
  .mockImplementationOnce(()=>new Promise<Response>(()=>{}))
  .mockResolvedValueOnce(Response.json({amount:1,balance:'9'}))
 vi.stubGlobal('fetch',fetcher)
 vi.spyOn(crypto,'randomUUID').mockReturnValue(matchId)
 const table=render(<ChessPractice computer rewardPlayerId="winning-player"/>)
 fireEvent.click(screen.getByRole('button',{name:'吃掉掌門'}))
 await waitFor(()=>expect(fetcher).toHaveBeenCalledTimes(1))
 table.unmount()

 const map=render(<PendingComputerRewards playerId="winning-player"/>)
 await waitFor(()=>expect(pendingComputerRewards('winning-player')).toEqual([]))
 expect(fetcher.mock.calls.map(([,options])=>options.body)).toEqual([
  JSON.stringify({matchId,moves:[winningMove]}),
  JSON.stringify({matchId,moves:[winningMove]}),
 ])
 map.unmount()
 render(<ChessPractice computer rewardPlayerId="winning-player"/>)
 expect(fetcher).toHaveBeenCalledTimes(2)
})

it('continues settling the original victory when starting a new game',async()=>{
 const fetcher=vi.fn<(url:string,options:RequestInit)=>Promise<Response>>()
  .mockImplementationOnce(()=>new Promise<Response>(()=>{}))
  .mockResolvedValueOnce(Response.json({amount:1,balance:'9'}))
 vi.stubGlobal('fetch',fetcher)
 vi.spyOn(crypto,'randomUUID').mockReturnValueOnce(matchId)
 vi.spyOn(window,'confirm').mockReturnValue(true)
 render(<ChessPractice computer rewardPlayerId="winning-player"/>)
 fireEvent.click(screen.getByRole('button',{name:'吃掉掌門'}))
 await waitFor(()=>expect(fetcher).toHaveBeenCalledTimes(1))
 fireEvent.click(screen.getByRole('button',{name:'重新開局'}))
 expect(screen.getByRole('button',{name:'吃掉掌門'})).toBeEnabled()
 expect(await screen.findByText(/電腦首勝獲得 1 顆靈石/)).toHaveTextContent('目前持有 9 顆')
 expect(fetcher.mock.calls[1]?.[1].body).toBe(fetcher.mock.calls[0]?.[1].body)
})

it('keeps pending receipts with their original player and retries when the browser reconnects',async()=>{
 const fetcher=vi.fn<(url:string,options:RequestInit)=>Promise<Response>>()
  .mockResolvedValue(Response.json({amount:1,balance:'7'}))
 vi.stubGlobal('fetch',fetcher)
 vi.spyOn(crypto,'randomUUID').mockReturnValue(matchId)
 const online=vi.spyOn(navigator,'onLine','get').mockReturnValue(false)
 const offlineBoard=render(<ChessPractice computer rewardPlayerId="winning-player"/>)
 fireEvent.click(screen.getByRole('button',{name:'吃掉掌門'}))
 await screen.findByText('靈石獎勵尚未確認。', {exact:false})
 offlineBoard.unmount()
 const unrelated=render(<ChessPractice computer rewardPlayerId="other-player"/>)
 expect(screen.queryByText('正在確認電腦首勝獎勵…')).toBeNull()
 expect(arenaAccessToken).not.toHaveBeenCalled()
 unrelated.unmount()

 render(<ChessPractice computer rewardPlayerId="winning-player"/>)
 await screen.findByRole('button',{name:'重試結算'})
 online.mockReturnValue(true)
 fireEvent(window,new Event('online'))
 expect(await screen.findByText(/電腦首勝獲得 1 顆靈石/)).toHaveTextContent('目前持有 7 顆')
 expect(arenaAccessToken).toHaveBeenCalledExactlyOnceWith('winning-player')
 expect(fetcher).toHaveBeenCalledTimes(1)
})

it('removes a permanently rejected replay so coming back cannot submit it again',async()=>{
 const fetcher=vi.fn().mockResolvedValue(Response.json({code:'INVALID_COMPUTER_REPLAY'},{status:400}))
 vi.stubGlobal('fetch',fetcher)
 vi.spyOn(crypto,'randomUUID').mockReturnValue(matchId)
 const board=render(<ChessPractice computer rewardPlayerId="winning-player"/>)
 fireEvent.click(screen.getByRole('button',{name:'吃掉掌門'}))
 await screen.findByText(/伺服器未能驗證此局勝利/)
 board.unmount()
 render(<PendingComputerRewards playerId="winning-player" visible/>)
 expect(screen.queryByText('正在確認電腦首勝獎勵…')).toBeNull()
 expect(fetcher).toHaveBeenCalledTimes(1)
})
