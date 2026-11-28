import {describe,it,expect} from 'vitest'
import {sector,cuePhase} from './angles'

describe('painted master review',()=>{
  it('selects all authored views in camera order and wraps at a full revolution',()=>{
    for(const count of [4,8] as const){
      for(let i=0;i<count;i++){
        const angle=2*Math.PI*i/count
        expect(sector(angle,count)).toBe(i)
        expect(sector(angle-2*Math.PI,count)).toBe(i)
      }
      expect(sector(Math.PI,count)).toBe(count/2)
    }
  })
  it('holds the last frame across small reversals at the boundary',()=>{
    const step=Math.PI/4
    expect(sector(.51*step,8,0)).toBe(0)
    expect(sector(.56*step,8,0)).toBe(1)
    expect(sector(.49*step,8,1)).toBe(1)
  })
  it('restores the actor after the rehearsal and separates movement, cast, hit and fade',()=>{
    expect(cuePhase(-1)).toEqual(cuePhase(7))
    expect(cuePhase(1).travel).toBe(1)
    expect(cuePhase(1.8).spell).toBeGreaterThan(.9)
    expect(cuePhase(2.89).hit).toBeGreaterThan(.95)
    expect(cuePhase(4.2).opacity).toBe(0)
  })
})
