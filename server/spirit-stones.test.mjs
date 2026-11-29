import {expect,it,vi} from 'vitest'
import {stonesApi} from './spirit-stones.mjs'

async function request(query='',method='GET',token='session',pool={query:vi.fn(async()=>({rows:[{balance:'0'}]}))}){
 const api=stonesApi(async t=>t==='session'?{id:'verified-player'}:null,pool)
 const res={statusCode:200,setHeader:vi.fn(),end:vi.fn()}
 await api({url:'/pvp/stones'+query,method,headers:{authorization:'Bearer '+token}},res,()=>{})
 return {status:res.statusCode,body:JSON.parse(res.end.mock.calls[0][0]),query:pool?.query}
}
it('scopes reads to the verified player and rejects writes and client-supplied account or amount',async()=>{
 const result=await request()
 expect(result.query.mock.calls[0][1]).toEqual(['verified-player'])
 expect(result.body.balance).toBe('0')
 expect((await request('','GET','expired')).status).toBe(401)
 expect((await request('','POST')).status).toBe(405)
 for(const query of ['?player=someone','?amount=5','?history=1&before=0','?mode=private&match=missing'])
  expect((await request(query)).status).toBe(400)
})
it('distinguishes an inactive ledger from a confirmed zero balance or a temporary error',async()=>{
 expect((await request('','GET','session',null)).body.code).toBe('STONES_NOT_ENABLED')
 const fail={query:vi.fn().mockRejectedValue(Error('private database details'))}
 const error=await request('','GET','session',fail)
 expect(error.status).toBe(503);expect(error.body).toEqual({})
})
