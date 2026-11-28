import type {Object3D} from 'three'
import type {Result} from '../commands/round'

export function swordStrike(results:readonly Result[],id?:string){
  return !!id && results.some(r=>!r.error && r.order.type==='SKILL' && r.order.skillId==='ARMOR_BREAK' && r.order.pieceId===id)
}
export function swordPose(model:Object3D){
  const blades=['LeftFlight','RightFlight'].flatMap((name,index)=>{
    const blade=model.getObjectByName(name)
    return blade?[{blade,index,anchor:blade.position.clone()}]:[]
  })
  return (time:number,attack:number)=>{
    for(const {blade,index,anchor} of blades){
      const side=index===0?-1:1
      blade.position.copy(anchor)
      blade.position.y+=side*.008*Math.sin(time*1.6)+attack*.045
      blade.position.z+=attack*.038
      blade.rotation.z=side*(.026*Math.sin(time)+.2*attack)
    }
  }
}
