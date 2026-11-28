import {useMemo} from 'react'
import {PaintedActors as SharedActors,type PaintedProps} from '../../src/game/cultivation/PaintedActors'
import {demo,cuePhase} from './angles'
const cue=(id:string,time:number)=>cuePhase(id===demo.id?time-demo.start:0)
export function PaintedActors(props:PaintedProps){
  const {role,directions}=props
  const urls=useMemo(()=>role?undefined:['cardinal',...(directions===8?['diagonal']:[])].flatMap(k=>['red','black'].map(s=>'/fixtures/ink/'+k+'-'+s+'.webp')),[role,directions])
  return <SharedActors {...props} legacyUrls={urls} cue={cue} idle={new URLSearchParams(location.search).get('view')!=='depth'}/>
}
