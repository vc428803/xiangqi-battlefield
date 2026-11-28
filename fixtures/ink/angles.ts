export const demo={start:-10000,id:''}
export const sector=(yaw:number,count:4|8,previous?:number)=>{
  const step=2*Math.PI/count
  if(previous!==undefined){
    const delta=Math.atan2(Math.sin(yaw-previous*step),Math.cos(yaw-previous*step))
    if(Math.abs(delta)<step*.54)return previous
  }
  return ((Math.round(yaw/step)%count)+count)%count
}
export function cuePhase(elapsed:number){
  if(elapsed<=0||elapsed>=6)return {travel:0,spell:0,hit:0,opacity:1}
  const t=elapsed
  const smooth=(x:number)=>{const u=Math.max(0,Math.min(1,x));return u*u*(3-2*u)}
  return {travel:smooth(t/.95)-smooth((t-4.85)/.95),
    spell:Math.sin(Math.PI*smooth((t-1)/1.65)),hit:Math.sin(Math.PI*smooth((t-2.7)/.38)),
    opacity:1-smooth((t-3.3)/.8)+smooth((t-4.35)/.65)}
}
