// @vitest-environment node
import {expect,it,vi} from 'vitest'
import {arenaPlugin} from './plugin.mjs'
import {peakApi} from './peak-api.mjs'

vi.mock('./local-game-config.mjs',()=>({gameSession:()=> 'session-fixture'}))

it('stops a non-loopback dev or preview game host before it can open the maintenance pool',async()=>{
 const host={httpServer:{},config:{server:{host:true},preview:{host:'192.168.1.2'}}}
 const plugin=arenaPlugin()
 await expect(plugin.configureServer(host)).rejects.toThrow('loopback')
 await expect(plugin.configurePreviewServer(host)).rejects.toThrow('loopback')
})

it('distinguishes anonymous peak status from invalid supplied credentials without touching the database',async()=>{
 const db={connect:vi.fn()},authenticate=vi.fn(),next=vi.fn()
 const res={setHeader(){},end:vi.fn()}
 await peakApi(db,authenticate)({method:'GET',url:'/peak-api/status/fixture',headers:{authorization:'Basic fixture'}},res,next)
 expect(res.statusCode).toBe(401)
 expect(db.connect).not.toHaveBeenCalled()
 expect(authenticate).not.toHaveBeenCalled()
})
