import assert from 'node:assert/strict'
import pg from 'pg'
import {rolldown} from 'rolldown'
import {fileURLToPath} from 'node:url'
import {peakRooms} from '../../server/peak-rooms.mjs'

// The injected clock exists exclusively in this clone of the synthetic fixture database.
const db=new pg.Pool({host:'127.0.0.1',port:Number(process.argv[2]),database:'dao_midnight_test',user:'dao_test_admin'})
const source=fileURLToPath(new URL('../../src/game/online/turn.ts',import.meta.url))
const bundle=await rolldown({input:source,platform:'node'})
const {output}=await bundle.generate({format:'es'});await bundle.close()
const rules=await import('data:text/javascript;base64,'+Buffer.from(output[0].code).toString('base64'))
const clockSQL=q=>q.replaceAll('clock_timestamp()','public.fixture_clock()')
const clockDB={query:(q,args)=>db.query(clockSQL(q),args),async connect(){
 const client=await db.connect()
 return {query:(q,args)=>client.query(clockSQL(q),args),release:()=>client.release()}
}}
const roomService=()=>peakRooms(clockDB,rules)
const time=t=>db.query('update fixture_time set ts=$1',[t+'+08'])
async function enter(i){
 const c=await db.connect()
 try{await c.query('begin');await c.query("select set_config('request.jwt.claim.sub',fixture_player($1)::text,true)",[i])
  const {rows}=await c.query('select dao_enter_peak(test_peak(9)) id');await c.query('commit');return rows[0].id
 }catch(e){await c.query('rollback');throw e}finally{c.release()}
}
try{
 assert.equal((await db.query('select current_database() d')).rows[0].d,'dao_midnight_test')
 await db.query('truncate dao_peak.applications,dao_peak.seats,dao_peak.actions,dao_peak.matches,dao_peak.entries,dao_peak.pools,dao_peak.days')
 await db.query('create table fixture_time(ts timestamptz);insert into fixture_time values(now());create function public.fixture_clock() returns timestamptz language sql stable as $$select ts from public.fixture_time$$')
 for(const fn of ['public.dao_enter_peak(text)','dao_peak.draw(uuid)','dao_peak.start_match()']){
  const ddl=(await db.query('select pg_get_functiondef($1::regprocedure) ddl',[fn])).rows[0].ddl
  await db.query(clockSQL(ddl))
 }
 const open=async(signup,draw)=>{
  await time(signup);const pool=await enter(1001);assert.equal(await enter(1002),pool)
  await time(draw);await roomService().tick()
  return (await db.query('select * from dao_peak.matches where pool=$1',[pool])).rows[0]
 }
 const match=await open('2026-11-29 23:54:50','2026-11-29 23:59:48')
 assert.ok(match)
 await time('2026-11-29 23:59:58')
 await roomService().act(match.red,{code:match.id,version:0,request:'before-midnight',intent:{kind:'MOVE',pieceId:'red-SOLDIER-0',to:{column:0,row:5}}})
 await time('2026-11-30 00:00:03')
 const restored=await roomService().snapshot(match.black,match.id)
 assert.equal(restored.state.actionSequence,1);assert.equal(restored.state.turnDeadlineAt,Date.parse('2026-11-30T00:02:58+08:00'))
 await roomService().act(match.black,{code:match.id,version:1,request:'after-midnight',intent:{kind:'MOVE',pieceId:'black-SOLDIER-0',to:{column:0,row:4}}})
 await time('2026-11-30 00:03:03');await roomService().tick();await roomService().tick()
 const done=(await db.query("select day::text,started_at,ended_at,winner from dao_peak.matches where id=$1",[match.id])).rows[0]
 assert.equal(done.day,'2026-11-29');assert.equal(done.winner,match.black)
 assert.equal(done.ended_at.toISOString(),new Date('2026-11-30T00:03:03+08:00').toISOString())
 for(const [start,draw,end] of [['00:04','00:05','00:08'],['00:09','00:10','00:13'],['00:14','00:15','00:18'],['00:19','00:20','00:23']]){
  await open('2026-11-30 '+start+':00','2026-11-30 '+draw+':00')
  await time('2026-11-30 '+end+':00');await roomService().tick()
 }
 await db.query("update dao_peak.policy set personal_daily_limit=3")
 await assert.rejects(enter(1001),/Personal quota exhausted/)
 const counts=(await db.query('select day::text,count(*)::int n from dao_peak.matches group by day order by day')).rows
 assert.deepEqual(counts,[{day:'2026-11-29',n:1},{day:'2026-11-30',n:4}])
 assert.equal((await db.query('select count(*)::int n from dao_peak.actions where match_id=$1',[match.id])).rows[0].n,3)
 console.log('MIDNIGHT PASS: started 23:59:48, red at 23:59:58, restored and black at 00:00:03, timeout 00:03:03. Original day 1 slot; next day 4 completed with no personal cap; restored cap rejects next entry.')
}finally{await db.end()}
