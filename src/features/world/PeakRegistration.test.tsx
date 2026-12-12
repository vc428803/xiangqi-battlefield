import {afterEach,expect,it,vi} from 'vitest'
import {render,screen,fireEvent,cleanup,act} from '@testing-library/react'
import {PeakRegistration} from './PeakRegistration'
import {cancelPeak,enterPeak,readPeak,type PeakStatus} from '../../lib/supabase/account'

vi.mock('../pvp/loadArena',()=>({loadArena:vi.fn(()=>Promise.resolve({}))}))
vi.mock('../../game/cultivation/portraitUrls',()=>({warmBoardPortraits:vi.fn(async()=>{})}))
vi.mock('../../lib/supabase/account',()=>({enterPeak:vi.fn(),readPeak:vi.fn(),cancelPeak:vi.fn()}))
afterEach(()=>{cleanup();sessionStorage.clear();vi.unstubAllEnvs();vi.resetAllMocks();vi.restoreAllMocks();vi.useRealTimers()})

it.each<{label:string;changes:Partial<PeakStatus>;computer:boolean}>([
 {label:'the signed-in player is the only entrant',changes:{},computer:true},
 {label:'the player has an older finished match',changes:{matchId:'earlier-match'},computer:true},
 {label:'another player has entered the pool',changes:{participants:2},computer:false},
 {label:'the state is still waiting on the draw worker',changes:{awaitingWorker:true},computer:false},
 {label:'the pool has already closed',changes:{nextDraw:'2026-12-07T03:45:00.000Z'},computer:false},
 {label:'the mountain has reached its cap',changes:{used:10},computer:false},
 {label:'a human match is already assigned',changes:{status:'selected',matchId:'real-match'},computer:false},
])('checks the fresh result after entering when $label',async({changes,computer})=>{
 vi.stubEnv('VITE_PEAK_REGISTRATION','enabled')
 const status:PeakStatus={enabled:true,serverTime:'2026-12-07T03:45:00.000Z',nextDraw:'2026-12-07T03:50:00.000Z',
  used:0,participants:1,personal:0,personalLimit:0,matchId:null,status:'waiting'}
 vi.mocked(readPeak).mockResolvedValueOnce({...status,status:'idle',participants:0})
  .mockResolvedValue({...status,...changes})
 vi.mocked(enterPeak).mockResolvedValue(undefined)
 const onComputerMatch=vi.fn()
 render(<PeakRegistration mountainId="first" ready playerId="player" onComputerMatch={onComputerMatch}/>)
 const entry=await screen.findByRole('button',{name:'報名此山個人資源戰'})
 expect(onComputerMatch).not.toHaveBeenCalled()
 await act(async()=>{
  fireEvent.click(entry)
  await Promise.resolve()
 })
 expect(onComputerMatch).toHaveBeenCalledTimes(computer?1:0)
 expect(enterPeak).toHaveBeenCalledTimes(1)
 expect(readPeak).toHaveBeenCalledTimes(2)
})
it('keeps entry available after three appearances when the personal cap is disabled',async()=>{
 vi.stubEnv('VITE_PEAK_REGISTRATION','enabled')
 vi.mocked(readPeak).mockResolvedValue({enabled:true,serverTime:new Date().toISOString(),nextDraw:new Date(Date.now()+300000).toISOString(),used:6,participants:0,personal:4,personalLimit:0,matchId:null,status:'idle'})
 render(<PeakRegistration mountainId="second" ready/>)
 expect(await screen.findByRole('button',{name:'報名此山個人資源戰'})).toBeEnabled()
 expect(screen.getByText(/不限場次/)).toBeInTheDocument()
})
it('keeps unapproved registration closed even for an established player',()=>{
 vi.stubEnv('VITE_PEAK_REGISTRATION','')
 render(<PeakRegistration mountainId="first" ready/>)
 expect(screen.queryByRole('button')).toBeNull()
 expect(enterPeak).not.toHaveBeenCalled()
 expect(readPeak).not.toHaveBeenCalled()
})
it('shows the signed-in player’s mountain-specific draw totals from the status response',async()=>{
 vi.stubEnv('VITE_PEAK_REGISTRATION','enabled')
 const lastSelectedAt='2026-12-07T03:45:00.000Z'
 vi.mocked(readPeak).mockResolvedValue({enabled:true,serverTime:new Date().toISOString(),
  nextDraw:new Date(Date.now()+300000).toISOString(),used:4,participants:0,personal:0,personalLimit:0,
  matchId:null,status:'lost',drawTotals:{validEntries:4,notSelected:3,lastSelectedAt,consecutiveNotSelected:3,priorityAfter:3}})
 render(<PeakRegistration mountainId="east" ready playerId="player"/>)
 const totals=await screen.findByLabelText('我的此山抽選紀錄')
 expect(totals).toHaveTextContent('有效報名4 次')
 expect(totals).toHaveTextContent('累計未中選3 次')
 expect(totals).toHaveTextContent('連續未中選3 次 · 已符合優先')
 expect(screen.getByText('下輪具優先抽選資格')).toBeVisible()
 expect(totals.querySelector('time')).toHaveAttribute('datetime',lastSelectedAt)
 expect(readPeak).toHaveBeenCalledTimes(1)
})

