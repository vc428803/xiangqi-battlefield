import assert from 'node:assert/strict'
import {randomUUID} from 'node:crypto'
import {readFileSync} from 'node:fs'
import {postgresPrivate} from '../../server/postgres-private.mjs'
import {postgresRecords} from '../../server/player-records.mjs'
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

 for(let i=0;i<2;i++){
  const code=await rooms.lobby(host,'create')
  await rooms.lobby(friend,'join',code)
  const intent={code,version:0,request:randomUUID(),intent:{kind:'RESIGN'}}
  const settlements=await Promise.all([rooms.act(friend,intent),rooms.act(friend,intent)])
  assert.equal(settlements.flat().length,1)
  assert.deepEqual(await wallet(host,{mode:'private',match:code}),{balance:'0',amount:null})
 }
 assert.deepEqual((await postgresRecords(db,host,'private',null)).summary,{count:2,wins:2,losses:0,draws:0,rate:1})
 assert.deepEqual((await postgresRecords(db,friend,'private',null)).summary,{count:2,wins:0,losses:2,draws:0,rate:0})
 assert.deepEqual((await wallet(host,{history:'1'})).entries,[])
 assert.equal(await amount(friend),0)
 console.log('Private rematches: two recorded wins/losses, duplicate settlements ignored, zero spirit stones.')
}

// The upgrade suite starts with migration 010 in a fresh isolated PostgreSQL database.
export async function verifyStoneUpgrade(db,rules){
 const host=randomUUID(),friend=randomUUID(),rooms=postgresPrivate(db,rules)
 async function open(){
  const code=await rooms.lobby(host,'create')
  await rooms.lobby(friend,'join',code)
  return code
 }
 const resign=code=>rooms.act(friend,{code,version:0,request:randomUUID(),intent:{kind:'RESIGN'}})
 const wallet=params=>readStones(db,host,new URLSearchParams(params))
 for(let i=0;i<22;i++)await resign(await open())
 const active=await open()
 const first=await wallet({history:'1'}),second=await wallet({history:'1',before:first.next})
 const entries=[...first.entries,...second.entries]
 assert.equal(first.entries.length,20);assert.equal(second.entries.length,2)
 assert.equal(new Set(entries.map(e=>e.id)).size,22)
 assert.equal(Number(first.balance),entries.reduce((sum,e)=>sum+e.amount,0))
 await db.query(readFileSync(new URL('../../supabase/migrations/202611290011_peak_only_stones.sql',import.meta.url),'utf8'))
 await resign(active)
 assert.deepEqual(await wallet({history:'1'}),first)
 assert.deepEqual(await wallet({history:'1',before:first.next}),second)
 assert.equal((await wallet({mode:'private',match:active})).amount,null)
 assert.equal((await postgresRecords(db,host,'private',null)).summary.wins,23)
 console.log('Upgrade: all 22 old private receipts and balance preserved; in-progress private match added only a win.')
}
