import {createRoot} from 'react-dom/client'
import {createElement} from 'react'
import {useGameStore} from './store/gameStore'

useGameStore.getState().restart('CULTIVATION')
void import('./features/world/WorldEntry').then(({default:WorldEntry})=>createRoot(document.getElementById('root')!).render(createElement(WorldEntry)))
