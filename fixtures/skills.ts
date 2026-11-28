import {useGameStore} from '../src/store/gameStore'
import {enlist} from '../src/game/commands/unitStats'
import type {Faction,PieceType} from '../src/game/pieces'
function u(type:PieceType,faction:Faction,column:number,row:number) {
  return enlist({id:[faction,type,column].join('-'),type,faction,position:{column,row}})
}
const r='red',b='black'
useGameStore.setState({match:{...useGameStore.getState().match,pieces:[
  u('GENERAL',r,4,8),u('CANNON',r,4,7),u('ADVISOR',r,3,7),u('ELEPHANT',r,6,3),
  u('CHARIOT',r,8,3),u('HORSE',r,0,5),u('HORSE',r,2,5),
  u('CANNON',b,4,1),u('ADVISOR',b,3,1),u('SOLDIER',b,4,4),u('CHARIOT',b,8,1),
  {...u('SOLDIER',b,6,4),hp:5},u('HORSE',b,3,2),u('HORSE',b,2,1),u('CHARIOT',b,5,2),
]}})
await import('../src/main')
