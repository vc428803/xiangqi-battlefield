import {cleanup,fireEvent,render,screen} from '@testing-library/react'
import {afterEach,beforeEach,expect,it,vi} from 'vitest'
import Arena from './Arena'
import {useArena} from './useArena'

vi.mock('./useArena')
vi.mock('./ChessBoardPlay',()=>({ChessBoardPlay:()=>null}))
vi.mock('../../lib/supabase/account',async()=>{
 const {createStore}=await import('zustand/vanilla')
 return {account:{store:createStore(()=>({id:'host',phase:'ready'}))}}
})

const code='2ea4bd8f5120da39'
const send=vi.fn()
const waiting={
 room:{code,side:'red' as const,phase:'waiting' as const,state:null,serverTime:0},
 status:'已連線',message:'',offset:0,log:[],send,act:vi.fn(),
}

beforeEach(()=>{send.mockClear();vi.mocked(useArena).mockReturnValue(waiting)})
afterEach(()=>{cleanup();vi.unstubAllGlobals()})

it('copies just the server-issued waiting room code and lets a friend paste it to join',async()=>{
 const writeText=vi.fn().mockResolvedValue(undefined)
 vi.stubGlobal('navigator',{clipboard:{writeText}})
 const host=render(<Arena/>)
 fireEvent.click(screen.getByRole('button',{name:'複製房號'}))
 expect(await screen.findByText('已複製房號')).toBeVisible()
 expect(writeText).toHaveBeenCalledExactlyOnceWith(code)
 expect(send).not.toHaveBeenCalled()
 host.unmount()

 vi.mocked(useArena).mockReturnValue({...waiting,room:null})
 render(<Arena/>)
 const join=screen.getByRole('button',{name:'加入房間'})
 expect(join).toBeDisabled()
 fireEvent.change(screen.getByLabelText('房號'),{target:{value:' '+code.toUpperCase()+'\n'}})
 fireEvent.click(join)
 expect(send).toHaveBeenCalledExactlyOnceWith({type:'join',code})
})

it.each([
 ['unavailable',undefined],
 ['denied',{writeText:()=>Promise.reject(new DOMException('Denied','NotAllowedError'))}],
])('selects the full code for manual copying when clipboard access is %s',async(_reason,clipboard)=>{
 vi.stubGlobal('navigator',{clipboard})
 render(<Arena/>)
 fireEvent.click(screen.getByRole('button',{name:'複製房號'}))
 expect(await screen.findByText('請手動複製已選取的房號')).toBeVisible()
 const field=screen.getByRole<HTMLInputElement>('textbox',{name:'房號'})
 expect(field).toHaveFocus()
 expect(field).toHaveAttribute('readonly')
 expect(field.value.slice(field.selectionStart!,field.selectionEnd!)).toBe(code)
 expect(screen.queryByText('已複製房號')).toBeNull()
})

it('offers invites only for a private room with a vacant seat',()=>{
 const view=render(<Arena matchId="peak-match"/>)
 expect(screen.queryByRole('button',{name:'複製房號'})).toBeNull()
 vi.mocked(useArena).mockReturnValue({...waiting,room:{...waiting.room,phase:'finished'}})
 view.rerender(<Arena/>)
 expect(screen.queryByRole('button',{name:'複製房號'})).toBeNull()
})
