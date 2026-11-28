import {freshMatch} from '../src/game/commands/round'
import {useGameStore} from '../src/store/gameStore'

// Dev-only encounter for two repeatable hits using the normal planning and damage engine.
const match=freshMatch('CULTIVATION')
match.pieces=match.pieces.map(p=>{
  if(p.type==='CHARIOT' && p.faction==='black' && p.position.column===0)return {...p,position:{column:4,row:5}}
  if(p.type==='SOLDIER' && p.faction==='red' && p.position.column===4)return {...p,hp:45}
  return p
})
useGameStore.setState({match})
await import('../src/main')
