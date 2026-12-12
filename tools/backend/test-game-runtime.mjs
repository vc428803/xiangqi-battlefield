import {checkPostgresSync} from './test-postgres-sync.mjs'
import assert from 'node:assert/strict'
import {randomBytes,randomUUID} from 'node:crypto'
import {rolldown} from 'rolldown'
import {installRuntime} from './install-game-runtime.mjs'
import {connectGameDatabase,gameRecords,gameStones} from '../../server/game-db.mjs'
import {peakRooms} from '../../server/peak-rooms.mjs'
import {peakOperation} from '../../server/peak-api.mjs'
import {postgresPrivate} from '../../server/postgres-private.mjs'
import {checkComputerStoneClaimHttp,checkComputerStones} from './test-computer-stones.mjs'

// Called only with the fresh cluster created by test-peak-cluster.mjs.
export async function checkRuntime(admin,root,session,benchmark=false){
 const password=randomBytes(32).toString('hex')
 await admin.query('alter table dao_peak.matches disable trigger peak_victory_stones')
 try{
  await assert.rejects(installRuntime(admin,password),/peak-only reward migration/)
 }finally{await admin.query('alter table dao_peak.matches enable trigger peak_victory_stones')}
 await installRuntime(admin,password)
 await installRuntime(admin,password)
 const db=await connectGameDatabase(root,session,password)
 try{
  const {rows:[rights]}=await db.query(`select
   has_schema_privilege(current_user,'public','CREATE') public_ddl,
   has_table_privilege('auth.users','SELECT') auth_users,
   has_table_privilege('public.sect_members','UPDATE') membership_write,
   has_table_privilege('public.territories','UPDATE') territory_write,
   has_table_privilege('dao_game.player_results','SELECT') raw_results,
   has_any_column_privilege('dao_game.stone_rewards','INSERT,UPDATE') ledger_write,
   has_any_column_privilege('dao_game.stone_wallets','INSERT,UPDATE') wallet_write,
   pg_has_role(current_user,'dao_peak_local','SET') maintenance`)
  assert.ok(Object.values(rights).every(v=>v===false),JSON.stringify(rights))
  const bundle=await rolldown({input:'src/game/online/turn.ts',platform:'node'})
  const {output}=await bundle.generate({format:'es'});await bundle.close()
  const rules=await import('data:text/javascript;base64,'+Buffer.from(output[0].code).toString('base64'))
  const a={id:randomUUID(),name:'驗收甲'},b={id:randomUUID(),name:'驗收乙'}
  const rooms=postgresPrivate(db,rules)
  await rooms.rememberPlayer(a.id,a.name);await rooms.rememberPlayer(b.id,b.name)
  const room=await rooms.lobby(a.id,'create');await rooms.lobby(b.id,'join',room)
  await rooms.act(b.id,{code:room,version:0,request:randomUUID(),intent:{kind:'RESIGN'}})
  assert.equal((await gameRecords(db,a.id,'private',null)).summary.wins,1)
  const balance=async id=>Number((await gameStones(db,id,new URLSearchParams())).balance)
  assert.equal(await balance(a.id),0)

  const area=(await admin.query("select mountain_id from public.territories where territory_type='RESOURCE_ZONE' limit 1")).rows[0].mountain_id
  assert.equal((await peakOperation(db,null,'status',area)).status,'idle')
  const pool=await peakOperation(db,a,'enter',area)
  await peakOperation(db,a,'cancel',area)
  assert.equal(await peakOperation(db,a,'enter',area),pool)
  assert.equal(await peakOperation(db,b,'enter',area),pool)
  await admin.query(`update dao_peak.pools set opens=now()-interval '5 minutes',closes=now(),draw_after=now(),
   expires=now()+interval '5 minutes',day=(now() at time zone 'Asia/Taipei')::date where id=$1`,[pool])
  const peaks=peakRooms(db,rules)
  await peaks.tick()
  const {rows:[match]}=await admin.query('select id,red,black from dao_peak.matches where pool=$1',[pool])
  for(const player of [a,b]){
   const status=await peakOperation(db,player,'status',area)
   assert.equal(status.matchId,match.id)
   assert.equal(status.turn.seat,player.id===match.red?'red':'black')
   assert.equal(status.turn.active,'red')
   assert.equal(Date.parse(status.turn.deadline),(await peaks.snapshot(player.id,match.id)).state.turnDeadlineAt)
  }
  assert.equal((await peakOperation(db,null,'status',area)).turn,undefined)
  const moves=[['red-CANNON-1',1,0],['black-ADVISOR-3',4,1],['red-CANNON-1',4,0]]
  for(const [version,[pieceId,column,row]] of moves.entries()){
   const player=version===1?match.black:match.red
   const action={code:match.id,version,request:randomUUID(),intent:{kind:'MOVE',pieceId,to:{column,row}}}
   assert.equal((await peaks.act(player,action)).length,1)
   assert.deepEqual(await peaks.act(player,action),[])
  }
  const complete=await peakOperation(db,a,'status',area)
  assert.equal(complete.status,'finished')
  assert.equal(complete.turn,undefined)
  const stones=await balance(match.red)
  assert.ok(stones>=1&&stones<=5)
  assert.equal(await balance(match.black),0)
  assert.equal((await gameRecords(db,match.red,'peak',null)).summary.wins,1)
  assert.equal((await gameStones(db,match.red,new URLSearchParams({history:'1'}))).entries.length,1)
  assert.equal((await db.query('select * from dao_game.stone_rewards')).rowCount,0)
  assert.equal((await db.query('select * from dao_acceptance.own_results')).rowCount,0)
  if(benchmark)await checkPostgresSync(db,rules)
  const computerPlayer={id:randomUUID(),name:'驗收丙'}
  await peakOperation(db,computerPlayer,'enter',area)
  await peakOperation(db,computerPlayer,'cancel',area)
  await checkComputerStones(admin,db,match.red,match.black,stones)
  await checkComputerStoneClaimHttp(db,computerPlayer.id)
  console.log('Restricted login: private and peak settlement, single reward, player-scoped reads, and privilege exclusions passed.')
 }finally{await db.end()}
}
