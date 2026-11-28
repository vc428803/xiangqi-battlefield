import {createRoot} from 'react-dom/client'
import {Review} from './Review'
import {useGameStore} from '../../src/store/gameStore'
import {startScene} from './replay'

if(import.meta.env.DEV){
  const replay=new URLSearchParams(location.search).get('replay')
  useGameStore.getState().restart('CULTIVATION')
  if(replay==='opening'||replay==='formation'||replay==='skills')useGameStore.setState({match:startScene(replay)})
  createRoot(document.getElementById('root')!).render(<Review/>)
}