import {act, cleanup, fireEvent, render, screen, waitFor} from '@testing-library/react'
import {afterEach, beforeEach, expect, it, vi} from 'vitest'
import {MyAuctions} from './MyAuctions'
import {readAuctionActivity, type AuctionActivityPage} from './useMarket'

vi.mock('./useMarket', () => ({readAuctionActivity: vi.fn()}))
const read = vi.mocked(readAuctionActivity)
const heldLot = {
  id: 'lot-one', name: '潮音玉珮', motif: 'jade', status: 'held', amount: '12', endsAt: '2026-12-06T00:00:00Z', closedAt: null,
} as const
const firstPage: AuctionActivityPage = {
  rows: [heldLot],
  next: 'lot-one',
}
const emptyPage: AuctionActivityPage = {rows: [], next: null}

beforeEach(() => {read.mockReset()})
afterEach(cleanup)

it('navigates with the server cursor and refreshes the current page', async () => {
  const nextPage: AuctionActivityPage = {
    rows: [{...heldLot, id: 'lot-two', name: '白沙玉符', status: 'held', amount: '3'}],
    next: null,
  }
  read.mockResolvedValueOnce(firstPage).mockResolvedValueOnce(nextPage)
    .mockResolvedValueOnce(nextPage).mockResolvedValueOnce(firstPage)
  render(<MyAuctions player="buyer"/>)
  expect(await screen.findByRole('link', {name: /已保留\s+12 顆靈石/})).toBeInTheDocument()
  expect(screen.getByRole('link', {name: /潮音玉珮/})).toHaveAttribute('href', '#market/lot-one')
  fireEvent.click(screen.getByRole('button', {name: '下一頁'}))
  expect(await screen.findByRole('link', {name: /已保留\s+3 顆靈石/})).toBeInTheDocument()
  expect(read).toHaveBeenLastCalledWith('buyer', 'bids', 'active', 'lot-one', expect.any(AbortSignal))
  fireEvent.click(screen.getByRole('button', {name: '更新'}))
  expect(await screen.findByRole('link', {name: /已保留\s+3 顆靈石/})).toBeInTheDocument()
  expect(read).toHaveBeenLastCalledWith('buyer', 'bids', 'active', 'lot-one', expect.any(AbortSignal))
  fireEvent.click(screen.getByRole('button', {name: '上一頁'}))
  expect(await screen.findByRole('link', {name: /已保留\s+12 顆靈石/})).toBeInTheDocument()
  expect(read).toHaveBeenLastCalledWith('buyer', 'bids', 'active', null, expect.any(AbortSignal))
})

it('discards private results from the previous category when switching', async () => {
  let finishBids: (page: AuctionActivityPage) => void = () => {}
  const pendingBids = new Promise<AuctionActivityPage>(resolve => {finishBids = resolve})
  read.mockReturnValueOnce(pendingBids).mockResolvedValueOnce(emptyPage)
  render(<MyAuctions player="buyer"/>)
  await waitFor(() => expect(read).toHaveBeenCalledOnce())
  const previousSignal = read.mock.calls[0]?.[4]
  fireEvent.click(screen.getByRole('button', {name: '我的上架'}))
  expect(await screen.findByText('你目前沒有進行中的上架。')).toBeInTheDocument()
  expect(previousSignal?.aborted).toBe(true)
  await act(async () => {
    finishBids(firstPage)
    await pendingBids
  })
  expect(screen.queryByText('潮音玉珮')).not.toBeInTheDocument()
})

it('shows settled receipts in their own phase and resets the previous cursor', async () => {
  const closedAt = '2026-12-06T00:00:05Z'
  read.mockResolvedValueOnce(firstPage)
    .mockResolvedValueOnce({rows: [{...heldLot, id: 'lot-two', status: 'settling'}], next: null})
    .mockResolvedValueOnce({rows: [{...heldLot, status: 'refund', amount: '3', closedAt}], next: null})
    .mockResolvedValueOnce(emptyPage)
  render(<MyAuctions player="buyer"/>)
  expect(screen.getByRole('button', {name: '進行中'})).toHaveAttribute('aria-pressed', 'true')
  fireEvent.click(await screen.findByRole('button', {name: '下一頁'}))
  expect(await screen.findByText('核對結算中')).toBeInTheDocument()
  expect(screen.getByRole('link', {name: /已保留\s+12 顆靈石/})).toBeInTheDocument()
  fireEvent.click(screen.getByRole('button', {name: '已結束'}))
  expect(await screen.findByRole('link', {name: /已退回\s+3 顆靈石/})).toBeInTheDocument()
  expect(screen.queryByRole('button', {name: '上一頁'})).not.toBeInTheDocument()
  const receipt = screen.getByRole('link', {name: /潮音玉珮/})
  expect(receipt).toHaveTextContent('結算')
  expect(receipt.querySelector('time')).toHaveAttribute('datetime', closedAt)
  expect(read).toHaveBeenLastCalledWith('buyer', 'bids', 'closed', null, expect.any(AbortSignal))
  fireEvent.click(screen.getByRole('button', {name: '我的上架'}))
  expect(await screen.findByText('你還沒有已結束的上架紀錄。')).toBeInTheDocument()
  expect(read).toHaveBeenLastCalledWith('buyer', 'listings', 'closed', null, expect.any(AbortSignal))
})
