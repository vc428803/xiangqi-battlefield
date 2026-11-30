import {createHash,createHmac,pbkdf2Sync,randomBytes} from 'node:crypto'
import {execFile} from 'node:child_process'
import {existsSync,readFileSync,writeFileSync} from 'node:fs'
import {join,resolve} from 'node:path'
import {pathToFileURL} from 'node:url'
import {localPassword} from '../../server/local-postgres.mjs'
import {connectGameDatabase} from '../../server/game-db.mjs'
import {gameSession} from '../../server/local-game-config.mjs'
import {backupPostgres} from './backup-game-postgres.mjs'
import {connectPeakCluster} from './peak-cluster.mjs'

// Only a verifier of a freshly generated, high-entropy ASCII password is sent
// in role DDL. No plaintext credential is included in SQL or process arguments.
function verifier(password){
 const salt=randomBytes(16), rounds=16384
 const salted=pbkdf2Sync(password,salt,rounds,32,'sha256')
 const sign=label=>createHmac('sha256',salted).update(label).digest()
 const stored=createHash('sha256').update(sign('Client Key')).digest('base64')
 return 'SCRAM-SHA-256$'+rounds+':'+salt.toString('base64')+'$'+stored+':'+sign('Server Key').toString('base64')
}

export async function installRuntime(admin,password){
 const client=await admin.connect()
 try{
  await client.query('begin')
  await client.query("set local lock_timeout='5s'")
  await client.query('select pg_advisory_xact_lock(19794031,12)')
  const {rows:[s]}=await client.query(`select current_database()='dao_peak_test' and current_user='dao_peak_local'
   and inet_server_addr()='127.0.0.1' and to_regprocedure('dao_acceptance.mirror_verified_player(uuid,text)') is not null as target,
   exists(select from pg_roles where rolname='dao_game_runtime') role_exists,
   to_regprocedure('dao_acceptance.runtime_directory()') is not null installed`)
  if(!s.target||s.role_exists!==s.installed)throw Error('Unexpected local runtime installation state')
  const {rows:[policy]}=await client.query(`select
   exists(select from pg_constraint where conrelid='dao_game.stone_rewards'::regclass
    and conname='stone_rewards_peak_only') as peak_only,
   exists(select from pg_trigger where tgrelid='dao_game.private_rooms'::regclass
    and tgname='private_victory_stones') as private_trigger,
   exists(select from pg_trigger where tgrelid='dao_peak.matches'::regclass
    and tgname='peak_victory_stones' and tgenabled in ('O','A')) as peak_trigger`)
  if(!policy.peak_only||policy.private_trigger||!policy.peak_trigger)
   throw Error('Apply the approved local peak-only reward migration before provisioning the game host')
  if(!s.installed){
   await client.query(readFileSync(new URL('./game-runtime.sql',import.meta.url),'utf8'))
   await client.query("alter role dao_game_runtime password '"+verifier(password)+"'")
  }
  await client.query('commit')
 }catch(error){await client.query('rollback');throw error}finally{client.release()}
}

async function prepareCredential(file){
 if(process.platform!=='win32')throw Error('This operator command requires Windows current-user DPAPI')
 if(existsSync(file))return localPassword(file)
 const password=randomBytes(32).toString('hex')
 const shell=join(process.env.SystemRoot,'System32/WindowsPowerShell/v1.0/powershell.exe')
 const script="$ErrorActionPreference='Stop'; $secret=ConvertTo-SecureString -AsPlainText -Force -String ([Console]::In.ReadToEnd()); [Console]::Write((ConvertFrom-SecureString $secret))"
 const encrypted=await new Promise((ok,fail)=>{
  const p=execFile(shell,['-NoProfile','-NonInteractive','-Command',script],{windowsHide:true,timeout:8000},
   (error,stdout)=>error?fail(Error('Unable to protect local runtime credential')):ok(stdout.trim()))
  p.stdin.on('error',()=>fail(Error('Unable to protect local runtime credential')))
  p.stdin.end(password)
 })
 if(!/^[0-9a-f]+$/i.test(encrypted))throw Error('Invalid DPAPI result')
 writeFileSync(file,encrypted,{flag:'wx',mode:0o600})
 return localPassword(file)
}

async function main(){
 if(process.argv.length!==3||process.argv[2]!=='--apply')throw Error('Explicit local --apply required')
 const session=gameSession()
 if(!session)throw Error('No selected unified local database')
 const root=resolve('.local-ai/peak-acceptance'),dir=join(root,session)
 const admin=await connectPeakCluster(root,session)
 try{
  const exists=(await admin.query("select 1 from pg_roles where rolname='dao_game_runtime'")).rowCount
  if(!exists){
   const backup=await backupPostgres(admin,join(dir,'cutover-backups'))
   console.log('Local backup restored and verified:',backup.tables,'tables')
  }else if(!existsSync(join(dir,'runtime.credential'))){
   throw Error('Existing runtime role has no saved local credential; no password was reset')
  }
  const password=await prepareCredential(join(dir,'runtime.credential'))
  await installRuntime(admin,password)
  const runtime=await connectGameDatabase(root,session)
  await runtime.end()
  console.log('Local least-privilege login verified')
 }finally{await admin.end()}
}
if(process.argv[1]&&pathToFileURL(resolve(process.argv[1])).href===import.meta.url)await main()