it('advances the draw clock using server time without re-reading the peak on each tick',async()=>{
 vi.useFakeTimers()
 vi.setSystemTime(1000)
 vi.stubEnv('VITE_PEAK_REGISTRATION','enabled')
 vi.mocked(readPeak).mockResolvedValue({enabled:true,serverTime:new Date(8000).toISOString(),nextDraw:new Date(68000).toISOString(),used:1,personal:0,participants:0,personalLimit:0,status:'idle',matchId:null})
 render(<PeakRegistration mountainId="east" ready/>)
 await act(()=>vi.advanceTimersByTimeAsync(1))
 expect(screen.getByRole('timer')).toHaveTextContent('01:00')
 await act(()=>vi.advanceTimersByTimeAsync(3500))
 expect(screen.getByRole('timer')).toHaveTextContent('00:57')
 expect(readPeak).toHaveBeenCalledTimes(1)
})

it('shares overlapping focus reads and refreshes once after a confirmed entry',async()=>{
 vi.stubEnv('VITE_PEAK_REGISTRATION','enabled')
 const status={enabled:true,serverTime:new Date().toISOString(),nextDraw:new Date(Date.now()+300000).toISOString(),used:0,participants:0,personal:0,personalLimit:0,matchId:null,status:'idle' as const}
 let finish!: (value:typeof status)=>void
 vi.mocked(readPeak).mockReturnValueOnce(new Promise(resolve=>{finish=resolve})).mockResolvedValue({...status,status:'waiting'})
 render(<PeakRegistration mountainId="first" ready/>)
 await vi.waitFor(()=>expect(readPeak).toHaveBeenCalledTimes(1))
 for(let i=0;i<4;i++)fireEvent.focus(window)
 expect(readPeak).toHaveBeenCalledTimes(1)
 await act(()=>Promise.resolve().then(()=>finish(status)))
 fireEvent.focus(window)
 expect(readPeak).toHaveBeenCalledTimes(1)
 fireEvent.click(screen.getByRole('button',{name:'報名此山個人資源戰'}))
 expect(await screen.findByRole('button',{name:'取消報名'})).toBeEnabled()
 expect(enterPeak).toHaveBeenCalledTimes(1)
 expect(readPeak).toHaveBeenCalledTimes(2)
})
it('defers a hidden draw-boundary read until visible and merges focus with visibility',async()=>{
 vi.useFakeTimers()
 vi.stubEnv('VITE_PEAK_REGISTRATION','enabled')
 const hidden=vi.spyOn(document,'hidden','get').mockReturnValue(false)
 const status={enabled:true,serverTime:new Date().toISOString(),nextDraw:new Date(Date.now()+1000).toISOString(),used:0,participants:1,personal:0,personalLimit:0,matchId:null,status:'waiting' as const}
 vi.mocked(readPeak).mockResolvedValueOnce(status).mockResolvedValueOnce({...status,status:'selected',matchId:'drawn'})
 render(<PeakRegistration mountainId="first" ready/>)
 await act(()=>vi.advanceTimersByTimeAsync(1))
 hidden.mockReturnValue(true)
 await act(()=>vi.advanceTimersByTimeAsync(2700))
 expect(readPeak).toHaveBeenCalledTimes(1)
 hidden.mockReturnValue(false)
 fireEvent(document,new Event('visibilitychange'));fireEvent.focus(window)
 await act(()=>vi.advanceTimersByTimeAsync(0))
 expect(readPeak).toHaveBeenCalledTimes(2)
 expect(screen.getByRole('link',{name:'進入棋盤'})).toHaveAttribute('href','#peak-battle/drawn')
 expect(screen.queryByRole('timer')).not.toBeInTheDocument()
 expect(screen.getByRole('status')).toHaveTextContent('進入棋盤查看戰局')
})

