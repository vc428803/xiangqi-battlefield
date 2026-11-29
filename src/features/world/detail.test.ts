import {describe,it,expect,vi} from 'vitest'
import {checks,mountains} from './catalog'
import {grid} from './geo'
import {windowsFor,surface,dx,dy,type WindowData} from './detail'
const {readFileSync}=await vi.importActual<{readFileSync:(path:string)=>Uint8Array}>('node:fs')
function raster(path:string){const b=readFileSync(path);return new Int16Array(b.buffer,b.byteOffset,b.byteLength/2)}
const base=raster('public/world/taiwan.i16')
describe('Taiwan regional and summit terrain',()=>{
 for(const name of ['玉山主峰','雪山主峰','合歡山主峰','七星山','北大武山']){
  it(name+' loads locally nested native-sample windows and anchors at the finest ground',()=>{
   const p=mountains.find(p=>p.name===name)!
   const choice=(tier:number)=>windowsFor(p.longitude,p.latitude,tier)
   expect(choice(0)).toHaveLength(0);expect(choice(1)).toHaveLength(1)
   expect(windowsFor(p.longitude+dx/20,p.latitude,2)).toBe(choice(2))
   expect(choice(1)).not.toBe(choice(2))
   const windows:WindowData[]=choice(2).map(w=>({...w,heights:raster('public/world/detail/'+w.file)}))
   expect(windows.map(w=>w.level)).toEqual(['region','peak'])
   for(const w of windows)expect(w.heights.length).toBe((w.span*w.sub+1)**2)
   expect(surface(base,windows,p.longitude,p.latitude)).toBeCloseTo(checks[p.id]!.surface,1)
   const w=windows[1]!,x=grid.west+w.col*dx,y=grid.north-(w.row+2)*dy
   expect(surface(base,windows,x,y)).toBeCloseTo(surface(base,windows.slice(0,1),x,y),4)
  })
 }
 it('does not request an unrelated summit at a western plain location',()=>{
  expect(windowsFor(120.44,23.77,2)).toEqual([])
 })
})
