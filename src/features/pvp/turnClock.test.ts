import {expect,it} from 'vitest'
import {remainingTurnSeconds} from '../../lib/useCountdown'

it('bounds the first frame by the stored turn duration and keeps the deadline across reconnects',()=>{
 expect(remainingTurnSeconds(1000,31000,805)).toBe(30)
 expect(remainingTurnSeconds(1000,31000,21000)).toBe(10)
 expect(remainingTurnSeconds(1000,31000,31000)).toBe(0)
 expect(remainingTurnSeconds(1000,31000,32500)).toBe(0)
 expect(remainingTurnSeconds(1000,181000,805)).toBe(180)
})
