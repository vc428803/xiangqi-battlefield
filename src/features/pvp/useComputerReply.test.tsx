import {act,cleanup,renderHook} from '@testing-library/react'
import {useState} from 'react'
import {afterEach,beforeEach,expect,it,vi} from 'vitest'
import type {ComputerTurnRequest,ComputerTurnResponse} from '../../game/online/chessAi'
import {advanceChess,startChess,type ChessTurn} from '../../game/online/xiangqi'
import {useComputerReply} from './useComputerReply'

class TestWorker {
 static instances:TestWorker[]=[]
 onmessage:((event:MessageEvent<ComputerTurnResponse>)=>void)|null=null
 postMessage=vi.fn<(request:ComputerTurnRequest)=>void>()
 terminate=vi.fn()

 constructor(){TestWorker.instances.push(this)}

 reply(actionSequence:number){
  this.onmessage?.(new MessageEvent('message',{data:{actionSequence,move:replyMove}}))
 }
}

const replyMove={kind:'MOVE',pieceId:'black-SOLDIER-0',to:{column:0,row:4}} as const

function opening(column=0){
 return advanceChess(startChess(0),'red',{kind:'MOVE',pieceId:`red-SOLDIER-${column}`,to:{column,row:5}},0)
}

function renderComputerGame(initial:ChessTurn){
 return renderHook(()=>{
  const [turn,setTurn]=useState(initial)
  return {...useComputerReply(turn,setTurn),turn,setTurn}
 })
}

beforeEach(()=>{
 TestWorker.instances.length=0
 vi.stubGlobal('Worker',TestWorker)
 vi.useFakeTimers({toFake:['setTimeout','clearTimeout','performance']})
})

afterEach(()=>{cleanup();vi.useRealTimers();vi.unstubAllGlobals()})

it('ignores mismatched move numbers and plays the matching reply',async()=>{
 const initial=opening()
 const {result}=renderComputerGame(initial)
 const worker=TestWorker.instances[0]!
 expect(worker.postMessage).toHaveBeenCalledExactlyOnceWith({turn:initial})
 act(()=>worker.reply(initial.actionSequence+1))
 await act(()=>vi.advanceTimersByTimeAsync(750))
 expect(result.current.turn).toBe(initial)
 act(()=>worker.reply(initial.actionSequence))
 await act(()=>vi.advanceTimersByTimeAsync(0))
 expect(result.current.turn).toMatchObject({side:'red',actionSequence:2,lastMove:{id:replyMove.pieceId,to:replyMove.to}})
 expect(worker.terminate).toHaveBeenCalled()
 expect(TestWorker.instances).toHaveLength(1)
})

it('discards already scheduled and late replies after restarting at the same move number',async()=>{
 const previous=opening()
 const {result}=renderComputerGame(previous)
 const oldWorker=TestWorker.instances[0]!
 act(()=>oldWorker.reply(previous.actionSequence))
 await act(()=>vi.advanceTimersByTimeAsync(719))
 expect(result.current.turn).toBe(previous)

 const restarted=opening(2)
 expect(restarted.actionSequence).toBe(previous.actionSequence)
 act(()=>result.current.setTurn(restarted))
 expect(oldWorker.terminate).toHaveBeenCalled()
 const newWorker=TestWorker.instances[1]!
 expect(newWorker.postMessage).toHaveBeenCalledExactlyOnceWith({turn:restarted})
 act(()=>oldWorker.reply(previous.actionSequence))
 await act(()=>vi.advanceTimersByTimeAsync(720))
 expect(result.current.turn).toBe(restarted)

 act(()=>newWorker.reply(restarted.actionSequence))
 await act(()=>vi.advanceTimersByTimeAsync(0))
 expect(result.current.turn).toMatchObject({side:'red',actionSequence:2,lastMove:{id:replyMove.pieceId}})
})

it('removes a pending reply when leaving the computer board',async()=>{
 const initial=opening()
 const setTurn=vi.fn()
 const {unmount}=renderHook(()=>useComputerReply(initial,setTurn))
 const worker=TestWorker.instances[0]!
 act(()=>worker.reply(initial.actionSequence))
 unmount()
 expect(worker.terminate).toHaveBeenCalled()
 act(()=>worker.reply(initial.actionSequence))
 await act(()=>vi.advanceTimersByTimeAsync(8_000))
 expect(setTurn).not.toHaveBeenCalled()
})

it('ignores a reply queued after timeout and computes the same turn again on retry',async()=>{
 const initial=opening()
 const {result}=renderComputerGame(initial)
 const failedWorker=TestWorker.instances[0]!
 await act(()=>vi.advanceTimersByTimeAsync(8_000))
 expect(failedWorker.terminate).toHaveBeenCalled()
 expect(result.current).toMatchObject({failed:true,turn:initial})

 act(()=>failedWorker.reply(initial.actionSequence))
 await act(()=>vi.advanceTimersByTimeAsync(720))
 expect(result.current).toMatchObject({failed:true,turn:initial})

 act(()=>result.current.retry())
 const retryWorker=TestWorker.instances[1]!
 expect(retryWorker.postMessage).toHaveBeenCalledExactlyOnceWith({turn:initial})
 expect(result.current.failed).toBe(false)
 act(()=>failedWorker.reply(initial.actionSequence))
 act(()=>retryWorker.reply(initial.actionSequence))
 await act(()=>vi.advanceTimersByTimeAsync(720))
 expect(result.current).toMatchObject({failed:false,turn:{side:'red',actionSequence:2}})
})
