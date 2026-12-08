import {act,cleanup,renderHook} from '@testing-library/react'
import {afterEach,beforeEach,expect,it,vi} from 'vitest'
import {useWorldLease} from './useWorldLease'
import type {WorldLease} from './worldSession'

vi.mock('../../lib/supabase/account',()=>({arenaAccessToken:()=>Promise.resolve('fixture-token')}))
const lease:WorldLease={expiresAt:'2026-12-17T00:00:01Z',lastActiveAt:'2026-11-17T00:00:01Z',
 serverTime:'2026-12-07T00:00:00Z',condition:'normal'}
const response=(result:WorldLease|null)=>({ok:true,json:()=>Promise.resolve({lease:result})})

beforeEach(()=>{
 vi.useFakeTimers()
 vi.spyOn(document,'hidden','get').mockReturnValue(false)
 vi.spyOn(navigator,'onLine','get').mockReturnValue(true)
})
afterEach(()=>{cleanup();vi.restoreAllMocks();vi.unstubAllGlobals();vi.useRealTimers()})

it('checks at the backend-clock boundary before showing a new level',async()=>{
 const fetch=vi.fn().mockResolvedValueOnce(response(lease)).mockResolvedValueOnce(response({
  ...lease,serverTime:'2026-12-07T00:00:02Z',condition:'unstable',
 }))
 vi.stubGlobal('fetch',fetch)
 const {result}=renderHook(()=>useWorldLease('player',lease))
 await act(async()=>{})
 expect(result.current.lease?.condition).toBe('normal')
 await act(()=>vi.advanceTimersByTimeAsync(1000))
 expect(fetch).toHaveBeenCalledTimes(1)
 await act(()=>vi.advanceTimersByTimeAsync(251))
 expect(result.current.lease?.condition).toBe('unstable')
 expect(fetch).toHaveBeenCalledTimes(2)
})
