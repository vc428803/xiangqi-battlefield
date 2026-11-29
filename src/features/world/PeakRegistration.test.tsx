import {afterEach,expect,it,vi} from 'vitest'
import {render,screen,fireEvent,cleanup} from '@testing-library/react'
import {PeakRegistration} from './PeakRegistration'
import {enterPeak} from '../../lib/supabase/account'

vi.mock('../../lib/supabase/account',()=>({enterPeak:vi.fn()}))
afterEach(()=>{cleanup();vi.unstubAllEnvs();vi.resetAllMocks()})
it('keeps unapproved registration closed even for an established player',()=>{
 vi.stubEnv('VITE_PEAK_REGISTRATION','')
 render(<PeakRegistration mountainId="first" ready/>)
 expect(screen.queryByRole('button')).toBeNull()
 expect(enterPeak).not.toHaveBeenCalled()
})
it('submits only the selected mountain and confirms only after a successful response',async()=>{
 vi.stubEnv('VITE_PEAK_REGISTRATION','enabled')
 vi.mocked(enterPeak).mockRejectedValueOnce(Error()).mockResolvedValueOnce(undefined)
 const page=render(<PeakRegistration mountainId="second" ready={false}/>)
 expect(screen.getByRole('button')).toBeDisabled()
 page.rerender(<PeakRegistration mountainId="second" ready/>)
 fireEvent.click(screen.getByRole('button'))
 await screen.findByText(/報名未確認/)
 fireEvent.click(screen.getByRole('button'))
 expect(await screen.findByRole('button',{name:'已報名此山峰'})).toBeDisabled()
 expect(enterPeak).toHaveBeenCalledTimes(2)
 expect(enterPeak).toHaveBeenLastCalledWith('second')
})
