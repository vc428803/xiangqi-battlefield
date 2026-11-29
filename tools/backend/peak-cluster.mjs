import {existsSync,readFileSync,realpathSync} from 'node:fs'
import {join,resolve} from 'node:path'
import {execFile} from 'node:child_process'
import {promisify} from 'node:util'
import pg from 'pg'

// The local Windows user who provisioned this cluster owns its DPAPI credential.
// Return it directly to the database driver. Never include it in arguments or diagnostics.
async function localPassword(credential){
 const powershell=join(process.env.SystemRoot,'System32/WindowsPowerShell/v1.0/powershell.exe')
 const command="$ErrorActionPreference='Stop'; $s=Get-Content -Raw -LiteralPath $env:DAO_LOCAL_PG_CREDENTIAL | ConvertTo-SecureString; [Console]::Write(([PSCredential]::new('dao_peak_local',$s)).GetNetworkCredential().Password)"
 try{
  const {stdout}=await promisify(execFile)(powershell,['-NoProfile','-NonInteractive','-Command',command],{
   env:{...process.env,DAO_LOCAL_PG_CREDENTIAL:credential},windowsHide:true,timeout:5000,
  })
  if(stdout)return stdout
 }catch{ /* Do not propagate child-process output. */ }
 throw Error('Unable to unlock the selected local PostgreSQL credential')
}

// postmaster.pid provides the running port. Verify it again against the
// authenticated server before constructing an HTTP listener or a match worker.
export async function connectPeakCluster(root,session,{verifyGameSchema=true}={}){
 if(!/^session-[A-Za-z0-9]+$/.test(session??''))throw Error('Select an existing local DAO_PEAK_SESSION')
 const data=realpathSync(join(root,session,'data'))
 if(resolve(data)!==resolve(realpathSync(root),session,'data'))throw Error('Unexpected cluster directory')
 const [,recorded,,portText]=readFileSync(join(data,'postmaster.pid'),'utf8').split(/\r?\n/)
 const port=Number(portText)
 if(resolve(recorded)!==resolve(data)||!Number.isInteger(port)||port<1||port>65535)
  throw Error('Invalid local postmaster metadata')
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
