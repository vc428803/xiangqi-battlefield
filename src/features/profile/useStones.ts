import {useCallback,useEffect,useRef,useState} from 'react'
import {arenaAccessToken} from '../../lib/supabase/account'
import {confirmBalance,listenWallet,nextWalletRead} from './walletUpdates'

export interface Wallet {balance:string}
interface WalletRead<T> {
 query:string
 playerId:string
 attempt:number
 value?:T
 error?:boolean
 disabled?:boolean
}

const balanceFreshMs=5_000

export function useStones<T extends Wallet>(playerId:string,query:string,refreshOnReturn=false){
 const [attempt,setAttempt]=useState(0)
 const [result,setResult]=useState<WalletRead<T>>()
 const pending=useRef(false)
 const lastRead=useRef(-Infinity)
 const retry=useCallback(()=>setAttempt(current=>current+1),[])

 useEffect(()=>{
  if(!refreshOnReturn)return
  const refresh=()=>{
   if(document.visibilityState!=='visible'||pending.current||Date.now()-lastRead.current<balanceFreshMs)return
   pending.current=true
   retry()
  }
  const stop=listenWallet(playerId,retry)
  window.addEventListener('focus',refresh)
  document.addEventListener('visibilitychange',refresh)
  return ()=>{
   stop()
   window.removeEventListener('focus',refresh)
   document.removeEventListener('visibilitychange',refresh)
  }
 },[refreshOnReturn,playerId,retry])

 useEffect(()=>{
  const controller=new AbortController()
  const {signal}=controller
  const readOrder=nextWalletRead()
  const scope={query,playerId,attempt}
  pending.current=true

  function save(outcome:Pick<WalletRead<T>,'value'|'disabled'|'error'>){
   if(!signal.aborted)setResult({...scope,...outcome})
  }
  async function read(){
   const token=await arenaAccessToken(playerId)
   if(!token||signal.aborted)throw Error()
   const response=await fetch('/pvp/stones'+query,{headers:{Authorization:'Bearer '+token},signal,cache:'no-store'})
   if(response.status===503){
    const failure=await response.json() as {code?:string}
    if(failure.code==='STONES_NOT_ENABLED'){
     save({disabled:true})
     return
    }
   }
   if(!response.ok)throw Error()
   const value=await response.json() as T
   if(!/^\d+$/.test(value.balance))throw Error()
   if(signal.aborted)return
   confirmBalance(playerId,readOrder,value.balance)
   save({value})
  }

  void read().catch(()=>save({error:true})).finally(()=>{
   if(signal.aborted)return
   lastRead.current=Date.now()
   pending.current=false
  })
  return ()=>controller.abort()
 },[query,attempt,playerId])

 // A previous response cannot render under a new player, page, or retry.
 const current=result?.playerId===playerId&&result.query===query&&result.attempt===attempt?result:undefined
 return {...current,retry}
}
