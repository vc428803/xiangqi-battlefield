// PostgreSQL owns both the permanent slot and its result. SQLite private rooms never enter this adapter.
export function peakRooms(db,rules){
 async function transaction(work){
  const client=await db.connect()
  try{await client.query('begin');const result=await work(client);await client.query('commit');return result}
  catch(error){await client.query('rollback');throw error}finally{client.release()}
 }
 function board(m){
  if(m.state)return m.state
  const start=m.started_at.getTime(),duration=m.turn_seconds*1000
  if(m.ruleset_version==='online-turn-v1')return rules.startTurn(start,duration)
  if(rules.isChessVersion(m.ruleset_version))return rules.startChess(start,duration,m.ruleset_version)
  throw Error('Unknown peak ruleset')
 }
 async function member(client,player,code,lock=false){
  const {rows}=await client.query('select * from dao_peak.matches where id=$1 and $2 in(red,black) and started_at is not null'+(lock?' for update':''),[code,player])
  if(!rows.length)throw Error('無此戰局權限')
  return rows[0]
 }
 async function snapshot(player,code){
  const m=await member(db,player,code)
  return {code,side:m.red===player?'red':'black',phase:m.finished?'finished':'playing',state:board(m),serverTime:Date.now()}
 }
 async function save(client,m,t,actor,request,intent,now){
  const before=actor===null?t.side:actor===m.red?'red':'black'
  const next=rules.resolveTurn(t,before,intent,now,intent?undefined:1,m.turn_seconds*1000)
  const end=rules.finished(next), result=next.match.result
  const winningSide=next.timeoutLoser?(before==='red'?'black':'red'):result?.winner?.toLowerCase()
  const winner=winningSide==='red'?m.red:winningSide==='black'?m.black:null
  const reason=next.timeoutLoser?'timeout':result?.criterion??null
  const entry={seq:next.actionSequence,side:before,kind:intent?.kind??'TIMEOUT',move:next.lastMove??null,result:next.match.resolutionResults?.[0]??null}
  await client.query('insert into dao_peak.actions values($1,$2,$3,$4,$5)',[m.id,entry.seq,actor,request,entry])
  await client.query('update dao_peak.matches set state=$2,deadline=$3,ended_at=$4,end_reason=$5 where id=$1',
   [m.id,next,end?null:new Date(next.turnDeadlineAt),end?new Date(now):null,reason])
  if(end)await client.query('select dao_peak.finish($1,$2)',[m.id,winner])
  return {code:m.id,seq:entry.seq,events:[intent?'action.resolved':'turn.timeout',end?'match.finished':'turn.started']}
 }
 async function act(player,{code,intent,request,version}){
  return transaction(async c=>{
   const m=await member(c,player,code,true),t=board(m)
   if((await c.query('select 1 from dao_peak.actions where match_id=$1 and player=$2 and request=$3',[code,player,request])).rowCount)return []
   if(m.finished)throw Error('對局已結束')
   const now=(await c.query('select clock_timestamp() as ts')).rows[0].ts.getTime()
   if(now>=t.turnDeadlineAt)return [await save(c,m,t,null,null,null,t.turnDeadlineAt)]
   if(version!==t.actionSequence||(intent?.kind!=='RESIGN'&&player!==m[t.side]))throw Error('行動方或版本不符')
   return [await save(c,m,t,player,request,intent,now)]
  })
 }
 async function tick(){
  return transaction(async c=>{
   const pools=await c.query(`select id,expires>clock_timestamp() as valid from dao_peak.pools
    where scheduled and not drawn and draw_after<=clock_timestamp() and exists(select from dao_peak.policy where enabled)
    order by draw_after limit 8 for update skip locked`)
   for(const p of pools.rows){
    if(p.valid)await c.query('select dao_peak.draw($1)',[p.id])
    else await c.query('update dao_peak.pools set drawn=true where id=$1',[p.id])
   }
   const due=await c.query(`select * from dao_peak.matches where not finished and deadline<=clock_timestamp()
    order by deadline limit 32 for update skip locked`)
   const changes=[]
   for(const m of due.rows){const t=board(m);changes.push(await save(c,m,t,null,null,null,t.turnDeadlineAt))}
   return changes
  })
 }
 async function history(player,code,after){
  const {rows}=await db.query('select entry from dao_peak.actions a join dao_peak.seats s using(match_id) where s.player=$1 and match_id=$2 and seq>$3 order by seq limit 64',[player,code,after])
  return rows.map(r=>r.entry)
 }
 return {snapshot,act,history,tick}
}
