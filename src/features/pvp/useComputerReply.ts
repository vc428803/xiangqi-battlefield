import {useEffect,useState,type Dispatch,type SetStateAction} from 'react'
import type {ComputerTurnRequest,ComputerTurnResponse} from '../../game/online/chessAi'
import {advanceChess,type ChessTurn} from '../../game/online/xiangqi'

// Leave time for the player's move to animate before showing the reply.
const animationTime=720
const replyTimeout=8_000

export function useComputerReply(turn:ChessTurn|null,setTurn:Dispatch<SetStateAction<ChessTurn>>){
 const [attempt,retryAttempt]=useState(0),[failedTurn,setFailedTurn]=useState<ChessTurn|null>(null)
 useEffect(()=>{
  if(!turn||turn.side!=='black'||turn.match.result||turn.timeoutLoser)return
  let worker:Worker|undefined
  let replyTimer:ReturnType<typeof setTimeout>|undefined
  let active=true
  const started=performance.now()
  const fail=()=>{
   if(!active)return
   active=false
   clearTimeout(watchdog)
   clearTimeout(replyTimer)
   worker?.terminate()
   setFailedTurn(turn)
  }
  const watchdog=setTimeout(fail,replyTimeout)
  try{
   worker=new Worker(new URL('../../game/online/chessAi.worker.ts',import.meta.url),{type:'module'})
   worker.onmessage=({data}:MessageEvent<ComputerTurnResponse>)=>{
    if(!active||data.actionSequence!==turn.actionSequence)return
    try{
     const next=advanceChess(turn,'black',data.move??{kind:'RESIGN'},turn.turnStartedAt)
     clearTimeout(watchdog)
     replyTimer=setTimeout(()=>setTurn(current=>current===turn?next:current),
      Math.max(0,animationTime-(performance.now()-started)))
    }catch{fail()}
   }
   worker.onerror=fail
   worker.postMessage({turn} satisfies ComputerTurnRequest)
  }catch{queueMicrotask(fail)}
  return ()=>{
   active=false
   clearTimeout(watchdog)
   clearTimeout(replyTimer)
   worker?.terminate()
  }
 },[turn,setTurn,attempt])
 return {failed:!!turn&&failedTurn===turn,retry:()=>{
  setFailedTurn(null)
  retryAttempt(value=>value+1)
 }}
}
