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
  const {rows:[state]}=await client.query(`select to_regclass('dao_game.stone_activation') ledger,
   exists(select from pg_trigger where tgrelid=to_regclass('dao_game.private_rooms') and tgname='private_victory_stones') private_trigger,
   exists(select from pg_trigger where tgrelid=to_regclass('dao_peak.matches') and tgname='peak_victory_stones' and tgenabled in ('O','A')) peak_trigger,
   exists(select from pg_constraint where conrelid=to_regclass('dao_game.stone_rewards') and conname='stone_rewards_peak_only') peak_only`)
  if(state.ledger && (!state.peak_trigger || state.peak_only===state.private_trigger)){
   throw Error('Unexpected ledger configuration; inspect the local schema before upgrading')
  }
  if(state.peak_only){
   console.log('Peak-only rewards already installed; existing balances retained.')
  }else{
   const backup=await backupPostgres(pool,join(root,session,'cutover-backups'))
   console.log('Verified restored local backup:',backup.file,'tables:',backup.tables)
   const files=state.ledger?['011_peak_only_stones']:['010_spirit_stones','011_peak_only_stones']
   // Publish the final policy in a single commit, including on a new installation.
   const statements=files.map(name=>{
    const sql=readFileSync(new URL('../../supabase/migrations/202611290'+name+'.sql',import.meta.url),'utf8')
    const body=/^begin;([\s\S]+)commit;\s*$/i.exec(sql)
    if(!body)throw Error('Expected one transactional migration: '+name)
    return body[1]
   })
   await client.query('begin;'+statements.join('\n')+'commit;')
   console.log('Only peak victories can earn new spirit stones.')
  }
 }finally{client.release(true)}
}finally{await pool.end()}
