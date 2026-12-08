import {afterEach,expect,it} from 'vitest'
import {rememberPeakReturn,takePeakReturn} from './peakRoute'

afterEach(()=>sessionStorage.clear())

it('restores a public peak after sign-in once and ignores other destinations',()=>{
 rememberPeakReturn('#world/osm-123')
 expect(takePeakReturn()).toBe('#world/osm-123')
 expect(takePeakReturn()).toBeNull()
 rememberPeakReturn('#world/osm-123')
 rememberPeakReturn('#world/../../pvp')
 expect(takePeakReturn()).toBeNull()
 rememberPeakReturn('https://example.test/#world/osm-123')
 expect(takePeakReturn()).toBeNull()
})
