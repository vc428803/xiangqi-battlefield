// Fit the outer bases and the heads of the back rank inside the perspective frustum.
export function boardDistance(aspect:number,fov:number,elevation:number){
 const sin=Math.sin(elevation),cos=Math.cos(elevation)
 const slope=Math.tan(fov*Math.PI/360)*.94
 let distance=0
 for(const z of [-4.98,4.98])for(const y of [-.45,.85]){
  const depth=z*cos+y*sin
  distance=Math.max(distance,depth+4.5/(aspect*slope),depth+Math.abs(y*cos-z*sin)/slope)
 }
 return distance
}
