/** A newly received turn can start after the last display tick. */
export function remainingTurnSeconds(start:number,deadline:number,serverNow:number){
 return Math.max(0,Math.ceil((deadline-Math.max(start,serverNow))/1000))
}
