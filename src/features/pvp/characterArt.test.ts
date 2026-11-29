import {expect,it} from 'vitest'
import {PaintedActors} from '../../game/cultivation/PaintedActors'
import {captureCue,characterArt} from './characterArt'

it('uses the eight-direction painted batch and painted gallery for the playable board',()=>{
  expect(characterArt.ActorBatch).toBe(PaintedActors)
  expect(characterArt.directions).toBe(8)
  expect(characterArt.paintedGallery).toBe(true)
})

it('fades only the captured identity while the moving actor keeps its normal appearance',()=>{
  const cue=captureCue()
  cue.begin('black-HORSE-1')
  cue.fade(.35)
  expect(cue.read('black-HORSE-1').opacity).toBe(.35)
  expect(cue.read('red-CANNON-1').opacity).toBe(1)
  cue.clear()
  expect(cue.read('black-HORSE-1').opacity).toBe(1)
})
