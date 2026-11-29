import {afterEach,expect,it,vi} from 'vitest'
import {render,screen,fireEvent,cleanup,act} from '@testing-library/react'
import {PeakRegistration} from './PeakRegistration'
import {enterPeak,readPeak} from '../../lib/supabase/account'

vi.mock('../../lib/supabase/account',()=>({enterPeak:vi.fn(),readPeak:vi.fn(),cancelPeak:vi.fn()}))
afterEach(()=>{cleanup();vi.unstubAllEnvs();vi.resetAllMocks();vi.restoreAllMocks();vi.useRealTimers()})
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
 expect(screen.getByRole('link',{name:'前往戰場'})).toHaveAttribute('href','#peak-battle/drawn')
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

it('submits only the selected mountain and confirms only after a successful response',async()=>{
 vi.stubEnv('VITE_PEAK_REGISTRATION','enabled')
 vi.mocked(enterPeak).mockRejectedValueOnce(Error()).mockResolvedValueOnce(undefined)
 const status={enabled:true,serverTime:new Date().toISOString(),nextDraw:new Date(Date.now()+300000).toISOString(),used:0,participants:1,personal:0,personalLimit:3,matchId:null,status:'idle' as const}
 vi.mocked(readPeak).mockResolvedValue(status)
 const page=render(<PeakRegistration mountainId="second" ready={false}/>)
 expect(await screen.findByRole('button',{name:'報名此山個人資源戰'})).toBeDisabled()
 page.rerender(<PeakRegistration mountainId="second" ready/>)
 fireEvent.click(screen.getByRole('button',{name:'報名此山個人資源戰'}))
 await screen.findByRole('alert')
 vi.mocked(readPeak).mockResolvedValue({...status,status:'waiting'})
 fireEvent.click(screen.getByRole('button',{name:'報名此山個人資源戰'}))
 expect(await screen.findByRole('button',{name:'取消報名'})).toBeEnabled()
 expect(enterPeak).toHaveBeenCalledTimes(2)
 expect(enterPeak).toHaveBeenLastCalledWith('second')
})
