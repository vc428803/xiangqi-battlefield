import {expect,it,vi} from 'vitest'
import {publicDirectory} from './sectDirectory'
import type {PublicSect} from './account'

it('coalesces public reads, expires counts, and keeps a stale in-flight response out after character creation',async()=>{
 let now=0
 let finish!:(rows:PublicSect[])=>void
 const fetchRows=vi.fn<()=>Promise<PublicSect[]>>().mockImplementationOnce(()=>new Promise(resolve=>{finish=resolve})).mockResolvedValue([])
 const directory=publicDirectory(fetchRows,()=>now)
 const first=directory.read()
 expect(directory.read()).toBe(first)
 directory.invalidate()
 const fresh=directory.read()
 await fresh
 finish([]);await first
 expect(directory.read()).toBe(fresh)
 now+=30001
 fetchRows.mockRejectedValueOnce(Error('offline'))
 await expect(directory.read()).rejects.toThrow('offline')
 await directory.read()
 expect(fetchRows).toHaveBeenCalledTimes(4)
})
