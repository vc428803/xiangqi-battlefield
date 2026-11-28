import {freshMatch} from '../src/game/commands/round'
import {useGameStore} from '../src/store/gameStore'
const m=freshMatch('CULTIVATION')
const setup:Record<string,[number,number]>={'red-CANNON-7':[5,7],'red-SOLDIER-2':[3,5],'black-CHARIOT-0':[0,8]}
m.pieces=m.pieces.map(p=>{
  const square=setup[p.id]
  return square?{...p,position:{column:square[0],row:square[1]}}:p
})
useGameStore.setState({match:m})
await import('../src/main')
