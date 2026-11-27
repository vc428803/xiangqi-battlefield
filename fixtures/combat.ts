import { useGameStore } from '../src/store/gameStore'
import { enlist } from '../src/game/commands/unitStats'
import type { PieceType,Faction } from '../src/game/pieces'

// Separate Vite dev entry. Production index and normal restart always use the full army.
function unit(id:string,type:PieceType,faction:Faction,column:number,row:number) {
  return enlist({id,type,faction,position:{column,row}})
}
const match=useGameStore.getState().match
useGameStore.setState({match:{...match,pieces:[
  unit('battery','CANNON','red',1,7), unit('screen','CHARIOT','red',1,5),
  unit('flank','CHARIOT','red',8,3), {...unit('defender','CHARIOT','black',1,3),hp:75},
]}})
await import('../src/main')
