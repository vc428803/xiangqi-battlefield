// @vitest-environment node
import {afterEach,expect,it,vi} from 'vitest'
import {startPeakWorker} from './peak-scheduler.mjs'

afterEach(()=>vi.useRealTimers())
it('runs seven cheap checks and zero draw transactions in an idle minute, then catches an earlier pool',async()=>{
 vi.useFakeTimers()
 let committed,deadline=null
 const rooms={nextWorkDelay:vi.fn(async()=>deadline===null?null:deadline-Date.now()),
  tick:vi.fn(async()=>{deadline=null;return [{seq:1}]}),
  onEntry(fn){committed=fn;return ()=>{committed=undefined}}}
 const notify=vi.fn(),stop=startPeakWorker(rooms,notify)
 await vi.advanceTimersByTimeAsync(60000)
 expect(rooms.nextWorkDelay).toHaveBeenCalledTimes(7);expect(rooms.tick).not.toHaveBeenCalled()
 deadline=Date.now()+1200
 for(let i=0;i<20;i++)committed()
 await vi.advanceTimersByTimeAsync(1199)
 expect(rooms.nextWorkDelay).toHaveBeenCalledTimes(8);expect(rooms.tick).not.toHaveBeenCalled()
 await vi.advanceTimersByTimeAsync(1)
 expect(rooms.tick).toHaveBeenCalledOnce();expect(notify).toHaveBeenCalledWith([{seq:1}])
 stop();expect(committed).toBeUndefined()
})
it('recovers from a failed deadline lookup without starting two concurrent workers',async()=>{
 vi.useFakeTimers()
 const rooms={onEntry:()=>()=>{},nextWorkDelay:vi.fn().mockRejectedValueOnce(Error('fixture')).mockResolvedValueOnce(-1).mockResolvedValue(null),tick:vi.fn(async()=>[])}
 const report=vi.spyOn(console,'error').mockImplementation(()=>{})
 const stop=startPeakWorker(rooms,vi.fn())
 try{
  await vi.advanceTimersByTimeAsync(1000)
  expect(rooms.tick).toHaveBeenCalledOnce();expect(report).toHaveBeenCalledOnce()
 }finally{stop();report.mockRestore()}
})
