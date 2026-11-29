import {InstancedBufferAttribute} from 'three'
import {expect,it} from 'vitest'
import {clearUploadedRange,setInstanceValue,setInstanceVector4} from './instanceUpdates'

it('keeps pending slots until upload and skips values already equal at GPU precision',()=>{
  const states=new InstancedBufferAttribute(new Float32Array(8*4),4)
  states.onUpload(clearUploadedRange)
  setInstanceVector4(states,6,0,.35,1/3,1)
  const version=states.version
  setInstanceVector4(states,6,0,.35,1/3,1)
  expect(states.version).toBe(version)
  setInstanceVector4(states,2,1,0,0,1)
  expect(states.updateRanges).toEqual([{start:8,count:20}])
  states.onUploadCallback()
  expect(states.updateRanges).toEqual([])
  setInstanceVector4(states,6,0,0,0,1)
  expect(states.updateRanges).toEqual([{start:24,count:4}])

  const light=new InstancedBufferAttribute(new Float32Array(8),1)
  setInstanceValue(light,3,.35)
  setInstanceValue(light,3,.35)
  expect(light.version).toBe(1)
  expect(light.updateRanges).toEqual([{start:3,count:1}])
})