it('recovers from a failed draw status read without submitting or waiting for focus',async()=>{
 vi.useFakeTimers();vi.setSystemTime(1000);vi.spyOn(Math,'random').mockReturnValue(0)
 vi.stubEnv('VITE_PEAK_REGISTRATION','enabled')
 const waiting:PeakStatus={enabled:true,serverTime:new Date(1000).toISOString(),nextDraw:new Date(2000).toISOString(),
  used:0,participants:1,personal:0,personalLimit:0,matchId:null,status:'waiting'}
 vi.mocked(readPeak).mockResolvedValueOnce(waiting).mockRejectedValueOnce(Error('offline'))
  .mockResolvedValueOnce({...waiting,status:'selected',matchId:'recovered-match',nextDraw:new Date(302000).toISOString()})
 render(<PeakRegistration mountainId="east" ready playerId="original-player"/>)
 await act(()=>vi.advanceTimersByTimeAsync(1))
 await act(()=>vi.advanceTimersByTimeAsync(1350))
 expect(screen.getByRole('alert')).toHaveTextContent('未確認')
 await act(()=>vi.advanceTimersByTimeAsync(900))
 expect(readPeak).toHaveBeenCalledTimes(2)
 await act(()=>vi.advanceTimersByTimeAsync(100))
 expect(readPeak).toHaveBeenCalledTimes(3)
 expect(readPeak).toHaveBeenLastCalledWith('east',expect.any(AbortSignal),'original-player')
 expect(screen.getByRole('link',{name:'進入棋盤'})).toHaveAttribute('href','#peak-battle/recovered-match')
 expect(screen.queryByRole('alert')).not.toBeInTheDocument()
 expect(enterPeak).not.toHaveBeenCalled()
})

it('stops automatically retrying an unavailable status after three attempts beyond the initial read',async()=>{
 vi.useFakeTimers();vi.spyOn(Math,'random').mockReturnValue(0)
 vi.stubEnv('VITE_PEAK_REGISTRATION','enabled')
 vi.mocked(readPeak).mockRejectedValue(Error('unavailable'))
 render(<PeakRegistration mountainId="east" ready playerId="original-player"/>)
 await act(()=>vi.advanceTimersByTimeAsync(1))
 for(const delay of [1000,2000,4000,60000])await act(()=>vi.advanceTimersByTimeAsync(delay))
 expect(readPeak).toHaveBeenCalledTimes(4)
 expect(screen.getByRole('button',{name:'重新讀取'})).toBeVisible()
})

it('skips reads while offline and refreshes immediately once on reconnect and focus',async()=>{
 vi.useFakeTimers();vi.setSystemTime(1000);vi.spyOn(Math,'random').mockReturnValue(0)
 vi.stubEnv('VITE_PEAK_REGISTRATION','enabled')
 const online=vi.spyOn(navigator,'onLine','get').mockReturnValue(true)
 const waiting:PeakStatus={enabled:true,serverTime:new Date(1000).toISOString(),nextDraw:new Date(2000).toISOString(),
  used:0,participants:1,personal:0,personalLimit:0,matchId:null,status:'waiting'}
 vi.mocked(readPeak).mockResolvedValueOnce(waiting)
  .mockResolvedValueOnce({...waiting,status:'selected',matchId:'reconnected-match',nextDraw:new Date(302000).toISOString()})
 render(<PeakRegistration mountainId="first" ready/>)
 await act(()=>vi.advanceTimersByTimeAsync(1))
 online.mockReturnValue(false)
 fireEvent(window,new Event('offline'))
 await act(()=>vi.advanceTimersByTimeAsync(1350))
 expect(readPeak).toHaveBeenCalledTimes(1)
 online.mockReturnValue(true)
 fireEvent(window,new Event('online'))
 fireEvent.focus(window)
 await act(()=>vi.advanceTimersByTimeAsync(0))
 expect(readPeak).toHaveBeenCalledTimes(2)
 expect(screen.getByRole('link',{name:'進入棋盤'})).toHaveAttribute('href','#peak-battle/reconnected-match')
})

