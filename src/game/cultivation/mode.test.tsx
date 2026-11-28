import {expect,it,vi} from 'vitest'
import {render,screen,fireEvent} from '@testing-library/react'
import App from '../../App'
import {useGameStore} from '../../store/gameStore'
import {freshMatch,deployFormation,submit,finish} from '../commands/round'
vi.mock('@react-three/fiber',async original=>({...await original<typeof import('@react-three/fiber')>(),Canvas:()=>null}))

it('keeps an active formation through visual switches and confirms a rules change before restarting',()=>{
  const m=freshMatch('CULTIVATION')
  m.pieces=m.pieces.map(p=>p.id==='red-CANNON-7'?{...p,position:{column:5,row:7}}:
    p.id==='red-SOLDIER-2'?{...p,position:{column:3,row:5}}:p)
  const active=finish(submit(submit(deployFormation(m,'red-ADVISOR-3',{column:3,row:7}),'red'),'black'))
  expect(active.formations[0]?.status).toBe('ACTIVE')
  useGameStore.setState({match:active})
  render(<App/>)
  fireEvent.change(screen.getByLabelText('地圖'),{target:{value:'classic'}})
  for(const title of ['使用傳統棋子','兵種展示','返回棋盤']) fireEvent.click(screen.getByText(title))
  expect(useGameStore.getState().match).toBe(active)
  const confirm=vi.spyOn(window,'confirm').mockReturnValueOnce(false).mockReturnValueOnce(true)
  const change=()=>fireEvent.change(screen.getByLabelText('對局規則'),{target:{value:'CLASSIC_WAR'}})
  change()
  expect(useGameStore.getState().match).toBe(active)
  change()
  expect(useGameStore.getState().match).toEqual(freshMatch())
  confirm.mockRestore()
})
