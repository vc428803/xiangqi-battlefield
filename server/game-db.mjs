import {join,resolve} from 'node:path'
import pg from 'pg'
import {localCluster,localPassword} from './local-postgres.mjs'
import {postgresRecords} from './player-records.mjs'
import {readStones} from './spirit-stones.mjs'

export async function connectGameDatabase(root,session,password){
 const {data,port}=localCluster(root,session)
 const credential=join(root,session,'runtime.credential')
 // Never fall back to a maintenance credential, pgpass, or PGPASSWORD.
 const pool=new pg.Pool({host:'127.0.0.1',port,database:'dao_peak_test',user:'dao_game_runtime',
  password:password??(()=>localPassword(credential)),ssl:false,max:8,connectionTimeoutMillis:5000,
  application_name:'dao-game-runtime',
  async onConnect(client){
   const {rows:[r]}=await client.query(`select current_database() db,inet_server_port() port,
    dao_acceptance.runtime_directory() directory, current_user=session_user and rolname='dao_game_runtime'
    and not (rolsuper or rolbypassrls or rolcreaterole or rolcreatedb or rolreplication or rolinherit)
    and not exists(select from pg_roles other where other.oid<>r.oid and pg_has_role(r.oid,other.oid,'MEMBER')
     and (other.rolname not in ('anon','authenticated') or other.rolsuper or other.rolbypassrls
      or other.rolcreaterole or other.rolcreatedb or other.rolreplication))
    and not exists(select from pg_auth_members where member=r.oid and admin_option)
    and not has_any_column_privilege(r.oid,'dao_game.stone_rewards','INSERT,UPDATE')
    and not has_any_column_privilege(r.oid,'dao_game.stone_wallets','INSERT,UPDATE')
    and not has_table_privilege(r.oid,'dao_game.stone_rewards','DELETE,TRUNCATE')
    and not has_table_privilege(r.oid,'dao_game.stone_wallets','DELETE,TRUNCATE') as safe
    from pg_roles r where rolname=current_user`)
   if(!r?.safe||resolve(r.directory)!==resolve(data)||r.db!=='dao_peak_test'||r.port!==port)
    throw Error('Unsafe local game runtime identity or privileges')
  },
 })
 try{await pool.query('select 1 from dao_acceptance.own_results limit 0');return pool}
 catch(error){await pool.end();throw error}
}

// Only the verified player ID enters this transaction. SET LOCAL disappears
// before the connection is reused, including after a query error.
async function playerRead(pool,player,read){
 const client=await pool.connect()
 let discard=false
 try{
  await client.query('begin read only')
  await client.query("select set_config('request.jwt.claim.sub',$1,true)",[player])
  const result=await read(client)
  await client.query('commit')
  return result
 }catch(error){
  try{await client.query('rollback')}catch{discard=true}
  throw error
 }finally{client.release(discard)}
}

export const gameRecords=(pool,player,mode,cursor)=>playerRead(pool,player,
 client=>postgresRecords(client,player,mode,cursor,true))
export const gameStones=(pool,player,params)=>playerRead(pool,player,
 client=>readStones(client,player,params))
