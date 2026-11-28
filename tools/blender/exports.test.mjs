import {readFileSync} from 'node:fs'
import {join} from 'node:path'
import {expect,it} from 'vitest'
import {assetUrl} from '../../src/game/assets/catalog'

for(const kind of ['master','gate']){
  it('ships self-contained '+kind+' LODs in board units and Y-up',()=>{
    for(const quality of ['standard','high']){
      const url=assetUrl(kind,{gate:true,master:true,quality})
      const bytes=readFileSync(join('public',url))
      expect(bytes.toString('ascii',0,4)).toBe('glTF')
      expect(bytes.readUInt32LE(8)).toBe(bytes.length)
      const json=JSON.parse(bytes.toString('utf8',20,20+bytes.readUInt32LE(12)))
      expect(json.asset.version).toBe('2.0')
      expect(json.buffers.every(b=>!b.uri)).toBe(true)
      expect(json.images[0]?.bufferView).toBeDefined()
      expect(json.materials.map(m=>m.name)).toContain(kind==='master'?'FactionSilk':'CloudStone')
      const coords=json.meshes.flatMap(m=>m.primitives.map(p=>json.accessors[p.attributes.POSITION]))
      const minY=Math.min(...coords.map(a=>a.min[1])),maxY=Math.max(...coords.map(a=>a.max[1]))
      expect(Math.abs(minY)).toBeLessThan(.01)
      expect(maxY).toBeGreaterThan(kind==='master'?.72:1.95)
      expect(maxY).toBeLessThan(kind==='master'?.91:2.4)
    }
  })
}
