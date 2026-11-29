import {afterEach,expect,it,vi} from 'vitest'
import {render,screen,fireEvent,cleanup} from '@testing-library/react'
import {PeakRegistration} from './PeakRegistration'
import {enterPeak,readPeak} from '../../lib/supabase/account'

vi.mock('../../lib/supabase/account',()=>({enterPeak:vi.fn(),readPeak:vi.fn(),cancelPeak:vi.fn()}))
afterEach(()=>{cleanup();vi.unstubAllEnvs();vi.resetAllMocks()})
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
