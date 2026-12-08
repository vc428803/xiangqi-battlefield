import {expect,it} from 'vitest'
import {inkProgress,reviseInk} from './handwrittenNumbers'

it('preserves the already written prefix and suffix while drawing changed digits',()=>{
 const first=reviseInk([],'123',100,false)
 const edited=reviseInk(first,'143',200,true)
 expect(edited[0]).toBe(first[0])
 expect(edited[1]).toEqual({digit:'4',starts:200})
 expect(edited[2]).toBe(first[2])
 expect(reviseInk(edited,'13',300,true)).toEqual([first[0],first[2]])
})

it('animates pasted digits in order and resolves without motion when requested',()=>{
 const digits=reviseInk([],'26',100,true)
 expect(digits.map(entry=>entry.starts)).toEqual([100,148])
 expect(inkProgress(digits[0]!,100)).toBe(0)
 expect(inkProgress(digits[0]!,250)).toBeGreaterThan(0)
 expect(inkProgress(digits[0]!,500)).toBe(1)
 expect(inkProgress(reviseInk([],'9',100,false)[0]!,100)).toBe(1)
})
