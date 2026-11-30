// Signals carry a match ID only. Each tab reads amounts with its own authenticated session.
const seen=new Map<string,Set<string>>()
const local=new EventTarget()
const prefix='dao-stone-settlement:'
const balances=new Map<string,{value?:string;sequence:number;listeners:Set<()=>void>}>()
let sequence=0

export const nextWalletRead=()=>++sequence
export const confirmedBalance=(player:string)=>balances.get(player)?.value

export function observeBalance(player:string,listener:()=>void){
 const balance=balances.get(player)??{sequence:0,listeners:new Set<()=>void>()}
 balances.set(player,balance)
 balance.listeners.add(listener)
 return ()=>{
  balance.listeners.delete(listener)
  if(!balance.listeners.size)balances.delete(player)
 }
}

// Only authenticated HTTP responses enter this cache. A slower, older request
// cannot replace a more recent receipt or statement. Logout releases the view.
export function confirmBalance(player:string,read:number,value:string){
 const balance=balances.get(player)
 if(!balance||read<balance.sequence)return
 balance.sequence=read
 if(balance.value===value)return
 balance.value=value
 for(const listener of balance.listeners)listener()
}

function first(player:string,match:string){
 let matches=seen.get(player)
 if(!matches){
  if(seen.size>=8)seen.delete(seen.keys().next().value!)
  matches=new Set()
  seen.set(player,matches)
 }
 if(matches.has(match))return false
 if(matches.size>=64)matches.delete(matches.values().next().value!)
 matches.add(match)
 return true
}

export function settledWallet(player:string,match:string){
 if(!first(player,match))return
 local.dispatchEvent(new Event(prefix+player))
 if(typeof BroadcastChannel!=='undefined'){
  const channel=new BroadcastChannel(prefix+player)
  try{channel.postMessage(match)}finally{channel.close()}
 }
}

export function listenWallet(player:string,refresh:()=>void){
 const name=prefix+player
 local.addEventListener(name,refresh)
 const channel=typeof BroadcastChannel==='undefined'?null:new BroadcastChannel(name)
 if(channel)channel.onmessage=({data}:MessageEvent<unknown>)=>{
  if(typeof data==='string'&&data.length<=64&&first(player,data))
   local.dispatchEvent(new Event(name))
 }
 return ()=>{channel?.close();local.removeEventListener(name,refresh)}
}
