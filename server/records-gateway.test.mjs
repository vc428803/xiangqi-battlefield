import {expect,it,vi} from 'vitest'
import {recordsGateway} from './records-gateway.mjs'

it('serves private history locally, even with no peak host or scheduler ownership',async()=>{
 const local=vi.fn(),next=vi.fn(),request=vi.fn()
 await recordsGateway(local,true,request)({url:'/pvp/records?mode=private'},{},next)
 expect(local).toHaveBeenCalledOnce()
 expect(request).not.toHaveBeenCalled()
 expect(next).not.toHaveBeenCalled()
})

it('shares anonymous capability checks and recovers after a legacy host is upgraded',async()=>{
 let now=1
 const local=vi.fn(),next=vi.fn()
 const request=vi.fn().mockResolvedValueOnce(new Response('<html/>')).mockResolvedValueOnce(Response.json({},{status:401}))
 const handle=recordsGateway(local,true,request,()=>now)
 const req={url:'/pvp/records?mode=peak',headers:{authorization:'test-only'}}
 await Promise.all([handle(req,{},next),handle(req,{},next)])
 expect(request).toHaveBeenCalledTimes(1)
 expect(request.mock.calls[0][1].headers).toBeUndefined()
 expect(local).toHaveBeenCalledTimes(2)
 expect(next).not.toHaveBeenCalled()
 now+=30001
 await handle(req,{},next)
 expect(next).toHaveBeenCalledOnce()
})
