import {expect,it} from 'vitest'
import {peakRouting} from '../../../server/peak-routing'

it('mounts only peak routes on the isolated development gateway',()=>{
 const routes=Object.keys(peakRouting('serve','peak-acceptance')).map(s=>new RegExp(s))
 const forwarded=(path:string)=>routes.some(r=>r.test(path))
 expect(['/peak-api/status/osm-1','/peak-api/enter/osm-1','/peak-api/cancel/osm-1','/peak/socket'].every(forwarded)).toBe(true)
 expect(['/auth/callback','/pvp/socket','/peak-api/../../','/peak/socket-extra','/'].some(forwarded)).toBe(false)
 for(const args of [['build','peak-acceptance'],['serve','development'],['serve','production']] as const)
  expect(peakRouting(args[0],args[1])).toEqual({})
 expect(peakRouting('serve','peak-acceptance',true)).toEqual({})
})
