import {expect,it} from 'vitest'
import {containsPixel,packHitMask} from './hitMask'

it('preserves every previous alpha hit across byte boundaries and a partial final byte',()=>{
  const rgba=new Uint8ClampedArray(257*4)
  for(let i=0;i<257;i++)rgba[i*4+3]=(i*101)%256
  const bits=packHitMask(rgba)
  expect(bits.byteLength).toBe(33)
  for(let i=0;i<257;i++)expect(containsPixel(bits,i)).toBe(rgba[i*4+3]!>97)
})
