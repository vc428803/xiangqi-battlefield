import type {ComputerMove} from '../../game/online/chessAi'

export interface ComputerRewardReceipt{
 matchId:string
 moves:readonly ComputerMove[]
}

// Keep a separate key per match so another tab finishing its game cannot overwrite this one.
const scope=(playerId:string)=>'dao:computer-reward:'+encodeURIComponent(playerId)+':'
const fallback=new Map<string,readonly ComputerMove[]>()

export function rememberComputerReward(playerId:string,{matchId,moves}:ComputerRewardReceipt){
 const key=scope(playerId)+matchId
 try{localStorage.setItem(key,JSON.stringify(moves))}
 catch{fallback.set(key,moves)}
}

export function forgetComputerReward(playerId:string,matchId:string){
 const key=scope(playerId)+matchId
 fallback.delete(key)
 try{localStorage.removeItem(key)}catch{/* Storage can be unavailable. */}
}

export function pendingComputerRewards(playerId:string):ComputerRewardReceipt[]{
 const prefix=scope(playerId)
 const receipts=new Map<string,readonly ComputerMove[]>()
 for(const [key,moves] of fallback){
  if(key.startsWith(prefix))receipts.set(key.slice(prefix.length),moves)
 }
 try{
  for(let index=0;index<localStorage.length;index++){
   const key=localStorage.key(index)
   if(!key?.startsWith(prefix))continue
   const proof=localStorage.getItem(key)
   if(!proof||proof.length>24_576)continue
   try{
    const moves=JSON.parse(proof) as unknown
    // Local storage contains a retry payload. The server still validates every move.
    if(Array.isArray(moves)&&moves.length)receipts.set(key.slice(prefix.length),moves as ComputerMove[])
   }catch{/* Skip a damaged entry while recovering the rest. */}
  }
 }catch{/* The in-memory fallback still works across routes. */}
 return Array.from(receipts,([matchId,moves])=>({matchId,moves}))
}
