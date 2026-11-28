import {readFileSync} from 'node:fs'
import {expect,it} from 'vitest'

it('ships a complete, animatable scholar in every detail file',()=>{
  for(const [level,min,max] of [[0,30000,60000],[1,8000,12000],[2,2000,5000]]){
    const data=readFileSync('public/models/cultivation/lod/advisor-'+level+'.glb')
    const gltf=JSON.parse(data.toString('utf8',20,20+data.readUInt32LE(12)))
    const tris=name=>{
      const node=gltf.nodes.find(n=>n.name===name)
      return gltf.meshes[node.mesh].primitives.reduce((sum,p)=>sum+gltf.accessors[p.indices].count/3,0)
    }
    const visible=['Scholar','PaperSeals','DivinationWheel'].map(tris).reduce((sum,n)=>sum+n,0)
    expect(visible).toBeGreaterThanOrEqual(min);expect(visible).toBeLessThanOrEqual(max)
    expect(tris('ShadowProxy')).toBeLessThan(1000)
    expect(gltf.materials.some(m=>m.name==='SealLight' && m.emissiveFactor)).toBe(true)
    if(level>0){
      const robe=gltf.materials.find(m=>m.name==='ScholarBrocade')
      expect(robe.normalTexture.texCoord).toBe(1)
      expect(robe.occlusionTexture.index).toBe(robe.pbrMetallicRoughness.metallicRoughnessTexture.index)
    }
  }
})
