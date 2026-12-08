import {act, cleanup, fireEvent, render, screen, waitFor} from '@testing-library/react'
import {afterEach, expect, it, vi} from 'vitest'
import {MarketListingPanel} from './MarketListingPanel'
import {readListingItems, type Item, type ListingInventoryPage} from './useMarket'

vi.mock('./useMarket', () => ({readListingItems: vi.fn()}))
const read = vi.mocked(readListingItems)
const jade = {id: 'jade', name: '潮音玉珮', motif: 'jade'} as const
const seal = {id: 'seal', name: '鎮潮山印', motif: 'seal'} as const
const page = (items: Item[], next: string | null = null): ListingInventoryPage => ({items, next})

function pendingInventory() {
  let resolve: (result: ListingInventoryPage) => void = () => {}
  const promise = new Promise<ListingInventoryPage>(done => {resolve = done})
  return {promise, resolve}
}

afterEach(() => {
  cleanup()
  read.mockReset()
})

it('loads only while the form is open and requires a new selection if the chosen item leaves inventory', async () => {
  read.mockResolvedValueOnce(page([jade, seal])).mockResolvedValueOnce(page([seal]))
  const onCreate = vi.fn()
  const {rerender} = render(<MarketListingPanel player="seller" revision={1} busy={false} onCreate={onCreate}/>)
  expect(read).not.toHaveBeenCalled()
  fireEvent.click(screen.getByRole('button', {name: '選擇上架寶物'}))
  const select = await screen.findByRole('combobox', {name: '我的寶物'})
  fireEvent.change(select, {target: {value: jade.id}})
  fireEvent.change(screen.getByRole('spinbutton', {name: '起標價'}), {target: {value: '12'}})
  expect(read).toHaveBeenCalledTimes(1)

  rerender(<MarketListingPanel player="seller" revision={2} busy={false} onCreate={onCreate}/>)
  await waitFor(() => expect(select).toHaveValue(''))
  expect(screen.getByRole('spinbutton', {name: '起標價'})).toHaveValue(12)
  expect(read).toHaveBeenCalledTimes(2)
  fireEvent.change(select, {target: {value: seal.id}})
  fireEvent.click(screen.getByRole('button', {name: '上架寶物'}))
  expect(onCreate).toHaveBeenCalledWith({itemId: seal.id, startPrice: 12, days: null})

  fireEvent.click(screen.getByRole('button', {name: '收起上架表單'}))
  rerender(<MarketListingPanel player="seller" revision={3} busy={false} onCreate={onCreate}/>)
  expect(read).toHaveBeenCalledTimes(2)
})

it('coalesces catalog changes and ignores the old response after closing the form', async () => {
  const first = pendingInventory()
  const next = pendingInventory()
  read.mockReturnValueOnce(first.promise).mockReturnValueOnce(next.promise).mockResolvedValueOnce(page([]))
  const onCreate = vi.fn()
  const panel = (revision: number) => <MarketListingPanel player="seller" revision={revision} busy={false} onCreate={onCreate}/>
  const {rerender} = render(panel(1))
  fireEvent.click(screen.getByRole('button', {name: '選擇上架寶物'}))
  rerender(panel(2))
  rerender(panel(3))
  expect(read).toHaveBeenCalledTimes(1)
  await act(async () => {first.resolve(page([jade])); await first.promise})
  expect(read).toHaveBeenCalledTimes(2)
  expect(screen.getByRole('button', {name: '上架寶物'})).toBeDisabled()
  const signal = read.mock.calls[1]?.[1]
  fireEvent.click(screen.getByRole('button', {name: '收起上架表單'}))
  expect(signal?.aborted).toBe(true)
  fireEvent.click(screen.getByRole('button', {name: '選擇上架寶物'}))
  expect(await screen.findByText('目前沒有可上架的寶物。')).toBeVisible()
  await act(async () => {next.resolve(page([seal])); await next.promise})
  expect(screen.queryByRole('combobox')).not.toBeInTheDocument()
  expect(read).toHaveBeenCalledTimes(3)
})

