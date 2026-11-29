// Only archived development fixtures import this entry. The game starts in src/play.ts.
import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './styles.css'

if (import.meta.env.DEV && location.pathname.startsWith('/fixtures/')) {
  const root = document.getElementById('root')
  if (!root) throw new Error('找不到驗收頁根節點。')
  const { default: Fixture } = await import('./App')
  createRoot(root).render(<StrictMode><Fixture /></StrictMode>)
}