it('cancels the previous mountain read so a late response cannot replace the newly selected mountain',async()=>{
 vi.stubEnv('VITE_PEAK_REGISTRATION','enabled')
 const status={enabled:true,serverTime:new Date().toISOString(),nextDraw:new Date(Date.now()+300000).toISOString(),used:0,participants:1,personal:0,personalLimit:0,matchId:null,status:'idle' as const}
 let finish!: (value:typeof status)=>void
 vi.mocked(readPeak).mockReturnValueOnce(new Promise(resolve=>{finish=resolve})).mockResolvedValueOnce({...status,used:4})
 const view=render(<PeakRegistration mountainId="first" ready/>)
 await vi.waitFor(()=>expect(readPeak).toHaveBeenCalledTimes(1))
 const first=vi.mocked(readPeak).mock.calls[0]![1]!
 view.rerender(<PeakRegistration mountainId="second" ready/>)
 await screen.findByText(/今日已成立 4\/10/)
 expect(first.aborted).toBe(true)
 await act(()=>Promise.resolve().then(()=>finish(status)))
 expect(screen.getByText(/今日已成立 4\/10/)).toBeVisible()
})

it('keeps a rejected signup visible when the selected mountain is still idle',async()=>{
 vi.stubEnv('VITE_PEAK_REGISTRATION','enabled')
 vi.mocked(enterPeak).mockRejectedValueOnce(Error()).mockResolvedValueOnce(undefined)
 const status={enabled:true,serverTime:new Date().toISOString(),nextDraw:new Date(Date.now()+300000).toISOString(),used:0,participants:1,personal:0,personalLimit:3,matchId:null,status:'idle' as const}
 vi.mocked(readPeak).mockResolvedValue(status)
 const onComputerMatch=vi.fn()
 const page=render(<PeakRegistration mountainId="second" ready={false} playerId="original-player" onComputerMatch={onComputerMatch}/>)
 expect(await screen.findByRole('button',{name:'報名此山個人資源戰'})).toBeDisabled()
 page.rerender(<PeakRegistration mountainId="second" ready playerId="original-player" onComputerMatch={onComputerMatch}/>)
 fireEvent.click(screen.getByRole('button',{name:'報名此山個人資源戰'}))
 await screen.findByRole('alert')
 expect(enterPeak).toHaveBeenCalledTimes(1)
 expect(readPeak).toHaveBeenCalledTimes(2)
 expect(onComputerMatch).not.toHaveBeenCalled()
 vi.mocked(readPeak).mockResolvedValue({...status,status:'waiting'})
 fireEvent.click(screen.getByRole('button',{name:'報名此山個人資源戰'}))
 expect(await screen.findByRole('button',{name:'取消報名'})).toBeEnabled()
 expect(enterPeak).toHaveBeenCalledTimes(2)
 expect(enterPeak).toHaveBeenLastCalledWith('second','original-player')
})

