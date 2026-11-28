import { expect,it,vi } from 'vitest'
import { render,fireEvent,screen } from '@testing-library/react'
import {scoreObjectives} from './objectives'
import App from '../../App'
import { valleyProps,valley } from './map'
import { initialPieces } from '../pieces'
import { positions } from '../board'
import { useGameStore } from '../../store/gameStore'

vi.mock('@react-three/fiber',async original=>({
  ...await original<typeof import('@react-three/fiber')>(),Canvas:()=>null,
}))

it('rebuilds the same scenery and keeps props off initial intersections',()=>{
  const props=valleyProps()
  expect(props).toEqual(valleyProps())
  expect(valley.channel).toBeLessThan(1)
  for(const {position:p} of initialPieces) {
    expect(props.every(({at})=>Math.hypot(at[0]-(p.column-4),at[2]-(p.row-4.5))>.45)).toBe(true)
  }
})

it('preserves selection, army and grid through map, appearance and gallery controls',()=>{
  const army=structuredClone(initialPieces), grid=structuredClone(positions)
  const match=useGameStore.getState().match
  useGameStore.setState({match:{...match,strategy:scoreObjectives(match.strategy,[{...match.pieces[0]!,faction:'red',position:{column:1,row:5}}],1),nextAvailableRound:{'red-GENERAL-4':4},pieces:match.pieces.map(p=>p.id==='red-GENERAL-4'?{...p,hp:65}:p)}})
  useGameStore.getState().selectUnit('red-GENERAL-4')
  useGameStore.getState().plan('red-SOLDIER-0',{column:0,row:5})
  const planned=useGameStore.getState().match
  render(<App/>)
  const maps=screen.getByRole('combobox',{name:'地圖'})
  fireEvent.change(maps,{target:{value:'classic'}})
  fireEvent.click(screen.getByText('使用傳統棋子'))
  fireEvent.click(screen.getByText('兵種展示'))
  fireEvent.change(screen.getByLabelText('兵種'),{target:{value:'ELEPHANT'}})
  fireEvent.click(screen.getByText(/切換陣營/))
  expect(screen.getByLabelText('兵種')).toHaveValue('ELEPHANT')
  fireEvent.click(screen.getByText('返回棋盤'))
  expect(screen.getByText('使用立體兵種')).toBeVisible()
  fireEvent.change(screen.getByRole('combobox',{name:'地圖'}),{target:{value:'valley'}})
  expect(screen.getByText(/紅方 · 帥/)).toBeVisible()
  expect(positions).toHaveLength(90)
  expect(initialPieces).toHaveLength(32)
  expect(positions).toEqual(grid)
  expect(initialPieces).toEqual(army)
  expect(useGameStore.getState().match).toBe(planned)
  expect(planned.nextAvailableRound['red-GENERAL-4']).toBe(4)
  expect(planned.strategy.score.red).toBe(1)
  expect(planned.orders).toHaveLength(1)
  expect(screen.getByText(/HP 65\/150/)).toBeVisible()
  useGameStore.getState().restart()
  expect(useGameStore.getState().match.nextAvailableRound).toEqual({})
  expect(useGameStore.getState().match.strategy.score).toEqual({red:0,black:0})
  expect(useGameStore.getState().match.orders).toEqual([])
  expect(useGameStore.getState().match.pieces).toHaveLength(32)
  expect(useGameStore.getState().match.pieces.find(p=>p.id==='red-GENERAL-4')?.hp).toBe(150)
  useGameStore.getState().clearSelection()
})
