import {readFileSync} from 'node:fs'
import {expect,it} from 'vitest'
for(const kind of ['master','gate']){
  it('exports '+kind+' geometry, a separate shadow hull and baked UVs in both board LODs',()=>{
    const counts=[]
    for(const level of [0,1,2]){
      const bytes=readFileSync('public/models/cultivation/lod/'+kind+'-'+level+'.glb')
      const gltf=JSON.parse(bytes.toString('utf8',20,20+bytes.readUInt32LE(12)))
      expect(bytes.readUInt32LE(8)).toBe(bytes.byteLength)
      expect(gltf.extensionsRequired).toContain('EXT_meshopt_compression')
      const primitives=name=>gltf.meshes[gltf.nodes.find(node=>node.name===name).mesh].primitives
      const triangles=prims=>prims.reduce((sum,p)=>sum+gltf.accessors[p.indices].count/3,0)
      counts.push(triangles(primitives('Appearance')))
      expect(triangles(primitives('ShadowProxy'))).toBeLessThanOrEqual(1250)
      if(level===0)continue
      const baked=primitives('Appearance').find(p=>gltf.materials[p.material].normalTexture)
      const material=gltf.materials[baked.material]
      expect(baked.attributes.TEXCOORD_1).toBeDefined()
      expect(material.normalTexture.texCoord).toBe(1)
      expect(material.occlusionTexture.texCoord).toBe(1)
      expect(material.occlusionTexture.index).toBe(material.pbrMetallicRoughness.metallicRoughnessTexture.index)
      expect(gltf.images).toHaveLength(3)
    }
    expect(counts[0]).toBeGreaterThan(counts[1])
    expect(counts[1]).toBeLessThanOrEqual(kind==='gate'?40000:12000)
    expect(counts[2]).toBeLessThanOrEqual(kind==='gate'?15000:5000)
  })
}
