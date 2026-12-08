import {screen, waitFor} from '@testing-library/react'
import {afterEach, beforeEach, expect, it, vi} from 'vitest'
import shell from '../index.html?raw'

const render = vi.hoisted(() => vi.fn())
vi.mock('react-dom/client', () => ({createRoot: () => ({render})}))
vi.mock('./features/world/WorldEntry', () => ({default: () => null}))

beforeEach(() => {
  vi.resetModules()
  render.mockClear()
  sessionStorage.clear()
  history.replaceState(null, '', '/')
  const page = new DOMParser().parseFromString(shell, 'text/html')
  document.body.replaceChildren(...page.querySelectorAll('#root, #entrance-template'))
})
afterEach(()=>vi.unstubAllEnvs())

it('waits for the chess piece, then starts the world once', async () => {
  await import('./play')
  const enter = screen.getByRole('button', {name: '進入修真界'})
  expect(render).not.toHaveBeenCalled()

  enter.click()
  expect(enter).toBeDisabled()
  enter.click()

  await waitFor(() => expect(render).toHaveBeenCalledTimes(1))
})

it('shows the entrance on the world URL even with the previous tab flag', async () => {
  history.replaceState(null, '', '/#world')
  sessionStorage.setItem('dao.world-entered', '1')
  await import('./play')
  expect(screen.getByRole('button', {name: '進入修真界'})).toBeEnabled()
  expect(render).not.toHaveBeenCalled()
})

it.each(['/#peak-draws','/#peak-draws/osm-123'])('opens %s directly in market acceptance mode',async path=>{
  vi.stubEnv('VITE_MARKET_AUCTION','enabled')
  history.replaceState(null,'',path)
  await import('./play')
  await waitFor(()=>expect(render).toHaveBeenCalledTimes(1))
})

it.each(['/#pvp', '/#battle/example', '/#peak-battle/example', '/auth/callback?error=access_denied'])(
  'preserves direct entry to %s',
  async path => {
    history.replaceState(null, '', path)
    await import('./play')
    await waitFor(() => expect(render).toHaveBeenCalledTimes(1))
    expect(screen.queryByRole('button', {name: '進入修真界'})).not.toBeInTheDocument()
  },
)
