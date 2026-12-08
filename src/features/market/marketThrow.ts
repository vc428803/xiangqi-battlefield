import {Euler,MathUtils,Quaternion,Vector3} from 'three'

export const paperLimit=24
export const traderPosition:[number,number,number]=[-.57,0,-.48]
export const blueBasket:[number,number,number]=[1.42,0,.53]
export const redBasket:[number,number,number]=[-2.08,0,.62]
export const throwLength=1.38
export const release=.43
export const impact=.97

const poses=[
 [0,[.37,1.16,.13],[.32,.99,.26]],
 [.23,[.39,1.37,.13],[.27,1.62,.24]],
 [release,[.47,1.42,.22],[.70,1.48,.35]],
 [.68,[.45,1.32,.19],[.59,1.20,.42]],
 [throwLength,[.37,1.16,.13],[.32,.99,.26]],
] as const
const rotation=new Euler()

export function armPose(time:number,elbow:Vector3,hand:Vector3){
 let index=1
 while(index<poses.length-1&&time>poses[index]![0])index++
 const [start,e0,h0]=poses[index-1]!,[end,e1,h1]=poses[index]!
 const t=MathUtils.smoothstep(time,start,end)
 elbow.set(MathUtils.lerp(e0[0],e1[0],t),MathUtils.lerp(e0[1],e1[1],t),MathUtils.lerp(e0[2],e1[2],t))
 hand.set(MathUtils.lerp(h0[0],h1[0],t),MathUtils.lerp(h0[1],h1[1],t),MathUtils.lerp(h0[2],h1[2],t))
}

// Stable slots survive refresh and use the same destination for flight and pile.
export function paperSlot(seq:number,position:Vector3,orientation:Quaternion){
 const slot=(seq-1)%paperLimit
 const col=slot%4,row=Math.floor(slot/4)%3,layer=Math.floor(slot/12)
 position.set(blueBasket[0]+(col-1.5)*.30+((seq*13)%7-3)*.009,
  .141+layer*.041+(slot%4)*.004,blueBasket[2]+(row-1)*.24+((seq*17)%7-3)*.009)
 orientation.setFromEuler(rotation.set(0,(seq*37%113-56)*Math.PI/180,0))
}

const traderOrigin=new Vector3(...traderPosition)
const start=traderOrigin.clone().add(new Vector3(.745,1.525,.395))
const goal=new Vector3()
const settledRotation=new Quaternion()

export function paperFlight(seq:number,time:number,hand:Vector3,position:Vector3,orientation:Quaternion){
 if(time<release){
  position.copy(hand).add(traderOrigin).addScalar(.045)
  orientation.setFromEuler(rotation.set(.18,.3,-.26))
  return 'held'
 }
 paperSlot(seq,goal,settledRotation)
 if(time<impact){
  const t=(time-release)/(impact-release)
  position.lerpVectors(start,goal,t)
  position.y+=2.1*t*(1-t)
  orientation.setFromEuler(rotation.set(Math.sin(t*Math.PI)*.68,t*3.5,-t*.65))
  return 'airborne'
 }
 position.copy(goal)
 const bounce=MathUtils.clamp((time-impact)/.15,0,1)
 position.y+=Math.sin(bounce*Math.PI)*.075
 orientation.copy(settledRotation)
 return 'landed'
}

export function pendingPapers(shown:number,confirmed:number){
 const start=Math.max(shown,confirmed-paperLimit)
 return {start,next:start<confirmed?start+1:null}
}
