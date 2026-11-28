import {readFileSync} from 'node:fs'
import {expect,it} from 'vitest'

function asset(kind,level){
  const bytes=readFileSync('public/models/cultivation/lod/'+kind+'-'+level+'.glb')
  return JSON.parse(bytes.toString('utf8',20,20+bytes.readUInt32LE(12)))
}

it('keeps the opaque advisor and master within the board draw budget at both distances',()=>{
  for(const level of [1,2]){
    for(const [kind,max] of [['advisor',7],['master',5]]){
      const gltf=asset(kind,level)
      expect(gltf.meshes.flatMap(m=>m.primitives).length).toBeLessThanOrEqual(max)
      expect(gltf.materials.every(m=>(m.alphaMode??'OPAQUE')==='OPAQUE')).toBe(true)
      expect(gltf.nodes.some(n=>n.name==='ShadowProxy')).toBe(true)
    }
  }
})
it('exports three bounded wanderer silhouettes, baked relief, swatches and a single shadow hull',()=>{
  for(const [level,low,high] of [[0,25000,50000],[1,5000,8000],[2,1500,3000]]){
    const g=asset('wanderer',level)
    const parts=name=>g.meshes[g.nodes.find(n=>n.name===name).mesh].primitives
    const count=parts=>parts.reduce((s,p)=>s+g.accessors[p.indices].count/3,0)
    expect(count(parts('Wayfarer'))).toBeGreaterThanOrEqual(low)
    expect(count(parts('Wayfarer'))).toBeLessThanOrEqual(high)
    expect(count(parts('ShadowProxy'))).toBeLessThanOrEqual(500)
    expect(parts('Wayfarer').length).toBeLessThanOrEqual(4)
    expect(g.images.some(i=>i.name==='SurfaceResponse')).toBe(true)
    if(level)expect(g.materials.find(m=>m.name==='HempBrocade').normalTexture.texCoord).toBe(1)
  }
})
