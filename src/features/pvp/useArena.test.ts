import {act,cleanup,renderHook,waitFor} from '@testing-library/react'
import {afterEach,expect,it,vi} from 'vitest'
import {useArena} from './useArena'
import {arenaAccessToken} from '../../lib/supabase/account'

vi.mock('../../lib/supabase/account',()=>({arenaAccessToken:vi.fn(()=>Promise.resolve('test-session'))}))
afterEach(()=>{cleanup();vi.unstubAllGlobals();vi.useRealTimers()})

it('backs off token-service failures, pauses retries offline, and reconnects once when online',async()=>{
 vi.useFakeTimers();vi.stubGlobal('isSecureContext',true)
 const online=vi.spyOn(navigator,'onLine','get').mockReturnValue(true)
 const random=vi.spyOn(Math,'random').mockReturnValue(0.5)
 const token=vi.mocked(arenaAccessToken)
 token.mockClear().mockRejectedValueOnce(Error('offline')).mockRejectedValueOnce(Error('offline'))
 const socket=new TestSocket()
 vi.stubGlobal('WebSocket',class {constructor(){return socket}})
 try{
  renderHook(()=>useArena('test-player'));await act(async()=>{})
  await act(async()=>vi.advanceTimersByTimeAsync(1000))
  expect(token).toHaveBeenCalledTimes(2)
  online.mockReturnValue(false)
  await act(async()=>vi.advanceTimersByTimeAsync(60000))
  expect(token).toHaveBeenCalledTimes(2)
  online.mockReturnValue(true)
  act(()=>{window.dispatchEvent(new Event('online'));window.dispatchEvent(new Event('online'))})
  await act(async()=>vi.advanceTimersByTimeAsync(4000))
  expect(token).toHaveBeenCalledTimes(3);expect(socket.onmessage).toBeDefined()
 }finally{online.mockRestore();random.mockRestore()}
})

class TestSocket {
 static OPEN=1
 readyState=1
 onopen?:()=>void
 onmessage?: (event:{data:string})=>void
 onclose?: (event:{code:number})=>void
 send=vi.fn()
 close=vi.fn()
 deliver(packet:object){act(()=>this.onmessage?.({data:JSON.stringify(packet)}))}
 snapshot(seq:number,phase='playing',code='test-room'){
  this.deliver({type:'snapshot',room:{code,side:'red',phase,serverTime:Date.now(),state:{actionSequence:seq}}})
 }
 change(seq:number){this.deliver({type:'change',seq,code:'test-room'})}
}

it('shows a continuing countdown only in an active room and clears presence when changing rooms',async()=>{
 const socket=new TestSocket()
 vi.stubGlobal('isSecureContext',true)
 vi.stubGlobal('WebSocket',class {constructor(){return socket}})
 const {result}=renderHook(()=>useArena('test-player'))
 await waitFor(()=>expect(socket.onmessage).toBeDefined())
 socket.onopen?.()
 expect(JSON.parse(String(socket.send.mock.calls[0]?.[0]))).toMatchObject({type:'auth',view:'board-v1'})
 socket.snapshot(2)
 socket.deliver({type:'player.disconnected'})
 expect(result.current.message).toBe('對手已離線，倒數持續中')
 socket.snapshot(3,'finished')
 expect(result.current.message).toBe('對手已離線')
 socket.deliver({type:'player.disconnected'})
 expect(result.current.message).toBe('對手已離線')
 socket.snapshot(0,'waiting','next-room')
 expect(result.current.message).toBe('')
})

it('coalesces changes while a snapshot is pending and catches up from the last applied sequence',async()=>{
 const socket=new TestSocket()
 vi.stubGlobal('isSecureContext',true)
 vi.stubGlobal('WebSocket',class {constructor(){return socket}})
 const {result}=renderHook(()=>useArena('test-player'))
 await waitFor(()=>expect(socket.onmessage).toBeDefined())
 socket.snapshot(0)
 socket.change(0)
 expect(socket.send).not.toHaveBeenCalled()
 for(const n of [1,1,2,3,3])socket.change(n)
 expect(socket.send.mock.calls).toEqual([[JSON.stringify({type:'sync',after:0})]])
 socket.snapshot(1)
 expect(socket.send.mock.calls[1]).toEqual([JSON.stringify({type:'sync',after:1})])
 socket.snapshot(3)
 socket.snapshot(2)
 socket.change(3)
 expect(result.current.room?.state?.actionSequence).toBe(3)
 expect(socket.send).toHaveBeenCalledTimes(2)
})

it('recovers a pending read on reconnect and accepts a change arriving before the auth snapshot',async()=>{
 vi.useFakeTimers()
 const sockets:TestSocket[]=[]
 vi.stubGlobal('isSecureContext',true)
 vi.stubGlobal('WebSocket',class extends TestSocket {constructor(){super();sockets.push(this)}})
 const {result}=renderHook(()=>useArena('test-player'))
 await act(async()=>{})
 const first=sockets[0]!
 first.change(3)
 expect(first.send).not.toHaveBeenCalled()
 first.snapshot(1)
 expect(first.send).toHaveBeenCalledTimes(1)
 act(()=>first.onclose?.({code:1006}))
 await act(async()=>vi.advanceTimersByTimeAsync(2000))
 const second=sockets[1]!
 second.snapshot(3)
 second.change(4)
 expect(second.send.mock.calls).toEqual([[JSON.stringify({type:'sync',after:3})]])
 second.snapshot(4)
 expect(result.current.room?.state?.actionSequence).toBe(4)
})
