import {cleanup, fireEvent, render, screen, within} from '@testing-library/react'
import {afterEach, expect, it, vi} from 'vitest'
import {AuctionSettlement} from './AuctionSettlement'
import type {Auction} from './useMarket'

const auction: Auction = {
  id: 'jade', name: '潮音玉珮', motif: 'jade', seller: '海口攤主',
  status: 'ended', startsAt: '', endsAt: '', isSeller: false,
  startPrice: 2, bidCount: 2, won: false, mine: null, receipt: null,
}

afterEach(cleanup)

it.each([
  [{kind: 'won', amount: '12'}, '得標', '本場扣款', '12 顆靈石'],
  [{kind: 'refund', amount: '8'}, '未得標', '退回靈石', '8 顆靈石'],
  [{kind: 'sale', amount: '12'}, '已成交', '賣家實收', '12 顆靈石'],
] as const)('shows the authenticated viewer’s receipt for %o', (receipt, title, label, amount) => {
  render(<AuctionSettlement auction={{...auction, receipt}} revealing={false} onRevealEnd={vi.fn()}/>)
  expect(screen.getByRole('heading', {name: title})).toBeInTheDocument()
  const details = within(screen.getByRole('region', {name: title}))
  expect(details.getByText(label)).toBeInTheDocument()
  expect(details.getByText(amount)).toBeInTheDocument()
})

it('keeps the amount private when the snapshot has no receipt for the viewer', () => {
  render(<AuctionSettlement auction={auction} revealing={false} onRevealEnd={vi.fn()}/>)
  expect(screen.getByRole('heading', {name: '已成交'})).toBeInTheDocument()
  expect(screen.queryByText(/靈石/)).not.toBeInTheDocument()
})

it('returns focus to the result when the player skips the reveal', () => {
  const onRevealEnd = vi.fn()
  render(<AuctionSettlement auction={auction} revealing onRevealEnd={onRevealEnd}/>)
  const skip = screen.getByRole('button', {name: '跳過揭榜動畫'})
  skip.focus()
  fireEvent.click(skip)
  expect(onRevealEnd).toHaveBeenCalledOnce()
  expect(screen.getByRole('heading', {name: '已成交'})).toHaveFocus()
})
