import {afterEach,expect,it,vi} from 'vitest'
import {act,cleanup,fireEvent,render,screen} from '@testing-library/react'
import {createRef} from 'react'
import {mountains} from './catalog'
import {WaitingPeakResults} from './WaitingPeakResults'

afterEach(()=>{cleanup();vi.unstubAllGlobals();vi.useRealTimers()})

it('uses a local countdown and reads again only after the registration window closes',async()=>{
 vi.useFakeTimers()
 vi.setSystemTime(new Date('2026-12-08T00:00:00Z'))
 const peak=mountains[0]!
 const request=vi.fn()
  .mockResolvedValueOnce(Response.json({enabled:true,serverTime:'2026-12-07T23:59:55Z',nextDraw:'2026-12-08T00:00:00Z',
   peaks:[{mountainId:peak.id,participants:1,remaining:3}]}))
  .mockResolvedValueOnce(Response.json({enabled:true,serverTime:'2026-12-08T00:00:00Z',nextDraw:'2026-12-08T00:05:00Z',peaks:[]}))
 vi.stubGlobal('fetch',request)
 const select=vi.fn()
 render(<WaitingPeakResults list={createRef()} results={null} select={select} resultKey={vi.fn()}/>)
 await act(()=>vi.advanceTimersByTimeAsync(0))
 expect(screen.getByText('0:05')).toBeVisible()
 fireEvent.click(screen.getByRole('button',{name:new RegExp(peak.name)}))
 expect(select).toHaveBeenCalledWith(peak)
 await act(()=>vi.advanceTimersByTimeAsync(4000))
 expect(screen.getByText('0:01')).toBeVisible()
 expect(request).toHaveBeenCalledTimes(1)
 await act(()=>vi.advanceTimersByTimeAsync(1250))
 expect(request).toHaveBeenCalledTimes(2)
 expect(screen.getByRole('status')).toHaveTextContent('目前沒有符合資格的候戰報名')
 expect(screen.queryByRole('button',{name:new RegExp(peak.name)})).toBeNull()
})

it('shows a read error, then a closed registration state when updated',async()=>{
 const request=vi.fn().mockResolvedValueOnce(new Response(null,{status:503}))
  .mockResolvedValueOnce(Response.json({enabled:false,serverTime:'2026-12-08T00:00:00Z',nextDraw:'2026-12-08T00:05:00Z',peaks:[]}))
 vi.stubGlobal('fetch',request)
 render(<WaitingPeakResults list={createRef()} results={null} select={vi.fn()} resultKey={vi.fn()}/>)
 expect(await screen.findByText('候戰山峰暫時無法讀取')).toBeVisible()
 fireEvent.click(screen.getByRole('button',{name:'更新名單'}))
 expect(await screen.findByText('資源戰報名尚未開放')).toBeVisible()
 expect(request).toHaveBeenCalledTimes(2)
})
