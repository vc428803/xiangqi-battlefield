import {readFileSync} from 'node:fs'
import {it,expect} from 'vitest'

it.each([[0,30000,60000],[1,7000,10000],[2,2000,4000]])('exports independent sword grips, cloth and proxy at LOD %i',(level,min,max)=>{
  const file=readFileSync('public/models/cultivation/lod/sword-'+level+'.glb')
  const gltf=JSON.parse(file.toString('utf8',20,20+file.readUInt32LE(12)))
  const triangles=name=>gltf.meshes[gltf.nodes.find(n=>n.name===name).mesh].primitives.reduce((s,p)=>s+gltf.accessors[p.indices].count/3,0)
  const visible=['LeftFlight','RightFlight','SwordBody'].reduce((sum,name)=>sum+triangles(name),0)
  expect(visible).toBeGreaterThanOrEqual(min)
  expect(visible).toBeLessThanOrEqual(max)
  expect(triangles('ShadowProxy')).toBeLessThanOrEqual(700)
  expect(gltf.materials.some(m=>m.name==='SwordFacing')).toBe(true)
  if(level)expect(gltf.materials.find(m=>m.name==='BladeBrocade').normalTexture.texCoord).toBe(1)
})
