import assert from 'node:assert/strict'
import {execFileSync} from 'node:child_process'
import {randomBytes,randomUUID} from 'node:crypto'
import {once} from 'node:events'
import {mkdirSync,mkdtempSync,readdirSync,unlinkSync,writeFileSync} from 'node:fs'
import {createServer} from 'node:net'
import {join,resolve} from 'node:path'
import {pathToFileURL} from 'node:url'
import {setTimeout as delay} from 'node:timers/promises'
import pg from 'pg'
import {build} from 'vite'
import {testSocketClient} from './test-socket-client.mjs'

const root=resolve('.local-ai/cloud-private-tests')
mkdirSync(root,{recursive:true})
const dir=mkdtempSync(join(root,'run-'))
const data=join(dir,'data'),initPassword=join(dir,'init.pass')
const buildDir=join(dir,'runtime')
await build({configFile:resolve('server/cloud-build.config.mjs'),
 build:{ssr:resolve('server/cloud-host.mjs'),outDir:buildDir}})
const {checkCloudDatabase,createCloudHost}=await import(pathToFileURL(join(buildDir,'cloud-host.js')).href)

async function sparePort(){
 const probe=createServer()
 await new Promise((ok,fail)=>probe.once('error',fail).listen(0,'127.0.0.1',ok))
 const port=probe.address().port
 await new Promise(ok=>probe.close(ok))
 return port
}

const port=await sparePort(),projectRef='isolatedcloudfixture'
assert.equal(projectRef.length,20)
const adminPassword=randomBytes(32).toString('hex')
const appPassword=randomBytes(32).toString('hex')
const env={SystemRoot:process.env.SystemRoot,PATH:process.env.PATH,TEMP:dir,TMP:dir,
 PGPASSWORD:adminPassword,PGSSLMODE:'disable',PGCLIENTENCODING:'UTF8'}
function run(bin,args){
 const options={env,cwd:dir,encoding:'utf8',windowsHide:true}
 if(bin==='pg_ctl')return execFileSync(bin,args,{...options,stdio:['ignore','inherit','inherit']})
 return execFileSync(bin,args,options).trim()
}
const psql=(...args)=>run('psql',['-X','-w','-h','127.0.0.1','-p',String(port),'-U','dao_cloud_fixture_admin',
 '-d','postgres','-v','ON_ERROR_STOP=1',...args])
const poolFor=(user,password)=>new pg.Pool({host:'127.0.0.1',port,database:'postgres',user,password,max:8})
const apply=file=>psql('-f',resolve(file))

writeFileSync(initPassword,adminPassword,{mode:0o600})
try{run('initdb',['-D',data,'-U','dao_cloud_fixture_admin','--pwfile='+initPassword,'--auth=scram-sha-256','--encoding=UTF8','--locale=C'])}
finally{unlinkSync(initPassword)}
run('pg_ctl',['-D',data,'-l',join(dir,'server.log'),'-o','-h 127.0.0.1 -p '+port,'-w','start'])

const admins=poolFor('dao_cloud_fixture_admin',adminPassword)
const players=[{id:randomUUID(),email:'a@example.invalid',name:'Alice'},{id:randomUUID(),email:'b@example.invalid',name:'Bird'}]
const peers=[]
const hosts=new Set()
const stopHost=async({host,runtime})=>{
 for(const socket of peers)socket.terminate()
 await new Promise(ok=>host.close(ok))
 // The host normally releases the advisory lock and ends the pool itself.
 if(!runtime.ending)await runtime.end()
}
async function openHost(){
 const runtime=poolFor('dao_cloud_runtime',appPassword)
 await checkCloudDatabase(runtime,projectRef)
 const serverPort=await sparePort(),origin='https://127.0.0.1:'+serverPort
 const verify=async token=>{
  const player=players.find(candidate=>candidate.id===token)
  return player?{...player,expires:Date.now()+60_000}:null
 }
 const host=await createCloudHost({origin,pool:runtime,verify,dist:resolve('dist')})
 await new Promise((ok,fail)=>host.once('error',fail).listen(serverPort,'127.0.0.1',ok))
 const http='http://127.0.0.1:'+serverPort
 const instance={host,runtime,http,join:(id,code)=>testSocketClient(host,id,peers,'board-v1',code,{origin})}
 hosts.add(instance)
 const health=await fetch(http+'/healthz')
 assert.equal(health.status,204)
 assert.equal((await fetch(http+'/auth/callback?code=fixture')).headers.get('cache-control'),'no-store')
 for(const file of ['about.html','privacy.html','terms.html']){
  const page=await fetch(http+'/'+file)
  assert.equal(page.status,200)
  assert.match(page.headers.get('content-type'),/^text\/html\b/)
  assert.match(await page.text(),/href="\/playtest-information\.css"/)
 }
 return instance
}

