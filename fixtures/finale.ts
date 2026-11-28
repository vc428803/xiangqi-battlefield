import {freshMatch} from '../src/game/commands/round'
import {matchConfig} from '../src/game/match/config'
import {useGameStore} from '../src/store/gameStore'
const m=freshMatch()
const scenario=new URLSearchParams(location.search).get('case')
if(scenario==='limit') m.roundNumber=matchConfig.roundLimit
else if(scenario==='score'){
  m.strategy.score={red:matchConfig.scoreTarget-1,black:matchConfig.scoreTarget-1}
  m.pieces=m.pieces.map(p=>p.type==='CANNON' && p.position.column===1?
    {...p,position:{column:p.faction==='red'?1:7,row:p.faction==='red'?5:4},hp:p.faction==='red'?p.hp:p.hp-1}:p)
} else {
  m.pieces=m.pieces.map(p=>p.type==='GENERAL' && p.faction==='black'?{...p,hp:1}:
    p.id==='red-CHARIOT-0'?{...p,position:{column:4,row:1}}:p)
}
useGameStore.setState({match:m})
await import('../src/main')
