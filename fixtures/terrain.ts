import {useGameStore} from '../src/store/gameStore'
import {enlist} from '../src/game/commands/unitStats'
import type {PieceType,Faction} from '../src/game/pieces'
function unit(type:PieceType,faction:Faction,column:number,row:number){
  return enlist({id:[faction,type,column].join('-'),type,faction,position:{column,row}})
}
const r='red',b='black'
useGameStore.setState({match:{...useGameStore.getState().match,pieces:[
  unit('CHARIOT',r,2,7),unit('GENERAL',r,3,7),unit('SOLDIER',r,1,5),unit('HORSE',r,7,5),
  {...unit('SOLDIER',b,1,4),hp:5},unit('CHARIOT',b,8,6),unit('HORSE',b,4,2),unit('SOLDIER',b,2,4),unit('CHARIOT',r,8,2),
]}})
await import('../src/main')
