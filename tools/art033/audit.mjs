import {readFileSync,writeFileSync} from 'node:fs'
import {createHash} from 'node:crypto'
export function inspect(path){
  const bytes=readFileSync(path)
  if(bytes.toString('ascii',0,4)!=='glTF'||bytes.readUInt32LE(8)!==bytes.length)throw Error('Invalid GLB '+path)
  const size=bytes.readUInt32LE(12),j=JSON.parse(bytes.toString('utf8',20,20+size))
  const draws=j.nodes.flatMap(node=>node.mesh===undefined?[]:j.meshes[node.mesh].primitives.map(p=>({
    node:node.name,material:j.materials[p.material].name,triangles:j.accessors[p.indices].count/3,
    vertexColors:p.attributes.COLOR_0!==undefined,opaque:(j.materials[p.material].alphaMode??'OPAQUE')==='OPAQUE'
  })))
  const images=(j.images??[]).map(i=>{
    const view=j.bufferViews[i.bufferView],offset=28+size+(view.byteOffset??0)
    return {name:i.name,type:i.mimeType,width:bytes.readUInt32BE(offset+16),height:bytes.readUInt32BE(offset+20),bytes:view.byteLength}
  })
  return {bytes:bytes.length,sha256:createHash('sha256').update(bytes).digest('hex'),draws,images}
}
function part(material){
  const m=material.replace('Preview ','')
  if(/strand|Ink hair|beard|whisker/i.test(m))return 'hair and beard'
  if(/thread|binding/i.test(m))return 'embroidery'
  if(/Ivory|Garnet|Oxide silk|Leather/.test(m))return 'layered clothing'
  if(/Skin|Sclera|Amber ray|Iris|Pupil|dermal|Lip|^Hair$/.test(m))return 'body and eyes'
  return 'halo, jewellery and fittings'
}
if(process.argv.includes('--write')){
  const baseline=inspect('fixtures/art03_1-local/d.glb'),parts={}
  for(const d of baseline.draws){
    const category=part(d.material),row=parts[category]??={triangles:0,materials:[],calls:0}
    row.triangles+=d.triangles;row.calls++
    if(!row.materials.includes(d.material))row.materials.push(d.material)
  }
  const levels=[0,1,2].map(level=>inspect('fixtures/art033/lod/master-'+level+'.glb'))
  writeFileSync('docs/art03_3/assets.json',JSON.stringify({parts,baseline,levels},null,2)+'\n')
}
