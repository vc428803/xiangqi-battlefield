import {useCallback,useEffect,useState} from 'react'
import {arenaAccessToken} from '../../lib/supabase/account'
import {confirmBalance,nextWalletRead,settledWallet} from '../profile/walletUpdates'
import {forgetComputerReward,pendingComputerRewards,type ComputerRewardReceipt} from './computerRewardReceipts'

const failureMessage={
 disabled:'此環境尚未啟用電腦首勝獎勵。',
 failed:'靈石獎勵尚未確認。',
 unverified:'伺服器未能驗證此局勝利，未發放靈石。',
} as const
type Result={kind:'confirmed';amount:0|1;balance:string}|{kind:keyof typeof failureMessage}

export function ComputerReward({playerId,matchId,moves,visible=true,onSettled}:ComputerRewardReceipt&{
 playerId:string;visible?:boolean;onSettled?:(result:Result)=>void
}){
 const [attempt,setAttempt]=useState(0)
 const [receipt,setReceipt]=useState<{attempt:number;playerId:string;matchId:string;result:Result}>()
 const retry=useCallback(()=>setAttempt(value=>value+1),[])
 useEffect(()=>{
  const controller=new AbortController()
  const {signal}=controller
  const sequence=nextWalletRead()
  const save=(result:Result)=>{
   if(signal.aborted)return
   setReceipt({attempt,playerId,matchId,result})
   if(result.kind==='confirmed'||result.kind==='unverified'){
    forgetComputerReward(playerId,matchId)
    onSettled?.(result)
   }
  }
  async function claim(){
   if(!navigator.onLine)throw Error('Browser offline')
   const token=await arenaAccessToken(playerId)
   signal.throwIfAborted()
   if(!token)throw Error('Current player session unavailable')
   const response=await fetch('/pvp/computer-stones',{
    method:'POST',headers:{Authorization:'Bearer '+token,'Content-Type':'application/json'},
    body:JSON.stringify({matchId,moves}),signal:AbortSignal.any([signal,AbortSignal.timeout(15_000)]),cache:'no-store',
   })
   const json=response.headers.get('Content-Type')?.includes('application/json')
   if(response.status===404||response.status===405||(response.ok&&!json)){
    save({kind:'disabled'})
    return
   }
   if(!json)throw Error('Reward response unavailable')
   const value=await response.json() as {code?:unknown;amount?:unknown;balance?:unknown}
   if(response.status===503&&value.code==='COMPUTER_STONES_NOT_ENABLED'){
    save({kind:'disabled'})
    return
   }
   if((response.status===422&&value.code==='COMPUTER_VICTORY_NOT_VERIFIED')||
      (response.status===400&&value.code==='INVALID_COMPUTER_REPLAY')){
    save({kind:'unverified'})
    return
   }
   const {amount,balance}=value
   if(!response.ok||(amount!==0&&amount!==1)||typeof balance!=='string'||!/^\d+$/.test(balance))throw Error('Reward could not be confirmed')
   if(signal.aborted)return
   confirmBalance(playerId,sequence,balance)
   if(amount)settledWallet(playerId,matchId)
   save({kind:'confirmed',amount,balance})
  }
  void claim().catch(()=>save({kind:'failed'}))
  return ()=>controller.abort()
 },[playerId,matchId,moves,attempt,onSettled])

 const result=receipt?.attempt===attempt&&receipt.playerId===playerId&&receipt.matchId===matchId?receipt.result:undefined
 useEffect(()=>{
  if(result?.kind!=='failed')return
  const retryOnce=attempt===0&&navigator.onLine?window.setTimeout(retry,3_000):undefined
  window.addEventListener('online',retry)
  return ()=>{
   window.clearTimeout(retryOnce)
   window.removeEventListener('online',retry)
  }
 },[attempt,result,retry])

 if(!visible)return null
 return <RewardStatus result={result} retry={retry}/>
}

function RewardStatus({result,retry}:{result?:Result;retry?:()=>void}){
 const message=!result?'正在確認電腦首勝獎勵…':result.kind==='confirmed'?
  (result.amount?'電腦首勝獲得 1 顆靈石。':'今日電腦首勝獎勵已領取。')+` 目前持有 ${result.balance} 顆。`:
  failureMessage[result.kind]
 return <p className="solo-practice-queue" role="status">
  {message} {result?.kind==='failed'&&retry&&<button type="button" onClick={retry}>重試結算</button>}
 </p>
}

export function PendingComputerRewards({playerId,visible=false}:{playerId:string;visible?:boolean}){
 // Retry one at a time so a reconnect cannot burst replays against the server.
 const [queue,setQueue]=useState(()=>pendingComputerRewards(playerId))
 const [last,setLast]=useState<Result>()
 const completed=useCallback((result:Result)=>{
  setLast(result)
  setQueue(current=>current.slice(1))
 },[])
 const pending=queue[0]
 if(pending)return <ComputerReward key={pending.matchId} playerId={playerId} {...pending} visible={visible} onSettled={completed}/>
 return visible&&last?<RewardStatus result={last}/>:null
}
