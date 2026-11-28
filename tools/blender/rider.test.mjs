import {readFileSync} from 'node:fs'
import {expect,it} from 'vitest'

it.each([[0,30000,50000],[1,6000,8000],[2,1800,3000]])('validates baked wind rider geometry, attachments and budget at LOD %i',(level,min,max)=>{
  const file=readFileSync('public/models/cultivation/lod/rider-'+level+'.glb')
  const g=JSON.parse(file.toString('utf8',20,20+file.readUInt32LE(12)))
  const nodes=new Map(g.nodes.map(n=>[n.name,n]))
  const faces=name=>g.meshes[nodes.get(name).mesh].primitives.reduce((s,p)=>s+g.accessors[p.indices].count/3,0)
  const visible=['WindRider','FlyingHem','WindLocks','CloudSword'].reduce((s,name)=>s+faces(name),0)
  expect(visible).toBeGreaterThanOrEqual(min)
  expect(visible).toBeLessThanOrEqual(max)
  expect(faces('ShadowProxy')).toBeLessThanOrEqual(700)
  expect(g.meshes.flatMap(m=>m.primitives)).toHaveLength(7)
  for(const name of ['SpiritAnchor','TrailAnchor','ImpactAnchor']){
    expect(nodes.get(name).translation).toHaveLength(3)
    expect(nodes.get(name).mesh).toBeUndefined()
  }
  if(level)expect(g.materials.find(m=>m.name==='WindBrocade').normalTexture.texCoord).toBe(1)
})
