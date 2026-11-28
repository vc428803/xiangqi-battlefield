import {positions} from '../board'
import {same} from '../commands/movement'
import type {Unit} from '../commands/unitStats'
import {useGameStore} from '../../store/gameStore'
import {binding,nodes,participants,possibleCenter} from './formations'

export function FormationPanel({caster}:{caster:Unit}){
  const {match,form}=useGameStore()
  const centers=positions.filter(c=>possibleCenter(c) && nodes(c).some(n=>same(n,caster.position)))
  return <div className="skill-panel"><strong>{binding.name}</strong>
    <small>四名同門須守住同岸四眼。陣心及四鄰敵修攻防各減 {binding.penalty}。</small>
    {!centers.length && <small>此位置無合適陣心，請先調整陣法師位置。</small>}
    {centers.map(c=><div key={c.column+','+c.row}><button disabled={!participants(match.pieces,caster,c)}
      onClick={()=>form(caster.id,c)}>布陣中心 ({c.column}, {c.row})</button>
      <small>{nodes(c).map(n=>'('+n.column+','+n.row+') '+(match.pieces.some(p=>p.alive && p.faction===caster.faction && same(p.position,n))?'就位':'缺員')).join(' · ')}</small>
    </div>)}</div>
}
