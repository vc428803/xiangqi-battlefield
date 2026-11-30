
import {describe,it,expect,vi} from 'vitest'
import {recordsApi,makePage} from './player-records.mjs'

describe('論道戰績',()=>{
 it('leaves unrelated request targets to the host without parsing them or invoking authentication',async()=>{
  const next=vi.fn(),authenticate=vi.fn(),read=vi.fn()
  await recordsApi({authenticate,read})({url:'/world'}, {}, next)
  expect(next).toHaveBeenCalledOnce()
  expect(authenticate).not.toHaveBeenCalled()
  expect(read).not.toHaveBeenCalled()
 })
 async function get(query,token='verified',read=vi.fn()){
  const api=recordsApi({read,authenticate:async t=>t==='verified'?{id:'owner'}:null})
  let body
  const res={statusCode:200,setHeader(){},end(s){body=JSON.parse(s)}}
  await api({method:'GET',headers:{authorization:'Bearer '+token},url:'/pvp/records?'+query},res,()=>{})
  return {status:res.statusCode,body}
 }
 it('accepts only the two categories and never takes a player or a ruleset from the request',async()=>{
  const read=vi.fn(()=>makePage([],{count:0,wins:0,losses:0,draws:0}))
  for(const mode of ['private','peak']){
   const r=await get('player=other&mode='+mode,'verified',read)
   expect(read).toHaveBeenLastCalledWith('owner',mode,null)
   expect(r.body.summary).toEqual({count:0,wins:0,losses:0,draws:0,rate:null})
  }
  for(const q of ['mode=all','mode=private&version=online-turn-v1','mode=peak&key=private:0000000000000000&ended=1'])
   expect((await get(q)).status).toBe(400)
  expect((await get('mode=peak','invalid')).status).toBe(401)
 })
 it('distinguishes an unavailable database from zero completed games',async()=>{
  expect((await get('mode=peak','verified',null)).status).toBe(503)
 })
 it('requires both parts of a cursor before requesting older records', async () => {
  const read = vi.fn(() => makePage([], null))
  const key = 'private:0123456789abcdef'
  for (const cursor of ['ended=42', 'key=' + key, 'key=' + key + '&ended=']) {
   expect((await get('mode=private&' + cursor, 'verified', read)).status).toBe(400)
  }
  expect(read).not.toHaveBeenCalled()
  expect((await get('mode=private&key=' + key + '&ended=42', 'verified', read)).status).toBe(200)
  expect(read).toHaveBeenCalledExactlyOnceWith('owner', 'private', { key, ended: 42 })
 })
 it('returns one page and an exclusive cursor; draws count toward the rate',()=>{
  const rows=Array.from({length:21},(_,i)=>({key:'private:'+i,ended:100-i}))
  const r=makePage(rows,{count:30,wins:10,losses:12,draws:8})
  expect(r.page).toHaveLength(20)
  expect(r.next).toEqual(rows[19])
  expect(r.summary.rate).toBe(1/3)
 })
})
