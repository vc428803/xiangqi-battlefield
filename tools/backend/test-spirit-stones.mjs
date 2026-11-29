import assert from 'node:assert/strict'
import {randomUUID} from 'node:crypto'
import {postgresPrivate} from '../../server/postgres-private.mjs'
import {readStones} from '../../server/spirit-stones.mjs'

export async function checkSpiritStones(db,rules){
 const host=randomUUID(),friend=randomUUID(),rooms=postgresPrivate(db,rules)
 const wallet=(id,params={})=>readStones(db,id,new URLSearchParams(params))
 const amount=async id=>Number((await wallet(id)).balance)
 assert.equal(await amount(host),0)
 const results=await db.query('select distinct dao_game.roll_stones() amount from generate_series(1,1024) order by amount')
 assert.deepEqual(results.rows.map(row=>row.amount),[1,2,3,4,5])
 const rights=await db.query(`select role from unnest(array['anon','authenticated']) role where
  has_schema_privilege(role,'dao_game','USAGE') or has_table_privilege(role,'dao_game.stone_wallets','SELECT,INSERT,UPDATE,DELETE')
  or has_table_privilege(role,'dao_game.stone_rewards','SELECT,INSERT,UPDATE,DELETE')
  or has_function_privilege(role,'dao_game.credit_match_victory()','EXECUTE')`)
 assert.equal(rights.rowCount,0)

 let sum=0
 for(let i=0;i<22;i++){
  const code=await rooms.lobby(host,'create')
  await rooms.lobby(friend,'join',code)
  const intent={code,version:0,request:randomUUID(),intent:{kind:'RESIGN'}}
  if(i===0){
   // Fail at the ledger write on an isolated database to verify the whole action rolls back.
   await db.query("alter table dao_game.stone_rewards add constraint fixture_failure check (false) not valid")
   try{
    await assert.rejects(rooms.act(friend,intent),{code:'23514'})
    assert.equal((await rooms.snapshot(host,code)).phase,'playing')
    assert.equal((await rooms.history(host,code,0)).length,0)
    assert.equal(await amount(host),0)
   }finally{await db.query('alter table dao_game.stone_rewards drop constraint fixture_failure')}
  }
  const settlements=await Promise.all([rooms.act(friend,intent),rooms.act(friend,intent)])
  assert.equal(settlements.flat().length,1)
  const receipt={mode:'private',match:code}
  const won=await wallet(host,receipt)
  assert.ok(won.amount>=1&&won.amount<=5)
  sum+=won.amount
  assert.equal(won.balance,String(sum))
  assert.equal((await wallet(friend,receipt)).amount,null)
  assert.deepEqual(await wallet(host,receipt),won)
 }
 const first=await wallet(host,{history:'1'})
 const next=await wallet(host,{history:'1',before:first.next})
 assert.equal(first.entries.length,20);assert.equal(next.entries.length,2)
 assert.equal(new Set([...first.entries,...next.entries].map(e=>e.id)).size,22)
 assert.equal(await amount(friend),0)
 console.log('Private rewards: zero initial balance, all five amounts, atomic rollback, concurrent duplicate, private receipts and 20+2 pagination passed.')
}
