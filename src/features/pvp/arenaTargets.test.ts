import {expect,it} from 'vitest'
import {squareName} from './arenaTargets'
it('labels the corners of the 90-square board',()=>{
 expect(squareName({column:0,row:0})).toBe('A1')
 expect(squareName({column:8,row:9})).toBe('I10')
})
