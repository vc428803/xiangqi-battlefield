import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import pg from 'pg'
import {rolldown} from 'rolldown'
import {peakRooms} from '../../server/peak-rooms.mjs'
import {postgresRecords} from '../../server/player-records.mjs'
import {readStones} from '../../server/spirit-stones.mjs'
import {verifyStoneUpgrade} from './test-spirit-stones.mjs'
const db=new pg.Pool({host:'127.0.0.1',port:Number(process.argv[2]),user:'dao_test_admin',database:'postgres'})
const bundle=await rolldown({input:new URL('../../src/game/online/turn.ts',import.meta.url).pathname.replace(/^\/(\w:)/,'$1'),platform:'node'})
const {output}=await bundle.generate({format:'es'});await bundle.close()
const rules=await import('data:text/javascript;base64,'+Buffer.from(output[0].code).toString('base64'))
const rooms=peakRooms(db,rules)
async function field(q,args){return (await db.query(q,args)).rows[0].v}
async function as(n,q,args=[]){
 const c=await db.connect()
 try{
  await c.query('begin')
  await c.query("select set_config('request.jwt.claim.sub',fixture_player($1)::text,true)",[n])
  await c.query('set local role authenticated')
  const r=await c.query(q,args);await c.query('commit');return r.rows[0]?.v
 }catch(e){await c.query('rollback');throw e}finally{c.release()}
}

