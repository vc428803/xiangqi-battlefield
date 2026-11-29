import {DatabaseSync} from 'node:sqlite'
import {randomBytes,randomInt} from 'node:crypto'
import {privateRecords} from './player-records.mjs'

export function openRooms(path,rules,clock=Date.now,observeTransaction){
 const db=new DatabaseSync(path)
 db.exec(`pragma journal_mode=WAL; pragma foreign_keys=ON;
 create table if not exists rooms(code text primary key, quick integer not null, phase text not null, state text, deadline integer);
 create index if not exists due_rooms on rooms(deadline) where deadline is not null;
 create index if not exists waiting_queue on rooms(quick,phase);
 create table if not exists seats(player text not null,code text not null references rooms(code),side text not null,active integer not null,
 primary key(code,player),unique(code,side));
 create unique index if not exists active_player on seats(player) where active=1;
 create index if not exists player_history on seats(player);
 create table if not exists actions(code text not null references rooms(code),seq integer not null,player text,request text,entry text not null,
 primary key(code,seq),unique(code,player,request));`)
 if(!db.prepare('pragma table_info(rooms)').all().some(column=>column.name==='started_at'))
  db.exec('alter table rooms add column started_at integer')
 db.exec('create table if not exists private_player_names(player text primary key,name text not null)')
 // All unversioned rows in this dedicated arena DB originated in the first alternating-turn release.
 db.exec("update rooms set state=json_set(state,'$.match.ruleset_version','online-turn-v1') where state is not null and json_type(state,'$.match.ruleset_version') is null")
 const stmt=new Map()
 let queryCount=0
 function sql(q){queryCount++;if(!stmt.has(q))stmt.set(q,db.prepare(q));return stmt.get(q)}
 function transaction(fn){
  const started=observeTransaction?performance.now():0
  db.exec('begin immediate')
  const locked=observeTransaction?performance.now():0
  try{const value=fn();db.exec('commit');return value}catch(e){db.exec('rollback');throw e}
  finally{observeTransaction?.(locked-started,performance.now()-locked)}
 }
 const active=id=>sql('select * from seats where player=? and active=1').get(id)
 function lobby(id,op,code){
  return transaction(()=>{
   const seat=active(id)
   if(seat){
    if(op==='join'&&seat.code!==code)throw Error('已有對局')
    if(op==='join')throw Error('已在房內')
    throw Error('已有對局，請繼續目前棋局')
   }
   if(op==='quick')code=sql("select code from rooms where quick=1 and phase='waiting' order by rowid limit 1").get()?.code
   if(op==='join'||code){
    if(!sql("select 1 from rooms where code=? and phase='waiting'").get(code))throw Error('房間無法加入')
    const host=sql('select side from seats where code=?').get(code)
    sql('insert into seats values(?,?,?,1)').run(id,code,host.side==='red'?'black':'red')
    const state=rules.startChess(clock())
    sql("update rooms set phase='playing',state=?,deadline=?,started_at=? where code=?").run(JSON.stringify(state),state.turnDeadlineAt,state.turnStartedAt,code)
   }else{
    // Leave storage available for existing games. Never evict player history on admission.
    if(sql("select 1 from rooms where rowid>=10000 limit 1").get()||
       db.prepare("select page_count * page_size as bytes from pragma_page_count(),pragma_page_size()").get().bytes>=256*1024*1024)
     throw Error('對戰儲存容量已達開房上限')
    code=randomBytes(8).toString('hex')
    sql("insert into rooms(code,quick,phase) values(?,?,'waiting')").run(code,Number(op==='quick'))
    sql('insert into seats values(?,?,?,1)').run(id,code,randomInt(2)?'red':'black')
   }
   return code
  })
 }
 function snapshot(id,code){
  const r=sql('select side,phase,state from seats join rooms using(code) where player=? and code=?').get(id,code)
  if(!r)throw Error('無此對局權限')
  return {code,side:r.side,phase:r.phase,state:JSON.parse(r.state),serverTime:clock()}
 }
 function save(code,state,player,request,intent){
  const end=rules.finished(state)
  const seq=state.actionSequence
  const entry={seq,side:state.side==='red'?'black':'red',kind:intent?.kind??'TIMEOUT',move:state.lastMove??null,result:state.match.resolutionResults?.[0]??null}
  sql('insert into actions values(?,?,?,?,?)').run(code,seq,player,request,JSON.stringify(entry))
  sql('update rooms set state=?,phase=?,deadline=? where code=?').run(JSON.stringify(state),end?'finished':'playing',end?null:state.turnDeadlineAt,code)
  if(end)sql('update seats set active=0 where code=?').run(code)
  return {code,seq,entry,events:[intent?'action.resolved':'turn.timeout',end?'match.finished':'turn.started']}
 }
 function expire(code,now){
  const row=sql('select state from rooms where code=? and deadline<=?').get(code,now)
  if(!row)return []
  let state=JSON.parse(row.state)
  const changes=[]
  while(!rules.finished(state)&&state.turnDeadlineAt<=now){
   state=rules.resolveTurn(state,state.side,null,state.turnDeadlineAt)
   changes.push(save(code,state,null,null,null))
  }
  return changes
 }
 function act(id,{code,request,version,intent}){
  return transaction(()=>{
   const view=snapshot(id,code)
   const expired=expire(code,clock())
   if(expired.length)return expired
   if(sql('select 1 from actions where code=? and player=? and request=?').get(code,id,request))return []
   if(!view.state||version!==view.state.actionSequence)throw Error('對局版本已更新')
   const now=clock()
   if(now>=view.state.turnDeadlineAt)return expire(code,now)
   const next=rules.resolveTurn(view.state,view.side,intent,now)
   return [save(code,next,id,request,intent)]
  })
 }
 function history(id,code,after){
  return sql('select entry from actions join seats using(code) where seats.player=? and code=? and seq>? order by seq limit 64').all(id,code,after).map(r=>JSON.parse(r.entry))
 }
 function rememberPlayer(id,name){
  if(name)sql('insert into private_player_names values(?,?) on conflict(player) do update set name=excluded.name where name<>excluded.name').run(id,name)
 }
 return {lobby,snapshot,act,history,rememberPlayer,records:privateRecords.bind(null,db),restore:id=>active(id)?.code??sql('select code from seats where player=? order by rowid desc limit 1').get(id)?.code,
  nextDeadline:()=>sql('select min(deadline) as d from rooms where deadline is not null').get().d,
  drain:()=>transaction(()=>sql('select code from rooms where deadline<=? order by deadline limit 64').all(clock()).flatMap(r=>expire(r.code,clock()))),
  queryCount:()=>queryCount,close:()=>db.close()}
}
