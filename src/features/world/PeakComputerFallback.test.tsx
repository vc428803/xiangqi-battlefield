import {afterEach,expect,it,vi} from 'vitest'
import {cleanup,fireEvent,render,screen} from '@testing-library/react'
import type {PeakStatus} from '../../lib/supabase/account'
import {PeakPool} from './PeakPool'
import {usePeakRegistration} from './usePeakRegistration'

vi.mock('./usePeakRegistration',()=>({usePeakRegistration:vi.fn()}))

afterEach(()=>{
 cleanup()
 sessionStorage.clear()
 vi.resetAllMocks()
})

function showStatus(changes:Partial<PeakStatus>={},error=false){
 const data:PeakStatus={enabled:true,serverTime:new Date().toISOString(),nextDraw:new Date(Date.now()+120_000).toISOString(),
  used:0,personal:0,personalLimit:0,participants:2,matchId:null,status:'waiting',...changes}
 const submit=vi.fn()
 vi.mocked(usePeakRegistration).mockReturnValue({data,offset:0,busy:false,error,refresh:vi.fn(),submit})
 return {data,submit}
}

it('opens practice once when a later snapshot confirms a lone entrant, and stays on the mountain after returning',()=>{
 const {data}=showStatus()
 const onComputerMatch=vi.fn()
 const mountain=<PeakPool mountainId="east" ready playerId="one" onComputerMatch={onComputerMatch}/>
 const view=render(mountain)
 expect(onComputerMatch).not.toHaveBeenCalled()

 const {submit}=showStatus({...data,participants:1})
 view.rerender(<PeakPool mountainId="east" ready playerId="one" onComputerMatch={onComputerMatch}/>)
 expect(onComputerMatch).toHaveBeenCalledTimes(1)
 expect(submit).not.toHaveBeenCalled()

 view.unmount()
 render(mountain)
 expect(onComputerMatch).toHaveBeenCalledTimes(1)
 expect(screen.getByRole('button',{name:'取消報名'})).toBeEnabled()
 expect(screen.getByRole('button',{name:'先下電腦局'})).toBeEnabled()
})

it('offers manual practice while waiting or after a draw loss without changing registration',()=>{
 const {data,submit}=showStatus()
 const onComputerMatch=vi.fn()
 const view=render(<PeakPool mountainId="east" ready playerId="one" onComputerMatch={onComputerMatch}/>)
 fireEvent.click(screen.getByRole('button',{name:'先下電腦局'}))
 expect(onComputerMatch).toHaveBeenCalledTimes(1)
 expect(submit).not.toHaveBeenCalled()
 expect(screen.getByText('保留真人報名')).toBeVisible()

 showStatus({...data,participants:1})
 view.rerender(<PeakPool mountainId="east" ready playerId="one" onComputerMatch={onComputerMatch}/>)
 expect(onComputerMatch).toHaveBeenCalledTimes(1)

 const lost=showStatus({...data,status:'lost',participants:0})
 view.rerender(<PeakPool mountainId="east" ready playerId="one" onComputerMatch={onComputerMatch}/>)
 expect(screen.getByText('本輪未入選')).toBeVisible()
 fireEvent.click(screen.getByRole('button',{name:'先下電腦局'}))
 expect(onComputerMatch).toHaveBeenCalledTimes(2)
 expect(lost.submit).not.toHaveBeenCalled()
})

it('does not consume the next draw’s automatic offer when playing while the last draw is pending',()=>{
 const {data}=showStatus({participants:1,awaitingWorker:true})
 const onComputerMatch=vi.fn()
 const mountain=<PeakPool mountainId="east" ready playerId="one" onComputerMatch={onComputerMatch}/>
 const view=render(mountain)
 expect(onComputerMatch).not.toHaveBeenCalled()
 fireEvent.click(screen.getByRole('button',{name:'先下電腦局'}))
 expect(onComputerMatch).toHaveBeenCalledTimes(1)

 view.unmount()
 showStatus({...data,awaitingWorker:false})
 render(mountain)
 expect(onComputerMatch).toHaveBeenCalledTimes(2)
})

it('requires a confirmed snapshot before opening practice and tracks offers per player and draw',()=>{
 const {data}=showStatus({participants:1},true)
 const onComputerMatch=vi.fn()
 const view=render(<PeakPool mountainId="east" ready playerId="one" onComputerMatch={onComputerMatch}/>)
 expect(onComputerMatch).not.toHaveBeenCalled()
 expect(screen.getByRole('button',{name:'先下電腦局'})).toBeEnabled()

 showStatus(data)
 view.rerender(<PeakPool mountainId="east" ready playerId="one" onComputerMatch={onComputerMatch}/>)
 expect(onComputerMatch).toHaveBeenCalledTimes(1)
 view.unmount()
 showStatus({...data,participants:2})
 const other=render(<PeakPool mountainId="east" ready playerId="two" onComputerMatch={onComputerMatch}/>)
 expect(onComputerMatch).toHaveBeenCalledTimes(1)
 showStatus(data)
 other.rerender(<PeakPool mountainId="east" ready playerId="two" onComputerMatch={onComputerMatch}/>)
 expect(onComputerMatch).toHaveBeenCalledTimes(2)

 other.unmount()
 showStatus({...data,nextDraw:new Date(Date.parse(data.nextDraw)+120_000).toISOString()})
 render(<PeakPool mountainId="east" ready playerId="one" onComputerMatch={onComputerMatch}/>)
 expect(onComputerMatch).toHaveBeenCalledTimes(3)
})

it.each(['failed initial read','rejected signup','temporarily closed registration'])(
 'lets a signed-in player choose a computer game after %s without retrying the signup',condition=>{
  const closed=condition==='temporarily closed registration'
  const {data,submit}=showStatus({status:'idle',participants:0,enabled:!closed},!closed)
  if(condition==='failed initial read'){
   vi.mocked(usePeakRegistration).mockReturnValue({data:null,offset:0,busy:false,error:true,refresh:vi.fn(),submit})
  }
  const onComputerMatch=vi.fn()
  render(<PeakPool mountainId="east" ready playerId="one" onComputerMatch={onComputerMatch}/>)
  expect(onComputerMatch).not.toHaveBeenCalled()
  expect(screen.queryByText('保留真人報名')).not.toBeInTheDocument()
  if(!closed)expect(screen.getByRole('alert')).toHaveTextContent('報名或狀態未確認')
  fireEvent.click(screen.getByRole('button',{name:'先下電腦局'}))
  expect(onComputerMatch).toHaveBeenCalledTimes(1)
  expect(submit).not.toHaveBeenCalled()
  expect(data.status).toBe('idle')
 },
)
