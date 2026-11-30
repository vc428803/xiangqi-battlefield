
import {execFile} from 'node:child_process'
import {promisify} from 'node:util'
import {mkdirSync,mkdtempSync,writeFileSync} from 'node:fs'
import {resolve,join} from 'node:path'
import {randomBytes} from 'node:crypto'
import assert from 'node:assert/strict'
import pg from 'pg'
import {fileSha256} from './check-peak-backup.mjs'

const run=promisify(execFile)
const ident=s=>'"'+s.replaceAll('"','""')+'"'
async function manifest(client){
 const {rows}=await client.query(`select n.nspname as ns,c.relname as tbl from pg_class c
  join pg_namespace n on n.oid=c.relnamespace where c.relkind='r' and n.nspname not like 'pg_%'
  and n.nspname<>'information_schema' order by 1,2`)
 const tables=[]
 for(const {ns,tbl} of rows){
  const {rows:[stats]}=await client.query('select count(*)::int count,encode(sha256(convert_to(coalesce(string_agg(h,\'\' order by h),\'\'),\'UTF8\')),\'hex\') digest from (select md5(to_jsonb(t)::text) h from '+ident(ns)+'.'+ident(tbl)+' t) s')
  tables.push({ns,tbl,...stats})
 }
 return tables
}
// Call only after connectPeakCluster authenticated and verified the actual loopback data directory.
export async function backupPostgres(pool,root=resolve('.local-ai/database-backups')){
 const client=await pool.connect()
 mkdirSync(root,{recursive:true})
 const dir=mkdtempSync(join(root,'postgres-')),file=join(dir,'game.dump')
 const restoreDb='dao_restore_'+randomBytes(8).toString('hex')
 const {host,port,database,user}=pool.options
 if(host!=='127.0.0.1'||database!=='dao_peak_test'||user!=='dao_peak_local'){client.release();throw Error('Only the verified local game cluster can be backed up')}
 const args=['-w','-h',host,'-p',String(port),'-U',user]
 try{
  await client.query('begin isolation level repeatable read read only')
  await client.query("set local time zone 'UTC'")
  const {rows:[{snap,...source}]}=await client.query(`select pg_export_snapshot() snap,
   system_identifier::text as "systemIdentifier",current_setting('server_version_num') as "serverVersion",
   transaction_timestamp() as "snapshotTime" from pg_control_system()`)
  const expected=await manifest(client)
  // The verified local pool may authenticate with a user-bound DPAPI credential.
  // libpq tools need the same credential, scoped to their child process only.
  const password=typeof pool.options.password==='function'?await pool.options.password():pool.options.password
  const child={windowsHide:true,env:password?{...process.env,PGPASSWORD:password}:process.env}
  await run('pg_dump',[...args,'-Fc','--snapshot='+snap,'-f',file,database],child)
  await client.query('commit')
  const dumpSha256=await fileSha256(file)
  await client.query('create database '+ident(restoreDb)+' template template0')
  // A dump can carry runtime grants. Keep restored copies maintenance-only.
  await client.query('revoke connect on database '+ident(restoreDb)+' from public')
  // On failure retain the isolated restore and dump for diagnosis. Never target an existing database.
  await run('pg_restore',[...args,'--exit-on-error','--single-transaction','-d',restoreDb,file],child)
  const restored=new pg.Client({host,port,user,password,database:restoreDb,ssl:false})
  try{
   await restored.connect();await restored.query("set time zone 'UTC'")
   assert.deepEqual(await manifest(restored),expected)
  }finally{await restored.end()}
  assert.equal(await fileSha256(file),dumpSha256,'Archive changed during restore verification')
  writeFileSync(join(dir,'verified.json'),JSON.stringify({format:2,database,source,dumpSha256,restoreDb,tables:expected},null,2),{flag:'wx'})
  return {file,restoreDb,tables:expected.length}
 }catch(error){await client.query('rollback');throw error}finally{client.release()}
}
