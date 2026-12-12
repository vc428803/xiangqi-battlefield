import assert from 'node:assert/strict'
import {randomUUID} from 'node:crypto'
import {readFile} from 'node:fs/promises'
import {once} from 'node:events'
import {createServer} from 'node:http'
import {rolldown} from 'rolldown'
import {computerStonesApi} from '../../server/computer-stones.mjs'
import {computerStoneLedgerReady,gameStones} from '../../server/game-db.mjs'
import {withTransaction} from '../../server/transaction.mjs'

// Only called from test-game-runtime.mjs, against a disposable PostgreSQL cluster.
export async function checkComputerStones(admin,db,player,opponent,peakBalance){
 assert.equal(await computerStoneLedgerReady(db),false)
 await admin.query(await readFile(new URL('./computer-stones.sql',import.meta.url),'utf8'))
 assert.equal(await computerStoneLedgerReady(db),true)
 const missingProfile=randomUUID()
 const game=randomUUID(),sameDay=randomUUID(),nextDay=randomUUID()
 const otherGames=[randomUUID(),randomUUID(),randomUUID()]
 const asPlayer=(id,work)=>withTransaction(db,async client=>{
  await client.query("select set_config('request.jwt.claim.sub',$1,true)",[id])
  return work(client)
 })
 const credit=(client,match)=>client.query('select dao_game.credit_computer_victory($1) receipt',[match])
 const claim=async(id,match)=>(await asPlayer(id,c=>credit(c,match))).rows[0].receipt
 const denied={code:'42501'}
 await assert.rejects(credit(db,game),denied)
 await assert.rejects(claim(missingProfile,game),denied)
 await assert.rejects(asPlayer(player,async c=>{
  await c.query('set local role authenticated')
  return credit(c,game)
 }),denied)
 await assert.rejects(db.query('delete from dao_game.computer_stone_rewards'),denied)

 const expected={amount:1,balance:String(peakBalance+1)}
 assert.deepEqual(await claim(player,game),expected)
 const retry=await Promise.all([claim(player,game),claim(player,game),claim(player,sameDay)])
 assert.deepEqual(retry,[expected,expected,{amount:0,balance:expected.balance}])
 const competing=await Promise.all(otherGames.map(match=>claim(opponent,match)))
 assert.deepEqual(competing.map(row=>row.amount).sort(),[0,0,1])
 assert.ok(competing.every(row=>row.balance==='1'))

 const ownRows=await asPlayer(player,c=>c.query('select player, match_id from dao_game.computer_stone_rewards'))
 assert.deepEqual(ownRows.rows,[{player,match_id:game}])
 assert.equal((await db.query('select * from dao_game.computer_stone_rewards')).rowCount,0)
 const {rows:[valid]}=await admin.query(`select bool_and(award_day=(awarded_at at time zone 'Asia/Taipei')::date) correct_day,
  not exists(select from dao_game.computer_stone_rewards c join dao_game.stone_rewards p using(id)) distinct_ids
  from dao_game.computer_stone_rewards`)
 assert.deepEqual(valid,{correct_day:true,distinct_ids:true})

 // Age the test receipt to cross a Taiwan calendar boundary without changing system time.
 await admin.query(`update dao_game.computer_stone_rewards set
  award_day=award_day-1,awarded_at=awarded_at-interval '24 hours' where player=$1`,[player])
 assert.deepEqual(await claim(player,game),expected)
 assert.deepEqual(await claim(player,nextDay),{amount:1,balance:String(peakBalance+2)})
 assert.equal((await admin.query('select * from dao_game.computer_stone_rewards')).rowCount,3)
 console.log('Computer stones: shared balance and receipt sequence, one Taiwan-day reward, replay, account isolation, concurrent claims and restricted grants passed.')
}

export async function checkComputerStoneClaimHttp(db,player){
 const bundle=await rolldown({input:'src/game/online/computerVictory.ts',platform:'node'})
 const {output}=await bundle.generate({format:'es'});await bundle.close()
 const {verifyComputerVictory,maxComputerVictoryMoves}=await import('data:text/javascript;base64,'+Buffer.from(output[0].code).toString('base64'))
 const verifiedPlayer=token=>Promise.resolve(token==='isolated-computer-player'?{id:player}:null)
 const handler=computerStonesApi({authenticate:verifiedPlayer,pool:db,verifyWin:verifyComputerVictory,maxMoves:maxComputerVictoryMoves})
 const server=createServer((req,res)=>void handler(req,res,()=>{res.statusCode=404;res.end()}))
 server.listen(0,'127.0.0.1')
 await once(server,'listening')
 try{
  const moves=JSON.parse(await readFile(new URL('../../fixtures/computer-victory.json',import.meta.url),'utf8'))
  const matchId=randomUUID()
  const url='http://127.0.0.1:'+server.address().port+'/pvp/computer-stones'
  const claim=(body,token='isolated-computer-player')=>fetch(url,{method:'POST',
   headers:{Authorization:'Bearer '+token,'Content-Type':'application/json'},body:JSON.stringify(body)})
  assert.equal((await claim({matchId,moves},'invalid')).status,401)
  assert.equal((await claim({matchId,moves,winner:'RED'})).status,400)
  assert.equal((await claim({matchId,moves:moves.slice(0,-1)})).status,422)
  assert.equal((await gameStones(db,player,new URLSearchParams())).balance,'0')
  const won=await claim({matchId,moves})
  assert.equal(won.status,200,await won.clone().text())
  assert.deepEqual(await won.json(),{amount:1,balance:'1'})
  assert.deepEqual(await (await claim({matchId,moves})).json(),{amount:1,balance:'1'})
  assert.deepEqual(await (await claim({matchId:randomUUID(),moves})).json(),{amount:0,balance:'1'})
  const history=await gameStones(db,player,new URLSearchParams({history:'1'}),true)
  assert.equal(history.balance,'1')
  assert.equal(history.entries.length,1)
  assert.equal(history.entries[0].matchId,matchId)
  assert.equal(history.entries[0].mode,'computer')
  assert.equal(history.entries[0].amount,1)
  console.log('Computer stones HTTP: authentic red victory replay, forged/loss rejection, idempotency, wallet history and daily limit passed.')
 }finally{
  await new Promise(done=>server.close(done))
 }
}
