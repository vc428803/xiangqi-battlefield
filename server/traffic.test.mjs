// @vitest-environment node
import {expect,it,vi} from 'vitest'
import {createTraffic,buckets} from './traffic.mjs'
import {peakApi} from './peak-api.mjs'
import {recordsApi} from './player-records.mjs'
import {stonesApi} from './spirit-stones.mjs'

function call(handler,url,peer='local-A',token='test-A',method='GET'){
 const res={statusCode:200,headers:{},setHeader(k,v){this.headers[k]=v},end(){}}
 const req={url,method,socket:{remoteAddress:peer},headers:{authorization:'Bearer '+token}}
 return handler(req,res,()=>{throw Error('unknown route')}).then(()=>res)
}
function deferred(){let resolve;const promise=new Promise(done=>{resolve=done});return {promise,resolve}}

it('rejects before verification and SQL across routes, leaves a slot for another source, then recovers',async()=>{
 const wait=deferred()
 const auth=vi.fn(async id=>{await wait.promise;return {id}})
 const pool={query:vi.fn(async()=>({rows:[{balance:'0'}]})),connect:vi.fn()}
 const read=vi.fn(async()=>({page:[]}))
 const records=recordsApi({authenticate:auth,read}),stones=stonesApi(auth,pool),peak=peakApi(pool,auth)
 const pending=[call(records,'/pvp/records?mode=peak'),call(records,'/pvp/records?mode=peak'),call(stones,'/pvp/stones')]
 const denied=await call(peak,'/peak-api/status/mountain')
 expect(denied.statusCode).toBe(429);expect(denied.headers['Retry-After']).toBe('1')
 pending.push(call(stones,'/pvp/stones','local-B','test-B'))
 expect((await call(peak,'/peak-api/status/mountain','local-C')).statusCode).toBe(503)
 expect(auth).toHaveBeenCalledTimes(4);expect(pool.connect).not.toHaveBeenCalled()
 expect(read).not.toHaveBeenCalled();expect(pool.query).not.toHaveBeenCalled()
 wait.resolve()
 expect((await Promise.all(pending)).map(r=>r.statusCode)).toEqual([200,200,200,200])
 expect(read).toHaveBeenCalledTimes(1)
 expect((await call(records,'/pvp/records?mode=peak')).statusCode).toBe(200)
 expect(read).toHaveBeenCalledTimes(2)
})

it('charges the verified player across addresses and handlers, while reads and entries have distinct budgets',async()=>{
 const auth=vi.fn(async id=>({id}))
 const query=vi.fn(async()=>({rows:[{result:'ok'}]}))
 const db={connect:vi.fn(async()=>({query,release(){}})),query:vi.fn(async()=>({rows:[{balance:'0'}]}))}
 const stones=stonesApi(auth,db),peak=peakApi(db,auth)
 for(let i=0;i<16;i++)expect((await call(stones,'/pvp/stones','peer-'+i)).statusCode).toBe(200)
 expect((await call(peak,'/peak-api/status/mountain','different-peer')).statusCode).toBe(429)
 expect(db.connect).not.toHaveBeenCalled()
 expect((await call(peak,'/peak-api/enter/mountain','different-peer','test-A','POST')).statusCode).toBe(200)
 expect((await call(stones,'/pvp/stones','different-peer','test-B')).statusCode).toBe(200)
})

it('releases failed DB work and never shares a first page across identities or modes',async()=>{
 const auth=async id=>({id})
 const pending=deferred()
 const read=vi.fn(async()=>{await pending.promise;throw Error('fixture')})
 const handler=recordsApi({authenticate:auth,read})
 const requests=[call(handler,'/pvp/records?mode=peak'),call(handler,'/pvp/records?mode=private'),call(handler,'/pvp/records?mode=peak','local-A','test-B')]
 pending.resolve();expect((await Promise.all(requests)).map(r=>r.statusCode)).toEqual([503,503,503])
 expect(read).toHaveBeenCalledTimes(3)
 read.mockResolvedValue({page:[]})
 expect((await call(handler,'/pvp/records?mode=peak')).statusCode).toBe(200)
})

it('coalesces public status by mountain without mixing in a signed-in player’s ballot',async()=>{
 const wait=deferred()
 const connect=vi.fn(async()=>{await wait.promise;return {query:async()=>({rows:[{result:{}}]}),release(){}}})
 const handler=peakApi({connect},async id=>({id}))
 function status(peer,token){
  const headers=token?{authorization:'Bearer '+token}:{}
  return handler({method:'GET',url:'/peak-api/status/mountain',socket:{remoteAddress:peer},headers},{setHeader(){},end(){}},vi.fn())
 }
 const reads=[status('a'),status('b'),status('a','member')]
 wait.resolve();await Promise.all(reads)
 expect(connect).toHaveBeenCalledTimes(2)
 await status('a');expect(connect).toHaveBeenCalledTimes(3)
})

it('shares auxiliary capacity but keeps action slots available until work actually finishes',()=>{
 const guard=createTraffic(()=>0)
 const release=[guard.socket('a','sync'),guard.socket('a','sync'),guard.socket('b','sync'),guard.restore('c'),guard.restore('d')]
 expect(()=>guard.http({socket:{remoteAddress:'peer'}},'read')).toThrow()
 expect(()=>guard.socket('a','sync')).toThrow()
 const acted=guard.socket('b','action')
 expect(guard.metrics().active.action).toBe(1)
 acted();release.forEach(done=>done())
 expect(guard.metrics().active).toEqual({sync:0,http:0,action:0,restore:0,lobby:0})
})

it('bounds source bookkeeping and safely admits new sources once old slots replenish',()=>{
 let now=0
 const take=buckets(2,1,()=>now)
 for(let i=0;i<4096;i++)take(i)
 expect(()=>take('new')).toThrow()
 take(0);expect(()=>take(0)).toThrow()
 now=2000;expect(()=>take('new')).not.toThrow();expect(()=>take(0)).not.toThrow()
})

it('wakes the next board reader when capacity returns and drops a disconnected waiter',async()=>{
 const guard=createTraffic(()=>0)
 const held=['a','b','c'].map(id=>guard.socket(id,'sync'))
 const gone=vi.fn(),ready=vi.fn(),cancel=guard.whenSyncAvailable(gone)
 cancel();guard.whenSyncAvailable(ready)
 expect(()=>guard.socket('d','sync')).toThrow()
 expect(ready).not.toHaveBeenCalled()
 held.pop()()
 await Promise.resolve()
 expect(ready).toHaveBeenCalledTimes(1);expect(gone).not.toHaveBeenCalled()
 const d=guard.socket('d','sync')
 d();held.forEach(release=>release())
})
