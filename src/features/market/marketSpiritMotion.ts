import {
 CanvasTexture,Color,MathUtils,SRGBColorSpace,
 type Group,type InstancedMesh,type MeshBasicMaterial,type Object3D,type Quaternion,type Vector3,
} from 'three'
import {blueBasket,impact,paperFlight,release,throwLength} from './marketThrow'

const mint=new Color('#8aefd3'),amber=new Color('#ffce71')
export const spiritCount=14
export type ThrowPhase=ReturnType<typeof paperFlight>|'idle'

export function talismanTexture(){
 const canvas=document.createElement('canvas')
 canvas.width=128;canvas.height=112
 const paint=canvas.getContext('2d')!
 paint.fillStyle='#f3d68e'
 paint.fillRect(0,0,128,112)
 paint.strokeStyle='#a74a33'
 paint.lineWidth=2
 paint.strokeRect(8,8,112,96)
 paint.strokeRect(13,13,102,86)
 paint.strokeStyle='#983a2d'
 paint.lineWidth=5
 paint.lineJoin='bevel'
 const strokes=[
  [[33,23],[42,23],[40,43],[55,43],[50,52],[40,49],[39,70],[27,86]],
  [[26,35],[55,35]],
  [[72,25],[89,25],[83,38],[97,38],[97,52],[71,52],[71,72],[93,72],[91,82]],
  [[81,43],[81,90]],
 ]
 for(const stroke of strokes){
  paint.beginPath()
  stroke.forEach(([x,y],i)=>i?paint.lineTo(x!,y!):paint.moveTo(x!,y!))
  paint.stroke()
 }
 paint.fillStyle='#9c4334'
 paint.fillRect(85,76,24,21)
 paint.strokeStyle='#f5d9a4'
 paint.lineWidth=1.8
 paint.strokeRect(88,79,18,15)
 paint.beginPath()
 paint.moveTo(92,83);paint.lineTo(102,83);paint.lineTo(97,91);paint.lineTo(97,80)
 paint.stroke()
 const texture=new CanvasTexture(canvas)
 texture.colorSpace=SRGBColorSpace
 return texture
}

export interface SpiritRig {
 seal:Group
 sealInk:MeshBasicMaterial
 particles:InstancedMesh
 array:Group
 arrayInk:MeshBasicMaterial
}
export function moveSpirit(rig:SpiritRig,phase:ThrowPhase,seq:number,elapsed:number,hand:Vector3,paper:Vector3,pivot:Object3D,spin:Quaternion){
 const {seal,sealInk,particles,array,arrayInk}=rig
 seal.visible=phase==='held'
 const struck=phase==='landed'
 array.visible=struck
 particles.visible=phase!=='idle'
 if(phase==='idle')return
 if(seal.visible){
  const power=MathUtils.smoothstep(elapsed,0,release-.08)
  seal.position.copy(paper)
  seal.position.z-=.02
  seal.rotation.set(Math.PI/2,.2,elapsed*2)
  seal.scale.setScalar(.19+.15*power)
  sealInk.opacity=.16+.68*power
 }
 const after=MathUtils.clamp((elapsed-impact)/(throwLength-impact),0,1)
 if(struck){
  array.position.set(blueBasket[0],.435+after*.075,blueBasket[2])
  array.rotation.y=after*.42
  array.scale.setScalar(.6+after*.66)
  arrayInk.opacity=.88*(1-after)
 }
 for(let i=0;i<spiritCount;i++){
  const angle=i*Math.PI*2/spiritCount+elapsed*5
  const fraction=i/spiritCount
  let size
  if(phase==='held'){
   const radius=(.25-fraction*.1)*(1-.55*elapsed/release)
   pivot.position.copy(paper).addScalar(.008)
   pivot.position.x+=Math.cos(angle)*radius
   pivot.position.y+=Math.sin(angle)*radius
   size=.006+.013*MathUtils.smoothstep(elapsed,.04,.38)*(1-fraction*.6)
  }else if(struck){
   const radius=after*(.43+fraction*.38)
   pivot.position.set(paper.x+Math.cos(angle)*radius,.47+Math.sin(after*Math.PI)*(.16+fraction*.16),paper.z+Math.sin(angle)*radius)
   size=(.028-.013*fraction)*(1-after)
  }else{
   const sample=elapsed-i*.021
   paperFlight(seq,Math.max(release,sample),hand,pivot.position,spin)
   pivot.position.y+=.025+Math.sin(angle)*.019*fraction
   pivot.position.z+=Math.cos(angle)*.055*fraction
   size=sample<release?0:(.034-.023*fraction)
  }
  pivot.scale.setScalar(size)
  pivot.rotation.set(angle*.32,angle*.36,0)
  pivot.updateMatrix()
  particles.setMatrixAt(i,pivot.matrix)
  particles.setColorAt(i,struck||i%4===0?amber:mint)
 }
 particles.instanceMatrix.needsUpdate=true
 if(particles.instanceColor)particles.instanceColor.needsUpdate=true
}