try{
 apply('supabase/tests/local-auth-stub.sql')
 psql('-c','create role supabase_auth_admin; alter table auth.users add column email_confirmed_at timestamptz')
 const migrationDir=resolve('supabase/migrations')
 for(const file of readdirSync(migrationDir).filter(name=>name.endsWith('.sql')).sort())apply(join(migrationDir,file))
 psql('-c',"set dao.release_project='"+projectRef+"'",'-f',resolve('tools/backend/cloud-private-runtime.sql'))
 psql('-c',"set dao.release_project='"+projectRef+"'",'-f',resolve('tools/backend/cloud-google-audience.sql'))
 await admins.query("alter role dao_cloud_runtime password '"+appPassword+"'")

 const provision=await admins.connect()
 try{
  await provision.query('insert into dao_game.cloud_invited_emails values($1),($2)',players.map(player=>player.email))
  await provision.query('begin')
  await provision.query('set local role supabase_auth_admin')
  const rejected={user:{email:'guest@example.invalid',app_metadata:{provider:'google'}}}
  const {rows:[denial]}=await provision.query('select public.dao_cloud_invited_signup($1) decision',[rejected])
  assert.equal(denial.decision.error.http_code,403)
  await provision.query('commit')
  await provision.query('begin')
  await provision.query('update dao_game.private_cloud_release set allow_all_google_accounts = true where project_ref = $1',[projectRef])
  await provision.query('set local role supabase_auth_admin')
  const publicSignup=async user=>(await provision.query('select public.dao_cloud_invited_signup($1) decision',[{user}])).rows[0].decision
  assert.deepEqual(await publicSignup(rejected.user),{})
  assert.equal((await publicSignup({...rejected.user,app_metadata:{provider:'email'}})).error.http_code,403)
  assert.equal((await publicSignup({app_metadata:{provider:'google'}})).error.http_code,403)
  await provision.query('rollback')
  assert.equal((await publicSignup(rejected.user)).error.http_code,403)
  for(const player of players){
   const input={user:{email:player.email,app_metadata:{provider:'google'}}}
   const signup=(await provision.query('select public.dao_cloud_invited_signup($1) decision',[input])).rows[0].decision
   assert.deepEqual(signup,{})
   await provision.query('insert into auth.users(id,email,raw_app_meta_data,email_confirmed_at) values($1,$2,$3,now())',
    [player.id,player.email,{provider:'google'}])
   await provision.query("insert into auth.identities values($1,'google')",[player.id])
   await provision.query('begin')
   await provision.query("select set_config('request.jwt.claim.sub',$1,true)",[player.id])
   await provision.query('set local role authenticated')
   await provision.query('insert into public.profiles(id,display_name) values($1,$2)',[player.id,player.name])
   await provision.query('commit')
  }
 }finally{provision.release()}
 assert.equal((await admins.query('select count(*)::int n from public.profiles')).rows[0].n,2)

 let live=await openHost()
 const visitor=await fetch(live.http+'/pvp/records?mode=private')
 assert.equal(visitor.status,401)
 let left=await live.join(players[0].id),right=await live.join(players[1].id)
 left.send({type:'create'})
 const {room:{code}}=await left.take(packet=>packet.type==='snapshot'&&packet.room?.phase==='waiting')
 right.send({type:'join',code})
 const active=packet=>packet.type==='snapshot'&&packet.room?.phase==='playing'
 const [initial]=await Promise.all([left.take(active),right.take(active)])
 let [red,black]=initial.room.side==='red'?[left,right]:[right,left]
 assert.equal(initial.room.state.turnDeadlineAt-initial.room.state.turnStartedAt,30000)

 async function act(acting,version,pieceId,column,row){
  acting.send({type:'action',version,code,request:randomUUID(),intent:{kind:'MOVE',pieceId,to:{column,row}}})
  const [a,b]=await Promise.all([red,black].map(async peer=>{
   await peer.take(packet=>packet.type==='change'&&packet.seq===version+1)
   peer.send({type:'sync',after:version})
   return peer.take(packet=>packet.type==='snapshot'&&packet.room?.state?.actionSequence===version+1)
  }))
  assert.deepEqual(a.room.state,b.room.state)
  return a.room.state
 }
 const saved=await act(red,0,'red-CANNON-1',1,0)
 const redId=red.id,blackId=black.id
 const nextHost=await openHost()
 try{
  const pending=await fetch(nextHost.http+'/pvp/records?mode=private',{headers:{Authorization:'Bearer '+redId}})
  assert.equal(pending.status,503)
  assert.equal(pending.headers.get('retry-after'),'2')
  assert.equal((await fetch(live.http+'/pvp/records?mode=private')).status,401)
 }finally{
  await stopHost(live)
  hosts.delete(live)
 }
 live=nextHost
 const takeoverDeadline=Date.now()+10000
 for(;;){
  const status=(await fetch(live.http+'/pvp/records?mode=private')).status
  if(status===401)break
  assert.equal(status,503)
  assert.ok(Date.now()<takeoverDeadline,'new host must acquire the released lock')
  await delay(100)
 }
 red=await live.join(redId,code);black=await live.join(blackId,code)
 assert.deepEqual(red.room.state,saved)
 assert.deepEqual(black.room.state,saved)
 await act(black,1,'black-ADVISOR-3',4,1)
 const finished=await act(red,2,'red-CANNON-1',4,0)
 assert.equal(finished.match.result.criterion,'general-captured')
 assert.equal(finished.match.result.winner,'RED')

 for(const [player,wins,losses] of [[redId,1,0],[blackId,0,1]]){
  const endpoint=await fetch(live.http+'/pvp/records?mode=private',{headers:{Authorization:'Bearer '+player}})
  assert.equal(endpoint.status,200)
  const stats=await endpoint.json()
  assert.equal(stats.summary.wins,wins)
  assert.equal(stats.summary.losses,losses)
 }
 const checkpoint=(await admins.query(`select r.phase,
  (select count(*)::int from dao_game.private_actions where code=$1) plies,
  (select count(*)::int from dao_game.stone_rewards) stones from dao_game.private_rooms r where r.code=$1`,[code])).rows[0]
 assert.deepEqual(checkpoint,{phase:'finished',plies:3,stones:0})
 console.log('Isolated PostgreSQL cloud host passed: invite, 30s clock, exclusive rollout takeover, room resume, private results and no rewards')
}finally{
 await Promise.all([...hosts].map(stopHost))
 await admins.end()
 run('pg_ctl',['-D',data,'-w','stop'])
}