it('resolves a lost signup response from the confirmed waiting state and auto-opens once',async()=>{
 vi.stubEnv('VITE_PEAK_REGISTRATION','enabled')
 const status:PeakStatus={enabled:true,serverTime:new Date().toISOString(),nextDraw:new Date(Date.now()+300000).toISOString(),
  used:0,participants:0,personal:0,personalLimit:0,matchId:null,status:'idle'}
 vi.mocked(enterPeak).mockRejectedValue(Error('response lost'))
 vi.mocked(readPeak).mockResolvedValueOnce(status).mockResolvedValue({...status,participants:1,status:'waiting'})
 const onComputerMatch=vi.fn()
 render(<PeakRegistration mountainId="east" ready playerId="original-player" onComputerMatch={onComputerMatch}/>)
 fireEvent.click(await screen.findByRole('button',{name:'報名此山個人資源戰'}))
 expect(await screen.findByRole('button',{name:'取消報名'})).toBeEnabled()
 expect(screen.queryByRole('alert')).not.toBeInTheDocument()
 expect(enterPeak).toHaveBeenCalledTimes(1)
 expect(readPeak).toHaveBeenCalledTimes(2)
 expect(readPeak).toHaveBeenLastCalledWith('east',expect.any(AbortSignal),'original-player')
 expect(onComputerMatch).toHaveBeenCalledTimes(1)
})

it('confirms a lost cancellation response without issuing a second cancellation',async()=>{
 vi.stubEnv('VITE_PEAK_REGISTRATION','enabled')
 const status:PeakStatus={enabled:true,serverTime:new Date().toISOString(),nextDraw:new Date(Date.now()+300000).toISOString(),
  used:0,participants:2,personal:0,personalLimit:0,matchId:null,status:'waiting'}
 vi.mocked(cancelPeak).mockRejectedValue(Error('response lost'))
 vi.mocked(readPeak).mockResolvedValueOnce(status).mockResolvedValue({...status,participants:1,status:'idle'})
 render(<PeakRegistration mountainId="east" ready playerId="original-player"/>)
 fireEvent.click(await screen.findByRole('button',{name:'取消報名'}))
 expect(await screen.findByRole('button',{name:'報名此山個人資源戰'})).toBeEnabled()
 expect(screen.queryByRole('alert')).not.toBeInTheDocument()
 expect(cancelPeak).toHaveBeenCalledTimes(1)
 expect(readPeak).toHaveBeenCalledTimes(2)
})

it('recovers a lost signup after a failed confirmation using the existing read retry',async()=>{
 vi.useFakeTimers();vi.setSystemTime(1000);vi.spyOn(Math,'random').mockReturnValue(0)
 vi.stubEnv('VITE_PEAK_REGISTRATION','enabled')
 const status:PeakStatus={enabled:true,serverTime:new Date().toISOString(),nextDraw:new Date(301000).toISOString(),
  used:0,participants:0,personal:0,personalLimit:0,matchId:null,status:'idle'}
 vi.mocked(enterPeak).mockRejectedValue(Error('response lost'))
 vi.mocked(readPeak).mockResolvedValueOnce(status).mockRejectedValueOnce(Error('status unavailable'))
  .mockResolvedValue({...status,participants:1,status:'waiting'})
 const onComputerMatch=vi.fn()
 render(<PeakRegistration mountainId="east" ready playerId="original-player" onComputerMatch={onComputerMatch}/>)
 await act(()=>vi.advanceTimersByTimeAsync(1))
 await act(async()=>{
  fireEvent.click(screen.getByRole('button',{name:'報名此山個人資源戰'}))
  await Promise.resolve()
 })
 expect(screen.getByRole('alert')).toHaveTextContent('未確認')
 expect(onComputerMatch).not.toHaveBeenCalled()
 expect(readPeak).toHaveBeenCalledTimes(2)
 await act(()=>vi.advanceTimersByTimeAsync(1000))
 expect(readPeak).toHaveBeenCalledTimes(3)
 expect(enterPeak).toHaveBeenCalledTimes(1)
 expect(onComputerMatch).toHaveBeenCalledTimes(1)
 expect(screen.queryByRole('alert')).not.toBeInTheDocument()
})

