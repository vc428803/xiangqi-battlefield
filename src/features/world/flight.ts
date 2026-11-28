import {Vector3} from 'three'
export function flightFrom(camera:Vector3,target:Vector3,end:Vector3,distance:number,start:number){
 return {from:camera.clone(),look:target.clone(),end:end.clone(),to:end.clone().add(new Vector3(-.09,.86,.58).normalize().multiplyScalar(distance)),start}
}
export function fly(f:ReturnType<typeof flightFrom>,time:number,camera:Vector3,target:Vector3){
 const t=Math.max(0,Math.min(1,(time-f.start)/1150)),s=t*t*(3-2*t)
 camera.lerpVectors(f.from,f.to,s);camera.y+=Math.sin(t*Math.PI)*2.2
 target.lerpVectors(f.look,f.end,s)
 return t===1
}
