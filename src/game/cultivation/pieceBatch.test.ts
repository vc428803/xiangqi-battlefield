import {Group,Matrix4,Texture} from 'three'
import {expect,it,vi} from 'vitest'
import {initialPieces} from '../pieces'
import {boardFurniture} from './boardFurniture'
import {registry,plaqueCell} from './pieceBatch'

vi.mock('../texture',()=>({makeTexture:()=>new Texture()}))

it('packs the 32 anchors by faction and resolves a pick after a casualty changes its slot',()=>{
  const batch=registry(),items=boardFurniture()
  const remove=initialPieces.map(piece=>batch.register({piece,body:new Group(),health:1}))
  const sync=()=>items.update(batch.anchors.values(),batch.visible)
  sync()
  expect([items.red.count,items.black.count,items.hp.count,items.plaques.count]).toEqual([16,16,32,32])
  const first=initialPieces[0]!,second=initialPieces[1]!
  expect(batch.pick('black',0)).toBe(first.id)
  remove[0]!()
  expect(batch.pick('black',0)).toBeUndefined()
  sync()
  expect(batch.pick('black',0)).toBe(second.id)
  expect(batch.pick('black',15)).toBeUndefined()
  expect(batch.pick('red',0)).toBe(initialPieces[16]!.id)
  expect(items.hp.count).toBe(31)
  items.dispose()
})

it('moves the pedestal with its animated parent and uploads independent health and atlas cells',()=>{
  const batch=registry(),items=boardFurniture(),parent=new Group()
  for(const [i,piece] of initialPieces.entries()){
    const body=new Group()
    parent.add(body);body.position.x=i
    batch.register({piece,body,health:i===1?.25:1})
  }
  parent.position.set(0,.2,2)
  items.update(batch.anchors.values(),batch.visible)
  const transform=new Matrix4()
  items.black.getMatrixAt(1,transform)
  expect(transform.elements[12]).toBe(1)
  expect(transform.elements[14]).toBe(2)
  expect(items.hp.geometry.getAttribute('hp').getX(1)).toBe(.25)
  expect(items.hp.geometry.getAttribute('hp').getX(0)).toBe(1)
  expect(initialPieces.map((_,i)=>items.plaques.geometry.getAttribute('plaqueCell').getX(i))).toEqual(initialPieces.map(plaqueCell))
  expect(new Set(initialPieces.map(plaqueCell)).size).toBe(14)
  items.dispose()
})

it('only updates furniture at moved slots and catches up when health bars become visible',()=>{
  const batch=registry(),items=boardFurniture(),moving=new Group()
  batch.register({piece:initialPieces[0]!,body:new Group(),health:1})
  batch.register({piece:initialPieces[16]!,body:moving,health:.25})
  const sync=(showHealth:boolean)=>items.update(batch.anchors.values(),batch.visible,showHealth)
  const buffers=[items.black,items.red,items.plaques,items.hp].map(mesh=>mesh.instanceMatrix)
  const versions=()=>buffers.map(buffer=>buffer.version)
  sync(false)
  const original=versions()
  for(const buffer of buffers)buffer.onUploadCallback()
  sync(false)
  expect(versions()).toEqual(original)
  moving.position.x=3
  sync(false)
  expect(buffers.map(buffer=>buffer.updateRanges)).toEqual([
    [],[{start:0,count:16}],[{start:16,count:16}],[]
  ])
  expect(items.hp.count).toBe(0)
  sync(true)
  expect(items.hp.count).toBe(2)
  const transform=new Matrix4()
  items.hp.getMatrixAt(1,transform)
  expect(transform.elements[12]).toBe(3)
  expect(items.hp.geometry.getAttribute('hp').getX(1)).toBe(.25)
  const visible=versions()
  sync(true)
  expect(versions()).toEqual(visible)
  items.dispose()
})
