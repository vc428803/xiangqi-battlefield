
import {DatabaseSync} from 'node:sqlite'
import {readFileSync,writeFileSync,mkdirSync} from 'node:fs'
import {resolve,dirname} from 'node:path'
import {connectPeakCluster} from './peak-cluster.mjs'
import {backupPostgres} from './backup-game-postgres.mjs'
import {backupPrivate} from './backup-private.mjs'
import {importPrivate} from './import-private.mjs'
import {activationFile,gameSession} from '../../server/local-game-config.mjs'

const session=process.env.DAO_PEAK_SESSION
const backupOnly=process.argv.includes('--backup-only')
const pool=await connectPeakCluster(resolve('.local-ai/peak-acceptance'),session,{verifyGameSchema:!backupOnly})
try{
 const backupDir=resolve('.local-ai/peak-acceptance',session,'cutover-backups')
 if(backupOnly)console.log(await backupPostgres(pool,backupDir))
 else if(gameSession()){
  if(gameSession()!==session)throw Error('A different local cluster is already active')
  console.log('This cluster is already selected.')
 }else{
  const lock=new DatabaseSync(resolve('.local-ai/pvp/host.sqlite'))
  let source
  try{
   // The old private arena holds this lock throughout its lifetime.
   lock.exec('begin exclusive')
   const sourcePath=resolve('.local-ai/pvp/matches.sqlite')
   // Open the existing source without CREATE, then reserve its single writer slot.
   source=new DatabaseSync(sourcePath,{readOnly:true})
   source.close()
   source=new DatabaseSync(sourcePath)
   source.exec('begin immediate')
   const postgres=await backupPostgres(pool,backupDir)
   const sqlite=await backupPrivate(backupDir)
   if(source.prepare("select 1 from rooms where phase='playing' and coalesce(json_extract(state,'$.match.ruleset_version'),'')<>'xiangqi-capture-v1' limit 1").get())
    throw Error('An unfinished legacy private match needs a preservation decision before cutover')
   if(!(await pool.query("select to_regclass('dao_game.private_rooms') present")).rows[0].present)
    await pool.query(readFileSync(resolve('supabase/migrations/202611290009_unified_game.sql'),'utf8'))
   const counts=await importPrivate(pool,sqlite.restored)
   // Applies only to future draws in this verified local database.
   await pool.query('alter table dao_peak.matches alter column turn_seconds set default 30')
   mkdirSync(dirname(activationFile),{recursive:true})
   writeFileSync(activationFile,JSON.stringify({session,postgres,sqlite:sqlite.backup,counts}),{flag:'wx'})
   console.log('Verified historical rows and selected the PostgreSQL host:',counts)
  }finally{source?.close();lock.close()}
 }
}finally{await pool.end()}