it('keeps the draft after a failed read and after inventory becomes empty', async () => {
  read.mockResolvedValueOnce(page([jade])).mockRejectedValueOnce(Error('讀取寶物逾時，請重新讀取。'))
    .mockResolvedValueOnce(page([])).mockResolvedValueOnce(page([jade]))
  const onCreate = vi.fn()
  const panel = (revision: number) => <MarketListingPanel player="seller" revision={revision} busy={false} onCreate={onCreate}/>
  const {rerender} = render(panel(1))
  fireEvent.click(screen.getByRole('button', {name: '選擇上架寶物'}))
  fireEvent.change(await screen.findByRole('combobox', {name: '我的寶物'}), {target: {value: jade.id}})
  fireEvent.change(screen.getByRole('spinbutton', {name: '起標價'}), {target: {value: '12'}})
  rerender(panel(2))
  expect(await screen.findByRole('alert')).toHaveTextContent('讀取寶物逾時')
  expect(screen.getByRole('button', {name: '上架寶物'})).toBeDisabled()
  fireEvent.click(screen.getByRole('button', {name: '重新讀取'}))
  expect(await screen.findByText('目前沒有可上架的寶物。')).toBeVisible()
  rerender(panel(3))
  await waitFor(() => expect(screen.getByRole('spinbutton', {name: '起標價'})).toHaveValue(12))
  expect(screen.getByRole('combobox', {name: '我的寶物'})).toHaveValue('')
  expect(screen.getByRole('button', {name: '上架寶物'})).toBeDisabled()
  expect(onCreate).not.toHaveBeenCalled()
})

it('pages and searches inventory without losing the price or duration', async () => {
  read.mockResolvedValueOnce(page([jade], jade.id)).mockResolvedValueOnce(page([seal]))
    .mockResolvedValueOnce(page([jade])).mockResolvedValueOnce(page([]))
  const onCreate = vi.fn()
  const panel = (revision: number) => <MarketListingPanel player="seller" revision={revision} busy={false} onCreate={onCreate}/>
  const {rerender} = render(panel(1))
  fireEvent.click(screen.getByRole('button', {name: '選擇上架寶物'}))
  const select = await screen.findByRole('combobox', {name: '我的寶物'})
  fireEvent.change(select, {target: {value: jade.id}})
  fireEvent.change(screen.getByRole('spinbutton', {name: '起標價'}), {target: {value: '12'}})
  fireEvent.change(screen.getByRole('spinbutton', {name: '拍賣天數（選填）'}), {target: {value: '7'}})
  fireEvent.click(screen.getByRole('button', {name: '下一頁'}))
  expect(await screen.findByRole('option', {name: seal.name})).toBeInTheDocument()
  expect(read).toHaveBeenLastCalledWith('seller', expect.any(AbortSignal), '?after=jade')
  expect(screen.getByText('第 2 頁')).toBeInTheDocument()
  expect(select).toHaveValue('')

  const search = screen.getByRole('searchbox', {name: '庫存寶物名稱'})
  fireEvent.change(search, {target: {value: ' 潮音 '}})
  expect(read).toHaveBeenCalledTimes(2)
  fireEvent.click(screen.getByRole('button', {name: '搜尋庫存'}))
  expect(await screen.findByRole('option', {name: jade.name})).toBeInTheDocument()
  expect(read).toHaveBeenLastCalledWith('seller', expect.any(AbortSignal), '?q=%E6%BD%AE%E9%9F%B3')
  expect(screen.queryByText('第 2 頁')).not.toBeInTheDocument()
  fireEvent.change(select, {target: {value: jade.id}})
  fireEvent.click(screen.getByRole('button', {name: '上架寶物'}))
  expect(onCreate).toHaveBeenCalledOnce()
  expect(onCreate).toHaveBeenLastCalledWith({itemId: jade.id, startPrice: 12, days: 7})

  rerender(panel(2))
  expect(await screen.findByText('本頁沒有符合名稱的可上架寶物。')).toBeVisible()
  expect(select).toHaveValue('')
  expect(select.closest('form')?.elements.namedItem('startPrice')).toHaveValue(12)
  expect(select.closest('form')?.elements.namedItem('days')).toHaveValue(7)
})
