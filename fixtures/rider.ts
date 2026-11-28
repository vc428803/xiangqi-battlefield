import {freshMatch} from '../src/game/commands/round'
import {useGameStore} from '../src/store/gameStore'

// Preserve all 32 identities. Three units are staged for a charge, escape or contested landing.
const match=freshMatch('CULTIVATION')
const positions:Record<string,[number,number]>={'red-HORSE-1':[1,5],'black-CHARIOT-0':[4,2],'black-CHARIOT-8':[2,0],'black-ELEPHANT-2':[0,0],'black-SOLDIER-2':[0,4]}
match.pieces=match.pieces.map(p=>{
  const at=positions[p.id]
  return at?{...p,position:{column:at[0],row:at[1]}}:p
})
useGameStore.setState({match})
await import('../src/main')