it('warms the arena for the registered player and displays the authoritative seat and deadline after draw',async()=>{
 const {loadArena}=await import('../pvp/loadArena')
 const {warmBoardPortraits}=await import('../../game/cultivation/portraitUrls')
 vi.useFakeTimers();vi.setSystemTime(1000);vi.spyOn(Math,'random').mockReturnValue(0)
 vi.stubEnv('VITE_PEAK_REGISTRATION','enabled')
 const status={enabled:true,serverTime:new Date(9000).toISOString(),nextDraw:new Date(10000).toISOString(),
  used:0,participants:2,personal:0,personalLimit:0,matchId:null,status:'waiting' as const}
 vi.mocked(readPeak).mockResolvedValueOnce(status).mockResolvedValueOnce({...status,serverTime:new Date(11500).toISOString(),
  matchId:'fixture-match',status:'selected',turn:{seat:'red',active:'red',deadline:new Date(38500).toISOString()}})
 render(<PeakRegistration mountainId="east" ready playerId="fixture-player"/>)
 await act(()=>vi.advanceTimersByTimeAsync(1))
 expect(loadArena).toHaveBeenCalledTimes(1)
 const signal=vi.mocked(warmBoardPortraits).mock.calls[0]?.[0]
 expect(signal?.aborted).toBe(false)
 await act(()=>vi.advanceTimersByTimeAsync(1350))
 expect(signal?.aborted).toBe(true)
 expect(screen.getByText('紅方')).toBeVisible()
 expect(screen.getByRole('heading',{name:'輪到你行棋'})).toBeVisible()
 expect(screen.queryByRole('timer',{name:'下次抽選倒數'})).not.toBeInTheDocument()
 expect(screen.getByRole('timer',{name:'本手剩餘時間'})).toHaveTextContent('00:27')
 await act(()=>vi.advanceTimersByTimeAsync(2000))
 expect(screen.getByRole('timer',{name:'本手剩餘時間'})).toHaveTextContent('00:25')
 expect(readPeak).toHaveBeenCalledTimes(2)
})

it('bounds status requests while a selected match deadline remains expired',async()=>{
 vi.useFakeTimers();vi.setSystemTime(10000);vi.stubEnv('VITE_PEAK_REGISTRATION','enabled')
 vi.mocked(readPeak).mockImplementation(()=>Promise.resolve({
  enabled:true,serverTime:new Date().toISOString(),nextDraw:new Date(310000).toISOString(),used:1,participants:0,
  personal:1,personalLimit:0,matchId:'late-worker',status:'selected',
  turn:{seat:'black',active:'red',deadline:new Date(10000).toISOString()},
 }))
 render(<PeakRegistration mountainId="east" ready playerId="late-player"/>)
 await act(()=>vi.advanceTimersByTimeAsync(1))
 for(const ms of [1000,2000,4000,60000])await act(()=>vi.advanceTimersByTimeAsync(ms))
 expect(readPeak).toHaveBeenCalledTimes(4)
 expect(screen.getByRole('timer',{name:'本手剩餘時間'})).toHaveTextContent('00:00')
 expect(screen.getByRole('heading',{name:'確認戰局中'})).toBeVisible()
 expect(screen.getByRole('link',{name:'進入棋盤'})).toBeVisible()
})

it('gives a selected black player a neutral opponent-turn clock and switches on the refreshed server turn',async()=>{
 vi.useFakeTimers();vi.setSystemTime(1000);vi.stubEnv('VITE_PEAK_REGISTRATION','enabled')
 const status={enabled:true,serverTime:new Date(1000).toISOString(),nextDraw:new Date(301000).toISOString(),
  used:1,personal:1,participants:0,personalLimit:0,status:'selected' as const,matchId:'my-match'}
 vi.mocked(readPeak).mockResolvedValueOnce({...status,turn:{seat:'black',active:'red',deadline:new Date(31000).toISOString()}})
  .mockResolvedValueOnce({...status,serverTime:new Date(7000).toISOString(),turn:{seat:'black',active:'black',deadline:new Date(37000).toISOString()}})
 render(<PeakRegistration mountainId="east" ready/>)
 await act(()=>vi.advanceTimersByTimeAsync(1))
 expect(screen.getByText('黑方')).toBeVisible()
 expect(screen.getByRole('heading',{name:'對手行棋中'}).closest('.peak-match-turn')).toHaveAttribute('data-own-turn','false')
 await act(()=>vi.advanceTimersByTimeAsync(6000))
 fireEvent.focus(window)
 await act(()=>vi.advanceTimersByTimeAsync(0))
 expect(screen.getByRole('heading',{name:'輪到你行棋'}).closest('.peak-match-turn')).toHaveAttribute('data-own-turn','true')
 expect(readPeak).toHaveBeenCalledTimes(2)
})
