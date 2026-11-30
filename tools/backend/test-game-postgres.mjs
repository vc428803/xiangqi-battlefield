
import assert from 'node:assert/strict'
import {randomUUID} from 'node:crypto'
import {rolldown} from 'rolldown'
import {postgresPrivate} from '../../server/postgres-private.mjs'
import {postgresRecords} from '../../server/player-records.mjs'
import {importPrivate} from './import-private.mjs'
import {checkGameSocket} from './test-game-socket.mjs'
import {checkSpiritStones} from './test-spirit-stones.mjs'
import {backupPostgres} from './backup-game-postgres.mjs'
import {checkPeakBackup} from './check-peak-backup.mjs'
import {appendFileSync,copyFileSync,mkdtempSync,writeFileSync} from 'node:fs'
import {dirname,join,resolve} from 'node:path'
import {DatabaseSync} from 'node:sqlite'

export async function checkGameDatabase(db,archive){
 const bundle=await rolldown({input:'src/game/online/turn.ts',platform:'node'})
 const {output}=await bundle.generate({format:'es'});await bundle.close()
 const rules=await import('data:text/javascript;base64,'+Buffer.from(output[0].code).toString('base64'))
 let now=1000
 const rooms=postgresPrivate(db,rules,()=>now,180_000) // Archived room created with the previous default.
 if(archive){
  const counts=await importPrivate(db,archive)
  const {rows:before}=await db.query('select mode,match_id,player,ruleset_version,outcome,plies from dao_game.player_results order by player,match_id')
  assert.deepEqual(await importPrivate(db,archive),counts)
  assert.deepEqual((await db.query('select mode,match_id,player,ruleset_version,outcome,plies from dao_game.player_results order by player,match_id')).rows,before)
  const players=[...new Set(before.filter(row=>row.mode==='private').map(row=>row.player))]
  for(const player of players){
   const results=before.filter(row=>row.player===player && row.mode==='private' && row.ruleset_version===rules.chessVersion)
   const {summary}=await postgresRecords(db,player,'private',null)
   assert.equal(summary.count,results.length)
   assert.equal(summary.wins,results.filter(row=>row.outcome==='W').length)
   assert.equal(summary.losses,results.filter(row=>row.outcome==='L').length)
   assert.equal(summary.draws,results.filter(row=>row.outcome==='D').length)
  }
  const sqlite=new DatabaseSync(archive,{readOnly:true})
  try{
   for(const row of sqlite.prepare('select s.player,s.side,r.code,r.state from rooms r join seats s using(code) where phase=?').iterate('finished')){
    const t=JSON.parse(row.state)
    const pg=before.find(p=>p.player===row.player&&p.match_id===row.code)
    if(!t.timeoutLoser&&!t.match.result)continue
    assert.ok(pg)
    assert.equal(pg.ruleset_version,t.match.ruleset_version)
    assert.equal(pg.plies,t.actionSequence)
    const winner=t.timeoutLoser?(t.timeoutLoser==='red'?'black':'red'):t.match.result.winner.toLowerCase()
    assert.equal(pg.outcome,winner==='draw'?'D':winner===row.side?'W':'L')
    if(pg.ruleset_version!==rules.chessVersion)assert.ok(!(await postgresRecords(db,row.player,'private',null)).page.some(p=>p.key==='private:'+row.code))
   }
  }finally{sqlite.close()}
  console.log('Archive imported twice, rooms, seats, outcome and history verified:',counts)
 }
 const a=randomUUID(),b=randomUUID(),stranger=randomUUID()
 await rooms.rememberPlayer(a,'測試甲');await rooms.rememberPlayer(b,'測試乙')
 const code=await rooms.lobby(a,'create')
 await assert.rejects(rooms.lobby(a,'join',code))
 await rooms.lobby(b,'join',code)
 const red=(await rooms.snapshot(a,code)).side==='red'?a:b,black=red===a?b:a
 const action={code,version:0,request:'first',intent:{kind:'MOVE',pieceId:'red-CANNON-1',to:{column:1,row:0}}}
 await assert.rejects(rooms.act(black,action))
 const reconnected=postgresPrivate(db,rules,()=>now,30_000)
 const duplicate=await Promise.all([reconnected.act(red,action),reconnected.act(red,action)])
 assert.equal(duplicate.flat().length,1)
 const previousClock=(await reconnected.snapshot(red,code)).state
 assert.equal(previousClock.turnDeadlineAt-previousClock.turnStartedAt,180_000)
 assert.equal(await reconnected.restore(black),code)
 assert.deepEqual((await rooms.snapshot(red,code)).state,(await reconnected.snapshot(black,code)).state)
 await assert.rejects(rooms.snapshot(stranger,code))
 assert.deepEqual(await rooms.history(stranger,code,0),[])
 now+=180000*5
 await Promise.all([rooms.drain(),reconnected.drain()])
 assert.equal((await rooms.snapshot(red,code)).state.timeoutLoser,'black')
 assert.equal((await rooms.history(black,code,0)).length,6)
 // Resuming an old room under a new host default keeps its original time budget.
 assert.equal((await rooms.snapshot(red,code)).state.turnStartedAt,1000+5*180_000)
 const first=await postgresRecords(db,red,'private',null)
 assert.deepEqual(first.summary,{count:1,wins:1,losses:0,draws:0,rate:1})
 assert.equal(first.page[0].reason,'timeout')
 assert.equal((await postgresRecords(db,red,'peak',null)).summary.count,0)
 const fastA=randomUUID(),fastB=randomUUID()
 const fast=await reconnected.lobby(fastA,'create')
 await reconnected.lobby(fastB,'join',fast)
 const opening=await reconnected.snapshot(fastA,fast)
 assert.equal(opening.state.turnDeadlineAt-now,30_000)
 now+=12_000
 const restored=await rooms.snapshot(fastB,fast)
 assert.equal(restored.state.turnDeadlineAt-now,18_000)
 const mover=opening.side==='red'?fastA:fastB
 await rooms.act(mover,{...action,code:fast})
 const moved=(await reconnected.snapshot(fastB,fast)).state
 assert.equal(moved.side,'black')
 assert.equal(moved.turnDeadlineAt,now+30_000)
 now=moved.turnDeadlineAt
 await rooms.drain()
 const expired=(await rooms.snapshot(fastA,fast)).state
 assert.equal(expired.actionSequence,2)
 assert.equal(expired.timeouts.black,1)
 assert.equal(expired.turnDeadlineAt,now+30_000)
 for(let i=0;i<21;i++){
  const c=await rooms.lobby(a,'quick')
  assert.equal(await rooms.lobby(b,'quick'),c)
  const result={code:c,version:0,request:'resign',intent:{kind:'RESIGN'}}
  assert.equal((await rooms.act(red,result)).length,1)
  assert.deepEqual(await rooms.act(red,result),[])
 }
 const pages=await postgresRecords(db,red,'private',null)
 assert.equal(pages.page.length,20)
 assert.deepEqual(pages.summary,{count:22,wins:1,losses:21,draws:0,rate:1/22})
 const tail=await postgresRecords(db,red,'private',pages.next)
 assert.equal(tail.page.length,2);assert.equal(tail.next,null)
 assert.equal(new Set([...pages.page,...tail.page].map(p=>p.key)).size,22)
 assert.equal((await postgresRecords(db,stranger,'private',null)).summary.count,0)
 assert.equal((await db.query('select count(*)::int n from dao_game.stone_rewards where player in ($1,$2)',[a,b])).rows[0].n,0)
 await checkSpiritStones(db,rules)
 await checkGameSocket(db,rules)
 const backedUp=await backupPostgres(db)
 assert.ok(backedUp.tables>0)
 const dir=dirname(backedUp.file)
 const {rows:[{id}]}=await db.query('select system_identifier::text id from pg_control_system()')
 const proof=await checkPeakBackup(dir,id)
 assert.equal(proof.tables.length,backedUp.tables)
 await assert.rejects(checkPeakBackup(dir,(BigInt(id)+1n).toString()),/specified game cluster/)
 const fixture=mkdtempSync(join(resolve('.local-ai/dao-postgres-tests'),'backup-negative-'))
 writeFileSync(join(fixture,'verified.json'),JSON.stringify({database:'dao_peak_test',tables:proof.tables}))
 await assert.rejects(checkPeakBackup(fixture,id),/specified game cluster/)
 copyFileSync(join(dir,'verified.json'),join(fixture,'verified.json'))
 copyFileSync(backedUp.file,join(fixture,'game.dump'))
 appendFileSync(join(fixture,'game.dump'),'altered test copy')
 await assert.rejects(checkPeakBackup(fixture,id),/SHA-256 mismatch/)
 console.log('Verified source identity and dump digest; foreign, unattributed and modified test archives were rejected.')
 console.log('Isolated PostgreSQL dump restored, all '+backedUp.tables+' table fingerprints matched.')
 console.log('PostgreSQL private admission, reconnect, concurrent duplicate, timeout, resignation, equal-time pagination and mode isolation passed.')
}
