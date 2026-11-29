
import {makePage} from './player-records.mjs'

// Transitional read for the original host until its PostgreSQL cutover is verified.
export function archiveRecords(db,player,mode,cursor){
 if(mode!=='private')throw Error('Peak database unavailable')
 const facts=` from seats s join rooms r on r.code=s.code
 where s.player=? and r.phase='finished' and json_extract(r.state,'$.match.ruleset_version')='xiangqi-capture-v1'
 and json_extract(r.state,'$.turnStartedAt') is not null
 and (json_extract(r.state,'$.timeoutLoser') in ('red','black') or json_extract(r.state,'$.match.result.winner') in ('RED','BLACK','DRAW'))`
 const outcome=`case when json_extract(r.state,'$.timeoutLoser')=s.side then 'L'
 when json_extract(r.state,'$.timeoutLoser') in ('red','black') then 'W'
 when json_extract(r.state,'$.match.result.winner')='DRAW' then 'D'
 when lower(json_extract(r.state,'$.match.result.winner'))=s.side then 'W' else 'L' end`
 const rows=db.prepare(`select * from (select 'private:'||r.code key,r.started_at started,
 json_extract(r.state,'$.turnStartedAt') ended,${outcome} outcome,
 (select n.name from seats o left join private_player_names n using(player) where o.code=r.code and o.side<>s.side) opponent,
 null mountain,json_extract(r.state,'$.actionSequence') plies,
 coalesce(case when json_extract(r.state,'$.timeoutLoser') in ('red','black') then 'timeout' end,json_extract(r.state,'$.match.result.criterion')) reason ${facts})
 ${cursor?'where (ended,key)<(?,?)':''} order by ended desc,key desc limit 21`).all(player,...(cursor?[cursor.ended,cursor.key]:[]))
 const totals=cursor?null:db.prepare(`select count(*) count,count(*) filter(where o='W') wins,
 count(*) filter(where o='L') losses,count(*) filter(where o='D') draws from (select ${outcome} o ${facts})`).get(player)
 return makePage(rows,totals)
}
