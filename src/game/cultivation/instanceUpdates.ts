import type {InstancedBufferAttribute} from 'three'

// Three also calls this after the first full bufferData, when pending ranges
// would otherwise carry over into the first incremental upload.
export function clearUploadedRange(this:InstancedBufferAttribute){
  this.clearUpdateRanges()
}

// One pending span per attribute, including when the mesh skips a render pass.
export function markInstanceChanged(attribute:InstancedBufferAttribute,slot:number){
  const size=attribute.itemSize,start=slot*size
  const pending=attribute.updateRanges[0]
  if(pending){
    const end=Math.max(pending.start+pending.count,start+size)
    pending.start=Math.min(pending.start,start)
    pending.count=end-pending.start
  }else{
    attribute.addUpdateRange(start,size)
  }
  attribute.needsUpdate=true
}

export function setInstanceValue(attribute:InstancedBufferAttribute,slot:number,value:number){
  if(attribute.getX(slot)===Math.fround(value))return
  attribute.setX(slot,value)
  markInstanceChanged(attribute,slot)
}

export function setInstanceVector4(attribute:InstancedBufferAttribute,slot:number,x:number,y:number,z:number,w:number){
  if(attribute.getX(slot)===Math.fround(x)&&attribute.getY(slot)===Math.fround(y)&&
     attribute.getZ(slot)===Math.fround(z)&&attribute.getW(slot)===Math.fround(w))return
  attribute.setXYZW(slot,x,y,z,w)
  markInstanceChanged(attribute,slot)
}
