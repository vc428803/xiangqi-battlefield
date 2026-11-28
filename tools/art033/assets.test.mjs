import {describe,it,expect} from 'vitest'
import {inspect} from './audit.mjs'
describe('portable sixth master review assets',()=>{
  it.each([[0,60000,100000],[1,12000,20000],[2,3000,6000]])('LOD %i retains opaque families, atlas and shadow-only hull',(level,min,max)=>{
    const {draws,images}=inspect('fixtures/art033/lod/master-'+level+'.glb')
    const visible=draws.filter(d=>d.node!=='ShadowProxy'),shadow=draws.filter(d=>d.node==='ShadowProxy')
    const tris=visible.reduce((sum,d)=>sum+d.triangles,0)
    expect(tris).toBeGreaterThanOrEqual(min)
    expect(tris).toBeLessThanOrEqual(max)
    expect(visible.map(d=>d.material).sort()).toEqual(['Face','FactionSilk','Groom','Pearl robe','Regalia','Thread'].sort())
    expect(visible.every(d=>d.opaque)).toBe(true)
    expect(visible.find(d=>d.material==='Face').vertexColors).toBe(true)
    expect(shadow).toHaveLength(1);expect(shadow[0].triangles).toBeLessThan(500)
    expect(images.map(i=>i.width).sort()).toEqual([1024,1024,2048])
  })
})
