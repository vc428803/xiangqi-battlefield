// Operator entry point for an approved migration of the selected local game database.
import {readFileSync} from 'node:fs'
import {join,resolve} from 'node:path'
import {gameSession} from '../../server/local-game-config.mjs'
import {backupPostgres} from './backup-game-postgres.mjs'
import {connectPeakCluster} from './peak-cluster.mjs'

if(process.argv.length!==3||process.argv[2]!=='--apply')throw Error('Local migration requires explicit --apply')
const session=gameSession()
if(!session)throw Error('No unified local game database selected')
const root=resolve('.local-ai/peak-acceptance')
const pool=await connectPeakCluster(root,session)
try{
 const client=await pool.connect()
 try{
  const {rows:[{owns}]}=await client.query('select pg_try_advisory_lock(19794031,10) owns')
  if(!owns)throw Error('Another wallet migration is in progress')
  if((await client.query("select to_regclass('dao_game.stone_activation') active")).rows[0].active){
   console.log('Ledger already installed; existing balances retained.')
  }else{
   const backup=await backupPostgres(pool,join(root,session,'cutover-backups'))
   console.log('Verified restored local backup:',backup.file,'tables:',backup.tables)
   const migration=readFileSync(new URL('../../supabase/migrations/202611290010_spirit_stones.sql',import.meta.url),'utf8')
   await client.query(migration)
   console.log('Local ledger enabled at',(await client.query('select enabled_at from dao_game.stone_activation')).rows[0].enabled_at)
  }
 }finally{client.release(true)}
}finally{await pool.end()}
