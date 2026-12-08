import {cleanup,render,screen,within} from '@testing-library/react'
import {afterEach,expect,it,vi} from 'vitest'
import {ArenaClock,ArenaFoot,ArenaMoveLog} from './ArenaHud'
import {advanceChess,startChess} from '../../game/online/xiangqi'

afterEach(()=>{cleanup();vi.useRealTimers()})

it('displays the stored turn duration and warns only in the final ten seconds',()=>{
  vi.useFakeTimers()
  vi.setSystemTime(100_000)
  const view=render(<ArenaClock start={100_100} deadline={280_100} offset={100}/>)
  expect(screen.getByRole('timer')).toHaveTextContent('03:00')
  expect(screen.getByRole('timer').parentElement).toHaveAttribute('data-urgent','false')
  view.rerender(<ArenaClock start={80_100} deadline={110_100} offset={100}/>)
  expect(screen.getByRole('timer')).toHaveTextContent('00:10')
  expect(screen.getByRole('timer').parentElement).toHaveAttribute('data-urgent','true')
})

it('shows the captured class after a fresh mount and the selected class on the next turn',()=>{
  const turn=advanceChess(startChess(0),'red',{kind:'MOVE',pieceId:'red-CANNON-1',to:{column:1,row:0}},1)
  const view=render(<ArenaFoot turn={turn} count={0} invalid={false} enabled={false} connection="已連線"/>)
  expect(screen.getByText('法修吃遁修')).toBeVisible()
  expect(screen.getByText('B8 → B1')).toBeVisible()
  const general=turn.match.pieces.find(p=>p.id==='black-GENERAL-4')!
  view.rerender(<ArenaFoot turn={turn} piece={general} count={1} invalid={false} enabled connection="已連線"/>)
  expect(screen.getByText('掌門 · 將')).toBeVisible()
  expect(screen.getByText('1 處可走')).toBeVisible()
  expect(screen.getByText('法修吃遁修')).toBeVisible()
})

it('keeps the mountain match history visible while selecting a piece',()=>{
  const turn=advanceChess(startChess(0),'red',{kind:'MOVE',pieceId:'red-CANNON-1',to:{column:1,row:0}},1)
  const general=turn.match.pieces.find(p=>p.id==='black-GENERAL-4')
  const view=render(<ArenaFoot turn={turn} count={0} invalid={false} enabled={false} connection="已連線"/>)
  expect(screen.getByText('等待對手行棋')).toBeVisible()
  const history=screen.getByRole('group',{name:'上一手'})
  expect(within(history).getByText('法修吃遁修')).toBeVisible()
  view.rerender(<ArenaFoot turn={turn} piece={general} count={1} hint="九宮內直走一格" invalid={false} enabled connection="已連線"/>)
  expect(within(history).getByText('B8 → B1')).toBeVisible()
  expect(screen.getByText('掌門 · 將')).toBeVisible()
  expect(screen.getByText('九宮內直走一格')).toBeVisible()
  expect(screen.getByText('1 處可走')).toBeVisible()
})

it('keeps observed moves while closed, deduplicates snapshots and does not invent missing moves',()=>{
  const start=startChess(0)
  const first=advanceChess(start,'red',{kind:'MOVE',pieceId:'red-CANNON-1',to:{column:1,row:0}},1)
  const second=advanceChess(first,'black',{kind:'MOVE',pieceId:'black-ADVISOR-3',to:{column:4,row:1}},2)
  const third=advanceChess(second,'red',{kind:'MOVE',pieceId:'red-CANNON-1',to:{column:4,row:0}},3)
  const close=vi.fn()
  const view=render(<ArenaMoveLog turn={first} open={false} close={close}/>)
  expect(screen.queryByRole('complementary')).toBeNull()
  view.rerender(<ArenaMoveLog turn={third} open close={close}/>)
  view.rerender(<ArenaMoveLog turn={{...third}} open close={close}/>)
  expect(screen.getAllByRole('listitem')).toHaveLength(2)
  expect(screen.getByText('第 3 手')).toBeVisible()
  expect(screen.queryByText('第 2 手')).toBeNull()
  expect(screen.getByText('第 1 手')).toBeVisible()
})
