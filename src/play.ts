import './entrance.css'
import entranceArt from './intro/ink-mountain-terrace.webp'
import mobileEntranceArt from './intro/ink-mountain-terrace-mobile.webp'
import {peakDrawRoute} from './features/market/peakDrawRoute'
import {worldPeakRoute} from './features/world/peakRoute'

const root = document.querySelector<HTMLDivElement>('#root')!
const template = document.querySelector<HTMLTemplateElement>('#entrance-template')!
function isDirectEntry() {
  const {pathname, hash} = location
  return pathname === '/auth/callback' || hash === '#pvp' || worldPeakRoute.test(hash) ||
    (import.meta.env.VITE_WORLD_INCARNATION === 'enabled' && /^#world-roster(?:\/\d{5})?$/.test(hash)) ||
    (import.meta.env.VITE_MARKET_AUCTION === 'enabled' && (peakDrawRoute.test(hash) || hash === '#market' || hash.startsWith('#market/'))) ||
    hash === '#battle' || hash.startsWith('#battle/') || hash.startsWith('#peak-battle/')
}

async function startWorld() {
  const [{createRoot}, {createElement}, {default: WorldEntry}] = await Promise.all([
    import('react-dom/client'),
    import('react'),
    import('./features/world/WorldEntry'),
  ])
  createRoot(root).render(createElement(WorldEntry))
}

function showEntrance(retry = false) {
  root.replaceChildren(template.content.cloneNode(true))
  const entrance = root.querySelector<HTMLElement>('.entrance')!
  const art = entrance.querySelector<HTMLImageElement>('.entrance-art')!
  const button = entrance.querySelector<HTMLButtonElement>('.entrance-choice')!
  const message = entrance.querySelector<HTMLElement>('.entrance-message')!
  entrance.querySelector<HTMLSourceElement>('source')!.srcset = mobileEntranceArt
  art.src = entranceArt

  const loadError = '載入失敗，請再點一次棋子。'
  if (retry) message.textContent = loadError
  button.addEventListener('click', () => {
    button.disabled = true
    message.textContent = '載入界域…'
    void startWorld().catch(() => {
      button.disabled = false
      message.textContent = loadError
      button.focus()
    })
  })
}

if (isDirectEntry()) void startWorld().catch(() => showEntrance(true))
else showEntrance()
