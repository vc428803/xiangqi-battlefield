import assert from 'node:assert/strict'
import pg from 'pg'
import {rolldown} from 'rolldown'
import {peakRooms} from '../../server/peak-rooms.mjs'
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
 await Promise.all([rooms.tick(),rooms.tick(),rooms.tick()])
 const games=(await db.query('select * from dao_peak.matches where pool=$1',[id])).rows
 assert.equal(games.length,10);assert.equal(new Set(games.flatMap(m=>[m.red,m.black])).size,20)
 const outcomes=await Promise.all(Array.from({length:100},(_,i)=>as(901+i,'select dao_peak_status($1) v',[area])))
 assert.equal(outcomes.filter(x=>x.status==='lost').length,80)
 assert.equal(outcomes.filter(x=>x.status==='selected').length,20)
 assert.ok(outcomes.every(x=>!x.awaitingWorker))
 const m=games[0],code=m.id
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
 const normal=games[1]
 let state=(await rooms.snapshot(normal.red,normal.id)).state
 while(!rules.finished(state)){
  const side=state.side,alive=state.match.pieces.filter(p=>p.alive)
  const intents=alive.filter(p=>p.faction===side).flatMap(p=>[
   ...alive.filter(enemy=>enemy.faction!==side).map(enemy=>({kind:'ATTACK',pieceId:p.id,targetId:enemy.id})),
   ...Array.from({length:90},(_,i)=>({kind:'MOVE',pieceId:p.id,to:{column:i%9,row:Math.floor(i/9)}}))])
  const intent=intents.find(i=>{try{rules.advance(state,side,i,state.turnStartedAt);return true}catch{return false}})
  assert.ok(intent);assert.ok(state.actionSequence<60)
  await rooms.act(normal[side],{code:normal.id,request:'normal-'+state.actionSequence,version:state.actionSequence,intent})
  state=(await rooms.snapshot(normal[side],normal.id)).state
 }
 assert.ok(state.match.result);assert.equal(state.timeoutLoser,null)
 const result=(await db.query('select winner,end_reason,finished from dao_peak.matches where id=$1',[normal.id])).rows[0]
 assert.equal(result.finished,true);assert.equal(result.end_reason,state.match.result.criterion)
 assert.equal(result.winner,normal[state.match.result.winner.toLowerCase()]??null)
 console.log('Simulated normal match: '+state.actionSequence+' legal actions, '+result.end_reason+', '+state.match.result.winner)
 console.log('Peak lifecycle passed: 100 registrations, 20 selected, 80 unsuccessful, 10 immutable slots, stable ticket, concurrent workers, restored board, duplicate action, first timeout and personal settlement.')
}finally{await db.end()}
