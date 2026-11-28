import {it,expect,vi} from 'vitest'
import {render,fireEvent,screen,within} from '@testing-library/react'
import App from '../../App'
import {freshMatch,deploy,submit,finish} from '../commands/round'
import {useGameStore} from '../../store/gameStore'

vi.mock('@react-three/fiber',async original=>({...await original<typeof import('@react-three/fiber')>(),Canvas:()=>null}))

it('keeps the same terminal snapshot through map and gallery, and resets the whole match',()=>{
  // jsdom exposes the dialog element without its native modal methods.
  HTMLDialogElement.prototype.showModal=function(){this.open=true}
  HTMLDialogElement.prototype.close=function(){this.open=false}
  const m=freshMatch()
  const start={...m,strategy:{...m.strategy,score:{red:14,black:0}}}
  const final=finish(submit(submit(deploy(start,'red-CANNON-1',{column:1,row:5}),'red'),'black'))
  useGameStore.setState({match:final,animationStart:123})
  render(<App/>)
  expect(screen.getByRole('heading',{name:'紅方勝利'})).toBeVisible()
  fireEvent.click(screen.getByText('檢視最終戰場'))
  fireEvent.change(screen.getByRole('combobox',{name:'地圖'}),{target:{value:'classic'}})
  fireEvent.click(screen.getByText('使用傳統棋子'))
  fireEvent.click(screen.getByText('兵種展示'))
  fireEvent.click(screen.getByText('返回棋盤'))
  expect(useGameStore.getState().match).toBe(final)
  expect(screen.queryByText('下一回合')).toBeNull()
  fireEvent.click(screen.getByText('對局結算'))
  fireEvent.click(within(screen.getByRole('dialog')).getByText('開始新對局'))
  useGameStore.getState().complete(123)
  expect(useGameStore.getState().match).toEqual(freshMatch())
  expect(useGameStore.getState()).toMatchObject({animationStart:0,handoff:false,mode:'MOVE',selectedUnitId:null})
})
