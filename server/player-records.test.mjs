import {describe,it,expect,vi} from 'vitest'
import {recordsApi,summarize} from './player-records.mjs'

describe('個人論道戰績',()=>{
 it('uses actual samples, draws in the denominator, and chronological win streaks',()=>{
  const summary=summarize(['W','D','L','W','W','W'].map(outcome=>({outcome})))
  expect(summary).toMatchObject({count:6,wins:4,draws:1,losses:1,rate:4/6,streak:1,best:3})
  expect(summary.windows.every(w=>w.count===6&&w.rate===4/6)).toBe(true)
  expect(summary.trend.at(-1)).toEqual({games:6,rate:4/6})
  expect(summarize([])).toMatchObject({rate:null,streak:0,windows:[{count:0,rate:null},{count:0,rate:null},{count:0,rate:null}]})
 })
 it('uses separate rolling windows and caps chart points',()=>{
  const summary=summarize(Array.from({length:100},(_,i)=>({outcome:i<10?'W':'L'})))
  expect(summary.windows.map(w=>w.rate)).toEqual([1,.5,.2])
  expect(summary.recent).toHaveLength(10)
  expect(summary.trend.length).toBeLessThan(63)
 })
 const privateSource=vi.fn((id,v,cursor,details)=>Array.from({length:25},(_,i)=>({key:'private:'+i.toString(16).padStart(16,'0'),ended:100-i,outcome:'W'}))
  .filter(r=>!cursor||r.ended<cursor.ended).slice(0,details?21:25))
 const peakSource=vi.fn(()=>[{key:'peak:00000000-0000-0000-0000-000000000001',ended:101,outcome:'L'}])
 async function get(params='',token='verified',peak=peakSource){
  const handler=recordsApi({privateSource,peakSource:peak,authenticate:async t=>t==='verified'?{id:'owner'}:null})
  let body
  const res={statusCode:200,setHeader(){},end(s){body=JSON.parse(s)}}
  await handler({url:'/pvp/records?'+params,method:'GET',headers:{authorization:'Bearer '+token}},res,()=>{throw Error('route')})
  return {status:res.statusCode,...body}
 }
 it('merges sources before cutting the page and computing streaks; only reads authenticated seats',async()=>{
  const result=await get('player=victim')
  expect(result.summary).toMatchObject({count:26,streak:0,best:25,rate:25/26})
  expect(result.page).toHaveLength(20)
  expect(result.page[0].outcome).toBe('L')
  expect(privateSource.mock.calls.every(args=>args[0]==='owner')).toBe(true)
  const next=await get('mode=private&ended='+result.next.ended+'&key='+result.next.key)
  expect(next.page).toHaveLength(6);expect(next.summary).toBeNull()
 })
 it('rejects unauthenticated or invalid queries and distinguishes a missing source',async()=>{
  expect((await get('','bad')).status).toBe(401)
  expect((await get('version=unknown')).status).toBe(400)
  expect((await get('ended=2')).status).toBe(400)
  expect((await get('mode=peak','verified',null)).status).toBe(503)
  expect((await get('','verified',null)).partial).toBe(true)
 })
})
