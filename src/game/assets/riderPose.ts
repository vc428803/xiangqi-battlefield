import type {Object3D} from 'three'
import type {Result} from '../commands/round'

export function chargeVisual(results:readonly Result[],id?:string){
  const charge=results.find(r=>r.order.pieceId===id && r.order.type==='SKILL' && r.order.skillId==='CAVALRY_CHARGE')
  if(!charge?.moved)return 'idle'
  return !charge.error && charge.hits?.length?'strike':'travel'
}

// Only the cloned visual root moves. The board, hit target and batch anchor stay in board space.
export function riderPose(root:Object3D){
  const hem=root.getObjectByName('FlyingHem'),hair=root.getObjectByName('WindLocks')
  return (time:number,travel:number,strike:number)=>{
    root.position.y=.009*Math.sin(time*1.8)+.022*travel
    root.rotation.z=.012*Math.sin(time*1.3)-.095*travel+.055*strike
    if(hem)hem.rotation.z=.012*Math.sin(time*1.9)+.025*travel
    if(hair)hair.rotation.x=.012*Math.sin(time*2.1)+.027*travel
  }
}
