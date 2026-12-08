import {act,cleanup,renderHook} from '@testing-library/react'
import {afterEach,expect,it,vi} from 'vitest'
import {useWorldCandidacy} from './useWorldCandidacy'
import type {WorldCandidacy} from './worldSession'

vi.mock('../../lib/supabase/account',()=>({arenaAccessToken:()=>Promise.resolve('fixture-token')}))
afterEach(()=>{cleanup();vi.restoreAllMocks();vi.unstubAllGlobals();vi.useRealTimers()})

it('reads queue status, waits for the server deadline, then stops after expiry',async()=>{
 vi.useFakeTimers()
 vi.spyOn(document,'hidden','get').mockReturnValue(false)
 vi.spyOn(navigator,'onLine','get').mockReturnValue(true)
 const waiting={status:'waiting',position:1} as const
 const offer={status:'offered',offerId:'test-offer',serverTime:'2026-12-07T00:00:00Z',claimBy:'2026-12-07T00:00:05Z'} as const
 const reply=(status:WorldCandidacy)=>({ok:true,json:()=>Promise.resolve(status)})
 const fetch=vi.fn().mockResolvedValueOnce(reply(waiting)).mockResolvedValueOnce(reply(offer))
  .mockResolvedValueOnce(reply({status:'offer-expired'}))
 vi.stubGlobal('fetch',fetch)
 const {result}=renderHook(()=>useWorldCandidacy('player',waiting))
 await act(()=>vi.advanceTimersByTimeAsync(30_000))
 expect(result.current.status).toEqual(offer)
 expect(fetch).toHaveBeenCalledTimes(2)
 await act(()=>vi.advanceTimersByTimeAsync(5000))
 expect(fetch).toHaveBeenCalledTimes(2)
 await act(()=>vi.advanceTimersByTimeAsync(250))
 expect(result.current.status).toEqual({status:'offer-expired'})
 await act(()=>vi.advanceTimersByTimeAsync(60_000))
 expect(fetch).toHaveBeenCalledTimes(3)
 expect(fetch).toHaveBeenCalledWith('/world-api/candidacy',expect.not.objectContaining({method:'POST'}))
})
