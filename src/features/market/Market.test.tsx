import {cleanup, fireEvent, render, screen} from '@testing-library/react'
import {afterEach, expect, it, vi} from 'vitest'
import Market from './Market'
import {useMarket} from './useMarket'

vi.mock('../../lib/supabase/account', async () => {
  const {createStore} = await import('zustand/vanilla')
  return {account: {store: createStore(() => ({id: 'seller', phase: 'ready', profile: {display_name: '修士'}}))}}
})
vi.mock('./MarketBaskets', () => ({MarketBaskets: () => null, Treasure: () => null}))
vi.mock('./useMarket', () => ({useMarket: vi.fn()}))

const read = vi.mocked(useMarket)
const cursor = '018c7160-f450-4a68-b9e0-97fc5cabf999'
const itemId = '018c7160-f450-4a68-b9e0-97fc5cabf555'

afterEach(() => {
  cleanup()
  read.mockReset()
})

it('applies search only on submit, preserves the page from detail, and resets it when changing category', () => {
  read.mockImplementation((_player, _id, search = '') => {
    const params = new URLSearchParams(search)
    const status = params.get('category') === 'closed' ? 'ended' : 'active'
    return {
      snapshot: {serverTime: '', balance: '50', listings: [{id: itemId, name: '青玉佩', status, motif: 'jade', startPrice: 5}],
        next: params.has('after') ? null : cursor},
      catalogCurrent: true, catalogRevision: 0, offset: 0, error: '', live: true, busy: false, revealAuctionId: null,
      refresh: vi.fn(), submit: vi.fn(),
    }
  })
  const {rerender} = render(<Market/>)
  expect(screen.getByRole('button', {name: '競標中'})).toHaveAttribute('aria-pressed', 'true')
  const input = screen.getByRole('searchbox', {name: '寶物名稱'})
  fireEvent.change(input, {target: {value: ' 青玉 '}})
  expect(read).toHaveBeenLastCalledWith('seller', undefined, '')
  fireEvent.click(screen.getByRole('button', {name: '搜尋'}))
  expect(read).toHaveBeenLastCalledWith('seller', undefined, '?q=%E9%9D%92%E7%8E%89')
  fireEvent.click(screen.getByRole('button', {name: '下一頁'}))
  const secondPage = '?q=%E9%9D%92%E7%8E%89&after=' + cursor
  expect(read).toHaveBeenLastCalledWith('seller', undefined, secondPage)
  expect(screen.getByText('第 2 頁')).toBeInTheDocument()
  expect(screen.getByRole('link', {name: /青玉佩/})).toHaveAttribute('href', '#market/' + itemId)

  rerender(<Market auctionId={itemId}/>)
  expect(screen.queryByRole('searchbox')).not.toBeInTheDocument()
  rerender(<Market/>)
  expect(screen.getByRole('searchbox', {name: '寶物名稱'})).toHaveValue('青玉')
  expect(screen.getByText('第 2 頁')).toBeInTheDocument()
  expect(read).toHaveBeenLastCalledWith('seller', undefined, secondPage)

  fireEvent.click(screen.getByRole('button', {name: '上一頁'}))
  expect(read).toHaveBeenLastCalledWith('seller', undefined, '?q=%E9%9D%92%E7%8E%89')
  fireEvent.click(screen.getByRole('button', {name: '下一頁'}))
  fireEvent.click(screen.getByRole('button', {name: '已結束'}))
  expect(read).toHaveBeenLastCalledWith('seller', undefined, '?category=closed&q=%E9%9D%92%E7%8E%89')
  expect(screen.queryByRole('button', {name: '上一頁'})).not.toBeInTheDocument()
  fireEvent.click(screen.getByRole('button', {name: '清除搜尋'}))
  expect(read).toHaveBeenLastCalledWith('seller', undefined, '?category=closed')
})
