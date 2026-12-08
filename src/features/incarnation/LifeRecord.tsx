import {lifeDate,type WorldLife} from './worldSession'
const outcomeText={W:'勝',L:'負',D:'和'}

export function LifeRecord({life}:{life:WorldLife}){
 return <div className="incarnation-record">
  <p><time dateTime={life.startedAt}>{lifeDate(life.startedAt)}</time> 至 {life.endedAt
   ?<time dateTime={life.endedAt}>{lifeDate(life.endedAt)}</time>:'目前'}</p>
  {life.endReason==='inactive'&&<p className="life-end-reason">離任原因 · 寄宿期限屆滿</p>}
  {life.stats&&<>
   <p>象棋戰績 · {life.stats.wins} 勝 {life.stats.losses} 負 {life.stats.draws} 和</p>
   <p>山峰對決 · {life.stats.peakMatches} 場</p>
   {life.stats.recent.length>0&&<ul aria-label="最近五場對局">
    {life.stats.recent.map((match,index)=><li key={match.ended+'/'+index}>
     {match.mountain??'私人對決'} · {outcomeText[match.outcome]} · <time dateTime={match.ended}>{lifeDate(match.ended)}</time>
    </li>)}
   </ul>}
  </>}
 </div>
}
