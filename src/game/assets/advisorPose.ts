import {Mesh,MeshStandardMaterial,Vector3,type Object3D} from 'three'

const spindle=new Vector3(0,.71,.70).normalize()

// Each scholar has a cloned hierarchy and seal material; textures and meshes stay shared.
export function advisorPose(instance:Object3D){
  const wheel=instance.getObjectByName('DivinationWheel')
  const seals=instance.getObjectByName('PaperSeals')
  const gems=new Set<MeshStandardMaterial>()
  wheel?.traverse(node=>{
    if(node instanceof Mesh)for(const material of [node.material].flat()){
      if(material instanceof MeshStandardMaterial && material.name==='SealLight')gems.add(material)
    }
  })
  return (seconds:number,leading:boolean)=>{
    wheel?.quaternion.setFromAxisAngle(spindle,seconds*.23)
    if(seals){
      seals.position.y=(leading?.023:0)+.006*Math.sin(seconds*1.7)
      seals.rotation.y=(leading?.15:0)+.045*Math.sin(seconds)
    }
    gems.forEach(gem=>{gem.emissiveIntensity=leading?2.1:.55})
  }
}
