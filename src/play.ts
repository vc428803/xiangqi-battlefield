import {createRoot} from 'react-dom/client'
import {createElement} from 'react'


void import('./features/world/WorldEntry').then(({default:WorldEntry})=>createRoot(document.getElementById('root')!).render(createElement(WorldEntry)))
