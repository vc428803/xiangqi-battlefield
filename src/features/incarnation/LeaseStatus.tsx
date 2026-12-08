import {leaseText,lifeDate,type WorldLease} from './worldSession'

export function LeaseStatus({lease,error,refresh,recover}:{
 lease:WorldLease|null;error:boolean;refresh:()=>void;recover:()=>void
}){
 return <div>
  <p>{lease?leaseText[lease.condition]+' · '+lifeDate(lease.expiresAt):'這一世已經結束。'}</p>
  {lease&&<p>山峰對決正式分出勝負後，勝敗雙方各續期 30 天。</p>}
  {lease?.condition==='completing'&&<p>進行中的棋局會照原規則結算。</p>}
  {lease?<button type="button" onClick={refresh}>查詢寄宿狀態</button>
   :<button type="button" onClick={recover}>查看上一世</button>}
  {error&&<p role="alert">暫時無法確認寄宿狀態。</p>}
 </div>
}
