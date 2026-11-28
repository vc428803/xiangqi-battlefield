import {Vector3} from 'three'

// Fit the eaves and terrace corners into the perspective frustum, including their depth.
export function realmCamera(aspect:number, fov:number) {
  const elevation=38*Math.PI/180, sin=Math.sin(elevation), cos=Math.cos(elevation)
  const target=new Vector3(0,.35,.85), tangent=Math.tan(fov*Math.PI/360)
  let distance=0
  for(const z of [-7,7]) for(const y of [0,z<0?2.7:1.8]) {
    const dz=z-target.z, dy=y-target.y, toward=cos*dz+sin*dy
    const up=cos*dy-sin*dz
    distance=Math.max(distance,toward+Math.abs(up)/(tangent*.89),toward+5.15/(tangent*aspect*.93))
  }
  return {target,position:target.clone().add(new Vector3(0,sin*distance,cos*distance))}
}