try{
 await verifyStoneUpgrade(db,rules)
 const area=await field('select test_peak(17) v'),other=await field('select test_peak(18) v')
 const enter=n=>as(n,'select dao_enter_peak($1) v',[area])
 await assert.rejects(enter(901))
 await db.query('update dao_peak.policy set enabled=true')
 const id=await enter(901)
 const ticket=()=>field('select ticket v from dao_peak.applications where player=fixture_player(901)')
 const initial=await ticket()
 await assert.rejects(as(901,'select dao_enter_peak($1)',[other]))
 await as(901,'select dao_cancel_peak($1)',[area]);await enter(901);assert.equal(await ticket(),initial)
 await Promise.all(Array.from({length:99},(_,i)=>enter(902+i)))
 await db.query("update dao_peak.pools set opens=now()-interval '5 min',closes=now(),draw_after=now(),expires=now()+interval '5 min' where id=$1",[id])
 assert.equal((await as(901,'select dao_peak_status($1) v',[area])).awaitingWorker,true)
 assert.ok((await rooms.nextWorkDelay())<=0)
 await Promise.all([rooms.tick(),rooms.tick(),rooms.tick()])
 const games=(await db.query('select * from dao_peak.matches where pool=$1',[id])).rows
 assert.ok(Number.isFinite(await rooms.nextWorkDelay()))
 assert.equal(games.length,10);assert.equal(new Set(games.flatMap(m=>[m.red,m.black])).size,20)
 const outcomes=await Promise.all(Array.from({length:100},(_,i)=>as(901+i,'select dao_peak_status($1) v',[area])))
 assert.equal(outcomes.filter(x=>x.status==='lost').length,80)
 assert.equal(outcomes.filter(x=>x.status==='selected').length,20)
 assert.ok(outcomes.every(x=>!x.awaitingWorker))
 const prior=games[3]
 await rooms.act(prior.red,{code:prior.id,version:0,request:'old-reward',intent:{kind:'RESIGN'}})
 const priorReceipt=()=>readStones(db,prior.black,new URLSearchParams({mode:'peak',match:prior.id}))
 const oldReward=await priorReceipt()
 assert.ok(oldReward.amount>=1&&oldReward.amount<=5)
 const playGate=readFileSync(new URL('../../supabase/migrations/202612130001_peak_rewards_require_play.sql',import.meta.url),'utf8')
 await db.query(playGate)
 await db.query(playGate)
 assert.deepEqual(await priorReceipt(),oldReward)
 const m=games[0],code=m.id
 assert.equal((await rooms.snapshot(m.red,code)).mountainId,area)
 const action={code,version:0,request:'first',intent:{kind:'MOVE',pieceId:'red-SOLDIER-0',to:{column:0,row:5}}}
 await assert.rejects(rooms.act(m.black,action))
 await Promise.all([rooms.act(m.red,action),rooms.act(m.red,action)])
 assert.equal((await rooms.snapshot(m.black,code)).state.actionSequence,1)
 const restored=peakRooms(db,rules);assert.deepEqual((await restored.snapshot(m.red,code)).state,(await rooms.snapshot(m.black,code)).state)
 await db.query("update dao_peak.matches set deadline=now(),state=jsonb_set(state,'{turnDeadlineAt}',to_jsonb(floor(extract(epoch from now())*1000)::bigint)) where id=$1",[code])
 await Promise.all([restored.tick(),rooms.tick()])
 const done=(await db.query('select * from dao_peak.matches where id=$1',[code])).rows[0]
 assert.equal(done.winner,m.red);assert.equal(done.end_reason,'timeout');assert.ok(done.ended_at)
 assert.equal((await restored.history(m.black,code,0)).length,2)
 await assert.rejects(enter(901))
 assert.equal(await field('select count(*)::int v from dao_peak.matches where pool=$1',[id]),10)
 assert.equal(await field("select (dao_peak.next_draw('2026-11-29 23:59:59+08',5)='2026-11-30 00:00:00+08') v"),true)
 // Play legal intents through the authoritative adapter until a non-timeout result.
 const captureGame=games[2]
 const captureMoves=[['red-CANNON-1',1,0],['black-ADVISOR-3',4,1],['red-CANNON-1',4,0]]
 for(const [version,[pieceId,column,row]] of captureMoves.entries()){
  const player=version%2?captureGame.black:captureGame.red
  const action={code:captureGame.id,request:'capture-'+version,version,intent:{kind:'MOVE',pieceId,to:{column,row}}}
  if(version===2){
   await db.query("alter table dao_game.stone_rewards add constraint fixture_failure check (false) not valid")
   try{
    await assert.rejects(rooms.act(player,action),{code:'23514'})
    assert.equal((await rooms.snapshot(player,action.code)).phase,'playing')
    assert.equal((await rooms.history(player,action.code,0)).length,2)
    assert.equal((await readStones(db,player,new URLSearchParams())).balance,'0')
   }finally{await db.query('alter table dao_game.stone_rewards drop constraint fixture_failure')}
  }
  const responses=await Promise.all([rooms.act(player,action),rooms.act(player,action)])
  assert.equal(responses.flat().length,1)
  assert.deepEqual(await rooms.act(player,action),[])
 }
 const captured=(await db.query('select * from dao_peak.matches where id=$1',[captureGame.id])).rows[0]
 assert.equal(captured.finished,true);assert.equal(captured.winner,captureGame.red);assert.equal(captured.end_reason,'general-captured')
 assert.equal(captured.state.lastMove.capture,'black-GENERAL-4')
 assert.deepEqual(captured.state.match.pieces.find(p=>p.id==='red-CANNON-1').position,{column:4,row:0})
 assert.ok(!captured.state.match.pieces.some(p=>p.id==='black-GENERAL-4'))
 console.log('PostgreSQL persisted general capture in three plies; duplicate requests did not settle twice.')
 const normal=games[1]
 let state=(await rooms.snapshot(normal.red,normal.id)).state
 while(!rules.finished(state)){
  assert.equal(state.match.ruleset_version,rules.chessVersion)
  const side=state.side,home=side==='red'?9:0,back=state.actionSequence%4>=2
  const intent={kind:'MOVE',pieceId:side+'-HORSE-1',to:{column:back?1:2,row:back?home:side==='red'?7:2}}
  assert.ok(state.actionSequence<8)
  await rooms.act(normal[side],{code:normal.id,request:'normal-'+state.actionSequence,version:state.actionSequence,intent})
  state=(await rooms.snapshot(normal[side],normal.id)).state
 }
 assert.ok(state.match.result);assert.equal(state.timeoutLoser,null)
 for(const [match,winner] of [[m,null],[captureGame,captureGame.red],[normal,null]]){
  const entries=(await db.query("select player,amount from dao_game.stone_rewards where mode='peak' and match_id=$1",[match.id])).rows
  assert.equal(entries.length,winner?1:0)
  if(winner){
   assert.equal(entries[0].player,winner)
   assert.ok(entries[0].amount>=1&&entries[0].amount<=5)
   assert.equal((await readStones(db,match.black,new URLSearchParams({mode:'peak',match:match.id}))).amount,null)
  }
 }
 console.log('Peak rewards: prior receipt preserved; capture credited only the winner once; one-sided timeout and draws earned no stones.')
 const result=(await db.query('select winner,end_reason,finished from dao_peak.matches where id=$1',[normal.id])).rows[0]
 assert.equal(result.finished,true);assert.equal(result.end_reason,state.match.result.criterion)
 assert.equal(result.winner,normal[state.match.result.winner.toLowerCase()]??null)
 for(const [player,match,outcome,reason] of [[m.red,m,'W','timeout'],[captureGame.black,captureGame,'L','general-captured'],[normal.red,normal,'D','repetition']]){
  const rows=(await postgresRecords(db,player,'peak',null)).page
  const row=rows.find(r=>r.key==='peak:'+match.id)
  assert.ok(row?.opponent&&row.mountain&&row.ended>=row.started)
  assert.equal(row.outcome,outcome);assert.equal(row.reason,reason)
  assert.ok(row.plies>0)
  assert.ok(!(await postgresRecords(db,player,'peak',row)).page.some(r=>r.key===row.key))
 }
 console.log('Simulated normal match: '+state.actionSequence+' legal actions, '+result.end_reason+', '+state.match.result.winner)
 console.log('Peak lifecycle passed: 100 registrations, 20 selected, 80 unsuccessful, 10 immutable slots, stable ticket, concurrent workers, restored board, duplicate action, first timeout and personal settlement.')
}finally{await db.end()}
