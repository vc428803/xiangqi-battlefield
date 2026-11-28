import {expect,it,vi} from 'vitest'
import {fireEvent,render,screen} from '@testing-library/react'
import App from '../../App'
import {freshMatch,deployFormation,submit,finish} from '../commands/round'
import {useGameStore} from '../../store/gameStore'
import {positions,toWorld} from '../board'
import {bridgeWorldX} from '../terrain/strategy'
import {initialPieces} from '../pieces'
import {presets,realmVisible,bridgeLift} from './quality'
import {island} from './Island'

vi.mock('@react-three/fiber',async original=>({...await original<typeof import('@react-three/fiber')>(),Canvas:()=>null}))

it('routes only cultivation Battlefield to the floating island',()=>{
  expect(realmVisible('CLASSIC_WAR',true)).toBe(false)
  expect(realmVisible('CLASSIC_WAR',false)).toBe(false)
  expect(realmVisible('CULTIVATION',false)).toBe(false)
  expect(realmVisible('CULTIVATION',true)).toBe(true)
})
it('anchors arched decks to the two legal channels and keeps intersections level',()=>{
  expect(positions).toHaveLength(90)
  expect(bridgeWorldX).toEqual([1,7].map(column=>toWorld({column,row:4})[0]))
  for(const x of bridgeWorldX){expect(bridgeLift(x,0)).toBeGreaterThan(0);expect(bridgeLift(x,.5)).toBe(0)}
  expect(bridgeLift(0,0)).toBe(0)
  const m=freshMatch('CULTIVATION')
  expect(m.pieces.map(p=>p.position)).toEqual(initialPieces.map(p=>p.position))
})
it('rebuilds deterministic cliff geometry at each detail level',()=>{
  for(const q of Object.values(presets)){
    const a=island(q.cliffs),b=island(q.cliffs)
    expect(a.getAttribute('position').array).toEqual(b.getAttribute('position').array)
    a.dispose();b.dispose()
  }
})
it('retains health, formation, scores and cooldown through all graphics controls',()=>{
  const m=freshMatch('CULTIVATION')
  m.pieces=m.pieces.map(p=>p.id==='red-CANNON-7'?{...p,position:{column:5,row:7}}:
    p.id==='red-SOLDIER-2'?{...p,hp:46,position:{column:3,row:5}}:p)
  const active=finish(submit(submit(deployFormation(m,'red-ADVISOR-3',{column:3,row:7}),'red'),'black'))
  expect(active.formations[0]?.status).toBe('ACTIVE')
  useGameStore.setState({match:active})
  render(<App/>)
  for(const value of ['low','high','standard'])fireEvent.change(screen.getByLabelText('畫質'),{target:{value}})
  fireEvent.change(screen.getByLabelText('地圖'),{target:{value:'classic'}})
  expect(screen.queryByLabelText('畫質')).toBeNull()
  fireEvent.click(screen.getByText('兵種展示'));fireEvent.click(screen.getByText('七職業並列'));fireEvent.click(screen.getByText('返回棋盤'))
  expect(useGameStore.getState().match).toBe(active)
  useGameStore.getState().restart()
  expect(useGameStore.getState().match).toEqual(freshMatch('CULTIVATION'))
})
