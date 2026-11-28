export const sector=(yaw:number,count:4|8,previous?:number)=>{
  const step=2*Math.PI/count
  if(previous!==undefined){
    const delta=Math.atan2(Math.sin(yaw-previous*step),Math.cos(yaw-previous*step))
    if(Math.abs(delta)<step*.54)return previous
  }
  return ((Math.round(yaw/step)%count)+count)%count
}
