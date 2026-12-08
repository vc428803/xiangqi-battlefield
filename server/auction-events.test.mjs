// @vitest-environment node
import {EventEmitter} from 'node:events'
import {expect,it} from 'vitest'
import {marketEvents} from './auction.mjs'

it('routes a bid to the affected lot and privately signals the buyer’s other views',()=>{
 const events=marketEvents()
 function listen(player,auction){
  const received=[]
  const response=new EventEmitter()
  response.setHeader=()=>{}
  response.write=event=>{received.push(event);return true}
  response.end=()=>response.emit('close')
  events.subscribe(response,{id:player,expires:Date.now()+60_000},auction)
  received.length=0
  return received
 }
 try{
  const catalog=listen('observer')
  const buyerCatalog=listen('buyer')
  const buyerDetail=listen('buyer','one')
  const watching=listen('watcher','one')
  const unrelated=listen('other','two')
  events.publishBid('one','buyer')
  expect(catalog).toEqual([])
  expect(unrelated).toEqual([])
  expect(buyerDetail).toEqual(['data: changed\n\n'])
  expect(watching).toEqual(['data: changed\n\n'])
  expect(buyerCatalog).toEqual(['data: wallet\n\n'])

  events.publish('one')
  expect(catalog).toEqual(['data: changed\n\n'])
  expect(buyerCatalog).toEqual(['data: wallet\n\n','data: changed\n\n'])
  expect(buyerDetail).toHaveLength(2)
  expect(watching).toHaveLength(2)
  expect(unrelated).toEqual([])
 }finally{events.close()}
})
