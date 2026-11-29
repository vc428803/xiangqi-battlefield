import {act,cleanup,renderHook} from '@testing-library/react'
import {afterEach,expect,it,vi} from 'vitest'
import {useCountdown} from './useCountdown'

afterEach(()=>{cleanup();vi.restoreAllMocks();vi.useRealTimers()})

it('ticks on the displayed second, stops in the background and catches up to the same deadline',async()=>{
 vi.useFakeTimers()
 vi.setSystemTime(1000)
 const hidden=vi.spyOn(document,'hidden','get').mockReturnValue(false)
 const {result,rerender,unmount}=renderHook(({end})=>useCountdown(end),{initialProps:{end:3250}})
 expect(result.current).toBe(3)
 await act(()=>vi.advanceTimersByTimeAsync(249))
 expect(result.current).toBe(3)
 await act(()=>vi.advanceTimersByTimeAsync(1))
 expect(result.current).toBe(2)
 hidden.mockReturnValue(true)
 act(()=>{document.dispatchEvent(new Event('visibilitychange'))})
 expect(vi.getTimerCount()).toBe(0)
 await act(()=>vi.advanceTimersByTimeAsync(3000))
 hidden.mockReturnValue(false)
 act(()=>{document.dispatchEvent(new Event('visibilitychange'))})
 expect(result.current).toBe(0)
 expect(vi.getTimerCount()).toBe(0)
 rerender({end:Date.now()+1000})
 expect(result.current).toBe(1)
 await act(()=>vi.advanceTimersByTimeAsync(1000))
 expect(result.current).toBe(0)
 expect(vi.getTimerCount()).toBe(0)
 rerender({end:Date.now()+30000})
 unmount()
 expect(vi.getTimerCount()).toBe(0)
})
