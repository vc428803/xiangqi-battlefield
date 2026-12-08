
import {resolveAction} from './settlement.mjs'
import {withTransaction} from './transaction.mjs'
import {randomBytes,randomInt} from 'node:crypto'

// The same authoritative chess engine drives both modes. Only room admission and timeout policy differ.
export function postgresPrivate(pool,rules,clock=Date.now,newTurnMilliseconds=30_000,requireHost){
 async function joinWaitingRoom(client,player,code){
  const {rows:[host]}=await client.query("select s.player,s.side from dao_game.private_rooms r join dao_game.private_seats s using(code) where code=$1 and phase='waiting' for update of r",[code])
  if(!host)throw Error('房間無法加入')
  await requireHost?.(client,host.player)

  const turn=rules.startChess(clock(),newTurnMilliseconds)
  const side=host.side==='red'?'black':'red'
  await client.query('insert into dao_game.private_seats values($1,$2,$3,true)',[code,player,side])
  await client.query("update dao_game.private_rooms set phase='playing',state=$2,deadline=$3,started_at=$4 where code=$1",[code,turn,turn.turnDeadlineAt,turn.turnStartedAt])
  return code
 }

 async function createWaitingRoom(client,player,quick){
  const {rows:[capacity]}=await client.query('select exists(select from dao_game.private_rooms offset 9999 limit 1) as full')
  if(capacity.full)throw Error('對戰儲存容量已達開房上限')

  const code=randomBytes(8).toString('hex')
  await client.query("insert into dao_game.private_rooms(code,quick,phase) values($1,$2,'waiting')",[code,quick])
  await client.query('insert into dao_game.private_seats values($1,$2,$3,true)',[code,player,randomInt(2)?'red':'black'])
  return code
 }

 async function lobby(player,op,wanted){
  return withTransaction(pool, async c=>{
   // Serialise admissions, including an empty quick queue. Moves and reads never take this lock.
   await c.query("select pg_advisory_xact_lock(19794031,1)")
   await requireHost?.(c,player)
   if((await c.query('select 1 from dao_game.private_seats where player=$1 and active',[player])).rowCount)
    throw Error('已有對局，請繼續目前棋局')
   const quick=op==='quick'
   const code=quick
    ?(await c.query("select code from dao_game.private_rooms where quick and phase='waiting' order by ordinal limit 1")).rows[0]?.code
    :wanted

   if(op==='join'||code)return joinWaitingRoom(c,player,code)
   return createWaitingRoom(c,player,quick)
  })
 }
 async function snapshot(player,code,boardView=false){
  const state=boardView?"r.state - 'history' as state":"r.state"
  const r=(await pool.query('select code,s.side,r.phase,'+state+' from dao_game.private_rooms r join dao_game.private_seats s using(code) where code=$1 and s.player=$2',[code,player])).rows[0]
  if(!r)throw Error('無此對局權限')
  return {...r,serverTime:clock()}
 }
 async function save(c,code,state,side,intent,request,player,now){
  // The opening snapshot fixes the clock for this game, including after a host restart.
  const duration=state.turnDeadlineAt-state.turnStartedAt
  const {next,finished:end,entry,events}=resolveAction(rules,state,side,intent,now,undefined,duration)
  await c.query('insert into dao_game.private_actions values($1,$2,$3,$4,$5)',[code,entry.seq,player,request,entry])
  await c.query('update dao_game.private_rooms set phase=$2,state=$3,deadline=$4 where code=$1',[code,end?'finished':'playing',next,end?null:next.turnDeadlineAt])
  if(end)await c.query('update dao_game.private_seats set active=false where code=$1',[code])
  return {next,change:{code,seq:entry.seq,entry,events}}
 }
 async function expire(c,code,state,now){
  const changes=[]
  while(!rules.finished(state)&&state.turnDeadlineAt<=now){
   const {next,change}=await save(c,code,state,state.side,null,null,null,state.turnDeadlineAt)
   changes.push(change);state=next
  }
  return changes
 }
 function act(player,{code,request,version,intent}){
  return withTransaction(pool, async c=>{
   const room=(await c.query('select s.side,r.state,r.phase from dao_game.private_rooms r join dao_game.private_seats s using(code) where code=$1 and s.player=$2 for update of r',[code,player])).rows[0]
   if(!room)throw Error('無此對局權限')
   if((await c.query('select 1 from dao_game.private_actions where code=$1 and player=$2 and request=$3',[code,player,request])).rowCount)return []
   if(room.phase!=='playing'||room.state?.match.ruleset_version!==rules.chessVersion)throw Error('此對局無法行動')
   const now=clock()
   if(now>=room.state.turnDeadlineAt)return expire(c,code,room.state,now)
   if(version!==room.state.actionSequence)throw Error('對局版本已更新')
   return [(await save(c,code,room.state,room.side,intent,request,player,now)).change]
  })
 }
 const due="deadline is not null and phase='playing' and state#>>'{match,ruleset_version}'='xiangqi-capture-v1'"
 async function drain(){
  return withTransaction(pool, async c=>{
   const now=clock(),changes=[]
   const {rows}=await c.query('select code,state from dao_game.private_rooms where '+due+' and deadline<=$1 order by deadline limit 64 for update skip locked',[now])
   for(const row of rows)changes.push(...await expire(c,row.code,row.state,now))
   return changes
  })
 }
 return {lobby,snapshot,act,drain,
  async nextDeadline(){const d=(await pool.query('select min(deadline) d from dao_game.private_rooms where '+due)).rows[0].d;return d===null?null:Number(d)},
  async restore(player,resumeCode){
   const {rows:[seat]}=await pool.query(`select coalesce(
    (select code from dao_game.private_seats where player=$1 and active),
    (select code from dao_game.private_seats where player=$1 and code=$2)
   ) as code`,[player,resumeCode??null])
   return seat.code??undefined
  },
  async history(player,code,after){return (await pool.query('select entry from dao_game.private_actions a join dao_game.private_seats s using(code) where s.player=$1 and code=$2 and seq>$3 order by seq limit 64',[player,code,after])).rows.map(r=>r.entry)},
  async rememberPlayer(player,name){if(name)await pool.query('insert into dao_game.private_names values($1,$2) on conflict(player) do update set name=excluded.name where dao_game.private_names.name<>excluded.name',[player,name])}
 }
}
