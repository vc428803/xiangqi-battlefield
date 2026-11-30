import assert from 'node:assert/strict'
import {execFileSync} from 'node:child_process'
import {checkGameDatabase} from './test-game-postgres.mjs'
import {checkRuntime} from './test-game-runtime.mjs'
import {randomBytes} from 'node:crypto'
import {copyFileSync,mkdirSync,mkdtempSync,readdirSync,readFileSync} from 'node:fs'
import {resolve,join} from 'node:path'
import {connectPeakCluster} from './peak-cluster.mjs'

const options=process.argv.slice(2)
const benchmark=options.includes('--sync-benchmark')
const archive=options.find(arg=>!arg.startsWith('--'))
const tests=resolve('.local-ai/dao-postgres-tests')
mkdirSync(tests,{recursive:true})
const cwd=mkdtempSync(join(tests,'lifecycle-'))
const root=join(cwd,'.local-ai','peak-acceptance')
process.env.PGPASSWORD=randomBytes(32).toString('hex')
await assert.rejects(connectPeakCluster(root,'../elsewhere'))
execFileSync(process.execPath,[resolve('tools/backend/peak-init.mjs')],{cwd,stdio:'inherit'})
const sessions=readdirSync(root)
assert.equal(sessions.length,1)
try{
 let previous
 for(let attempt=0;attempt<2;attempt++){
  const db=await connectPeakCluster(root,sessions[0])
  try{
   const record=(await db.query('select pg_postmaster_start_time() started,count(*) mountains from public.mountains')).rows[0]
   assert.equal(Number(record.mountains),104)
   if(attempt)assert.deepEqual(record,previous)
   previous=record
   if(attempt===1){
    await checkGameDatabase(db,archive)
    await checkRuntime(db,root,sessions[0],benchmark)
   }
  }finally{await db.end()}
 }
 if(archive){
  const host=join(cwd,'.local-ai','pvp')
  mkdirSync(host,{recursive:true})
  copyFileSync(resolve(archive),join(host,'matches.sqlite'))
  const migrate=resolve('tools/backend/migrate-game.mjs')
  const env={...process.env,DAO_PEAK_SESSION:sessions[0]}
  const run=()=>execFileSync(process.execPath,[migrate],{cwd,env,windowsHide:true,encoding:'utf8'})
  assert.match(run(),/Verified historical rows/)
  const marker=join(host,'postgres-cutover.json')
  const initial=readFileSync(marker,'utf8')
  assert.equal(JSON.parse(initial).session,sessions[0])
  assert.match(run(),/already selected/)
  assert.equal(readFileSync(marker,'utf8'),initial)
  const selected=await connectPeakCluster(root,sessions[0])
  try{
   const {rows}=await selected.query("select column_default from information_schema.columns where table_schema='dao_peak' and table_name='matches' and column_name='turn_seconds'")
   assert.equal(Number(rows[0].column_default),30)
  }finally{await selected.end()}
  console.log('Verified the cutover command and restart-safe selection on isolated copies.')
 }
 assert.deepEqual(readdirSync(root),sessions)
 console.log('Two independent application pools reused the same running cluster and database.')
}finally{
 execFileSync('pg_ctl',['-D',join(root,sessions[0],'data'),'-w','stop'],{stdio:'inherit'})
}
