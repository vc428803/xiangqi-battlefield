import {existsSync} from 'node:fs'
import {join,resolve} from 'node:path'
import pg from 'pg'
import {localCluster,localPassword} from '../../server/local-postgres.mjs'

// postmaster.pid provides the running port. Verify it again against the
// authenticated server before constructing an HTTP listener or a match worker.
export async function connectPeakCluster(root,session,{verifyGameSchema=true}={}){
 const {data,port}=localCluster(root,session)
 const credential=join(root,session,'candidate.credential')
 const password=process.platform==='win32'&&!process.env.PGPASSWORD&&existsSync(credential)?()=>localPassword(credential):undefined
 const pool=new pg.Pool({host:'127.0.0.1',port,database:'dao_peak_test',user:'dao_peak_local',ssl:false,password,
  max:8,connectionTimeoutMillis:4000})
 try{
  const {rows:[row]}=await pool.query(`select current_setting('data_directory') directory,
   current_database() db, inet_server_port() port,
   to_regprocedure('dao_acceptance.mirror_verified_player(uuid,text)') marker`)
  if(resolve(row.directory)!==resolve(data)||row.db!=='dao_peak_test'||row.port!==port||!row.marker)
   throw Error('Local acceptance database identity mismatch')
  // Fail closed on an old schema. Upgrading data requires a verified backup.
  if(verifyGameSchema)await pool.query('select ruleset_version,state,end_reason,ended_at,started_at from dao_peak.matches limit 0')
  return pool
 }catch(error){
  await pool.end()
  throw error
 }
}
