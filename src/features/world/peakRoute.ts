export const worldPeakRoute=/^#world\/([a-zA-Z0-9_-]{1,100})$/
export const worldPeakHref=(id:string)=>'#world/'+id
export const peakComputerRoute=/^#battle\/computer\/([a-zA-Z0-9_-]{1,100})$/
export const peakComputerHref=(id:string)=>'#battle/computer/'+id

const returnKey='dao:peak-after-login'

// Store a public map location only; the new session still reads its own registration.
export function rememberPeakReturn(hash:string){
 try{
  if(worldPeakRoute.test(hash))sessionStorage.setItem(returnKey,hash)
  else sessionStorage.removeItem(returnKey)
 }catch{/* A storage restriction should never prevent login. */}
}

export function takePeakReturn(){
 try{
  const saved=sessionStorage.getItem(returnKey)
  sessionStorage.removeItem(returnKey)
  return saved&&worldPeakRoute.test(saved)?saved:null
 }catch{return null}
}
