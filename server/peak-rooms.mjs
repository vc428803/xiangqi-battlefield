import {resolveAction} from './settlement.mjs'
import {withTransaction} from './transaction.mjs'
import {EventEmitter} from 'node:events'
// Only peak admission and settlement can consume a mountain slot.
export function peakRooms(db,rules,{incarnations=false}={}){
 const admissions=new EventEmitter()
 async function nextWorkDelay(){
  const {rows:[{delay}]}=await db.query(`select extract(epoch from (least(
   (select min(draw_after) from dao_peak.pools where scheduled and not drawn and exists(select from dao_peak.policy where enabled)),
   (select min(deadline) from dao_peak.matches where not finished and ruleset_version='xiangqi-capture-v1')
  )-clock_timestamp()))*1000 as delay`)
  return delay===null?null:Number(delay)
 }
 function board(m){
  if(m.state)return m.state
  const start=m.started_at.getTime(),duration=m.turn_seconds*1000
  if(m.ruleset_version!==rules.chessVersion||m.finished)return null
  return rules.startChess(start,duration)
 }
 async function member(client,player,code,lock=false,boardView=false){
  const fields=boardView?"id,mountain,red,black,finished,started_at,turn_seconds,ruleset_version,state - 'history' as state":"*"
  const {rows}=await client.query('select '+fields+' from dao_peak.matches where id=$1 and $2 in(red,black) and started_at is not null'+(lock?' for update':''),[code,player])
  if(!rows.length)throw Error('無此戰局權限')
  return rows[0]
 }
 async function snapshot(player,code,boardView=false){
  const m=await member(db,player,code,false,boardView)
  return {code,mountainId:m.mountain,side:m.red===player?'red':'black',phase:m.finished?'finished':'playing',state:board(m),serverTime:Date.now()}
 }
 async function save(client,m,t,actor,request,intent,now){
  const before=actor===null?t.side:actor===m.red?'red':'black'
  const {next,finished:end,winner:winningSide,reason,entry,events}=resolveAction(rules,t,before,intent,now,1,m.turn_seconds*1000)
  const winner=winningSide==='red'?m.red:winningSide==='black'?m.black:null
  await client.query('insert into dao_peak.actions values($1,$2,$3,$4,$5)',[m.id,entry.seq,actor,request,entry])
  await client.query('update dao_peak.matches set state=$2,deadline=$3,ended_at=$4,end_reason=$5 where id=$1',
   [m.id,next,end?null:new Date(next.turnDeadlineAt),end?new Date(now):null,reason])
  if(end)await client.query('select dao_peak.finish($1,$2)',[m.id,winner])
  return {code:m.id,seq:entry.seq,events}
 }
 async function act(player,{code,intent,request,version}){
  return withTransaction(db, async c=>{
   const m=await member(c,player,code,true),t=board(m)
   if((await c.query('select 1 from dao_peak.actions where match_id=$1 and player=$2 and request=$3',[code,player,request])).rowCount)return []
   if(m.ruleset_version!==rules.chessVersion)throw Error('歷史對局僅供查閱')
   if(m.finished)throw Error('對局已結束')
   const now=(await c.query('select clock_timestamp() as ts')).rows[0].ts.getTime()
   if(now>=t.turnDeadlineAt)return [await save(c,m,t,null,null,null,t.turnDeadlineAt)]
   if(version!==t.actionSequence||(intent?.kind!=='RESIGN'&&player!==m[t.side]))throw Error('行動方或版本不符')
   return [await save(c,m,t,player,request,intent,now)]
  })
 }
 async function tick(){
  return withTransaction(db, async c=>{
   const pools=await c.query(`select id,expires>clock_timestamp() as valid from dao_peak.pools
    where scheduled and not drawn and draw_after<=clock_timestamp() and exists(select from dao_peak.policy where enabled)
    order by draw_after limit 8 for update skip locked`)
   for(const p of pools.rows){
    if(p.valid){
     if(incarnations)await c.query('select dao_world.prune_pool($1)',[p.id])
     await c.query('select dao_peak.draw($1)',[p.id])
    }
    else await c.query('update dao_peak.pools set drawn=true where id=$1',[p.id])
   }
   const due=await c.query(`select * from dao_peak.matches where not finished and ruleset_version='xiangqi-capture-v1' and deadline<=clock_timestamp()
    order by deadline limit 32 for update skip locked`)
   const changes=[]
   // Terminal actions take the drop counter lock for their mountain.
   due.rows.sort((a,b)=>a.mountain.localeCompare(b.mountain))
   for(const m of due.rows){const t=board(m);changes.push(await save(c,m,t,null,null,null,t.turnDeadlineAt))}
   return changes
  })
 }
 async function history(player,code,after){
  const {rows}=await db.query('select entry from dao_peak.actions a join dao_peak.seats s using(match_id) where s.player=$1 and match_id=$2 and seq>$3 order by seq limit 64',[player,code,after])
  return rows.map(r=>r.entry)
 }
 return {snapshot,act,history,tick,nextWorkDelay,
  entryCommitted:()=>admissions.emit('entry'),
  onEntry(listener){admissions.on('entry',listener);return ()=>admissions.off('entry',listener)}}
}
