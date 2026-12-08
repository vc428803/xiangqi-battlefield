import {MathUtils} from 'three'

export const drawDuration=4.2
export const drawLift=2.05
export const drawLanded=3.26

export function drawPhase(time:number){
 if(time<.55)return 'ready'
 if(time<drawLift)return 'shake'
 if(time<drawLanded)return 'airborne'
 return 'seal'
}

export const drawEase=(time:number,start:number,end:number)=>MathUtils.smoothstep(time,start,end)

export function cupShake(time:number){
 return drawEase(time,.42,.78)*(1-drawEase(time,1.74,drawLift))*Math.sin(time*22)
}
