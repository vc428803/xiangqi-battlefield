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
import {cloudMarketReleaseSql} from './cloud-market-release.mjs'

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
async function openHost(features){
 const runtime=poolFor('dao_cloud_runtime',appPassword)
 await checkCloudDatabase(runtime,projectRef,features)
 const serverPort=await sparePort(),origin='https://127.0.0.1:'+serverPort
 const verify=async token=>{
  const player=players.find(candidate=>candidate.id===token)
  return player?{...player,expires:Date.now()+60_000}:null
 }
 verify.identity=verify
 const host=await createCloudHost({origin,pool:runtime,verify,dist:resolve('dist'),features})
 await new Promise((ok,fail)=>host.once('error',fail).listen(serverPort,'127.0.0.1',ok))
 const http='http://127.0.0.1:'+serverPort
 const instance={host,runtime,http,join:(id,code,formal=false)=>testSocketClient(host,id,peers,'board-v1',code,{origin,formal})}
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

 await stopHost(live)
 hosts.delete(live)
 const profileSnapshot=async player=>(await admins.query(`select p.id,p.display_name,p.avatar_url,p.created_at,sm.sect_id
  from public.profiles p join public.sect_members sm on sm.user_id=p.id and sm.membership_status='ACTIVE' where p.id=$1`,[player])).rows[0]
 const retained=await profileSnapshot(players[0].id)
 const cloudSql=file=>psql('-c',"set dao.release_project='"+projectRef+"'",'-f',resolve('tools/backend/'+file))
 cloudSql('cloud-world-incarnation.sql')
 const roster=Array.from({length:5000},(_,index)=>({
  number:index+1,id:randomUUID(),name:'測試宿主'+(index+1),gender:'任意',appearance:'jade',
  background:'Fixture',birthplace:'Fixture',realm:null,location:'Fixture',
 }))
 for(let i=0;i<2;i++)assert.equal((await admins.query('select dao_world.initialize_roster($1) total',[JSON.stringify(roster)])).rows[0].total,5000)
 cloudSql('cloud-world-peak-participation.sql')
 cloudSql('cloud-world-peak-runtime.sql')
 const marketSetup=await admins.connect()
 try{
  await assert.rejects(marketSetup.query(await cloudMarketReleaseSql()),/Expected the provisioned/)
  await marketSetup.query('rollback')
  await marketSetup.query(await cloudMarketReleaseSql({fixture:true}))
 }finally{marketSetup.release()}
 await admins.query('update dao_game.private_cloud_release set allow_all_google_accounts=true where project_ref=$1',[projectRef])
 const newcomer={id:randomUUID(),email:'new@example.invalid',name:null}
 const other={id:randomUUID(),email:'non-google@example.invalid',name:null}
 for(const [player,provider] of [[newcomer,'google'],[other,'email']]){
  await admins.query('insert into auth.users(id,email,email_confirmed_at) values($1,$2,now())',[player.id,player.email])
  await admins.query('insert into auth.identities values($1,$2)',[player.id,provider])
  players.push(player)
 }
 const forbidden=(await admins.query(`select has_any_column_privilege('authenticated','public.profiles','INSERT') AS profile,
  has_function_privilege('authenticated','public.dao_enter_peak(text)','EXECUTE') AS peak,
  has_any_column_privilege('dao_cloud_runtime','dao_game.stone_wallets','UPDATE') AS wallet,
  pg_has_role('dao_cloud_runtime','authenticated','MEMBER') AS inherited`)).rows[0]
 assert.deepEqual(forbidden,{profile:false,peak:false,wallet:false,inherited:false})
 live=await openHost({world:true,peak:true,market:true})
 const request=(path,player,method='GET')=>fetch(live.http+path,{
  method,headers:player?{Authorization:'Bearer '+player.id}:{},
 })
 const world=async player=>{
  const response=await request('/world-api/restore',player,'POST')
  assert.equal(response.status,200)
  return response.json()
 }
 assert.equal((await (await request('/world-api/population')).json()).total,5000)
 assert.equal((await request('/world-api/restore',null,'POST')).status,401)
 assert.equal((await request('/world-api/restore',other,'POST')).status,503)
 const [existingLife,newLife]=await Promise.all([world(players[0]),world(newcomer)])
 for(const life of [existingLife,newLife]){
  assert.equal(life.status,'inhabiting')
  assert.equal(roster[life.character.number-1].name,life.character.name)
 }
 assert.notEqual(existingLife.character.number,newLife.character.number)
 assert.equal((await world(newcomer)).incarnationId,newLife.incarnationId)
 assert.deepEqual(await profileSnapshot(players[0].id),retained)
 assert.equal((await profileSnapshot(newcomer.id)).display_name,newLife.character.name)
 assert.equal((await (await request('/pvp/records?mode=private',players[0])).json()).summary.count,1)
 const {rows:[resource]}=await admins.query("select mountain_id from public.territories where territory_type='RESOURCE_ZONE' order by mountain_id limit 1")
 const {rows:headquarters}=await admins.query("select mountain_id from public.territories where territory_type='SECT_HEADQUARTERS' order by mountain_id")
 assert.equal(headquarters.length,5)
 const mountain=resource.mountain_id, status='/peak-api/status/'+mountain, enter='/peak-api/enter/'+mountain
 async function marketCall(path,player,body){
  const send=()=>fetch(live.http+'/market-api/'+path,{
   method:body?'POST':'GET',headers:{...(player?{Authorization:'Bearer '+player}:{}),
    ...(body?{'Content-Type':'application/json'}:{})},body:body?JSON.stringify(body):undefined,
  })
  const response=await send()
  if(response.status!==429)return response
  const seconds=Number(response.headers.get('Retry-After'))
  assert.ok(seconds>0&&seconds<=5)
  await delay(seconds*1000)
  return send()
 }
 assert.equal((await marketCall('auction')).status,401)
 assert.equal((await marketCall('auction',other.id)).status,401)
 await assert.rejects(live.runtime.query('select * from dao_market.bids'),{code:'42501'})
 const {rows:[{threshold}]}=await admins.query('select matches_per_drop threshold from dao_market.mountain_drop_rules where mountain=$1',[mountain])
 assert.equal(threshold,100)
 // Exercise the full draw-to-inventory path at the first valid match in this disposable database.
 await admins.query('update dao_market.mountain_drop_rules set matches_per_drop=1 where mountain=$1',[mountain])
 await admins.query('update dao_market.mountain_drop_pool set min_completed_matches=1 where mountain=$1',[mountain])
 assert.equal((await (await request(status)).json()).enabled,false)
 assert.equal((await request(enter,newcomer,'POST')).status,409)
 cloudSql('cloud-open-peaks.sql')
 const openStatus=await (await request(status)).json()
 assert.equal(openStatus.enabled,true)
 const untilDraw=Date.parse(openStatus.nextDraw)-Date.parse(openStatus.serverTime)
 assert.ok(untilDraw>0&&untilDraw<=60_000)
 assert.equal((await request(enter,null,'POST')).status,401)
 assert.equal((await request(enter,players[1],'POST')).status,401)
 assert.equal((await request('/peak-api/enter/'+headquarters[0].mountain_id,newcomer,'POST')).status,409)
 for(const {mountain_id} of headquarters){
  await assert.rejects(live.runtime.query("select dao_game.cloud_peak_operation($1,'enter',$2)",[newcomer.id,mountain_id]),{code:'23514'})
 }
 for(const player of [newcomer,players[0]]){
  const response=await request(enter,player,'POST')
  assert.equal(response.status,200)
  assert.equal((await (await request(status,player)).json()).status,'waiting')
 }
 assert.equal((await (await request('/peak-api/waiting')).json()).peaks.find(item=>item.mountainId===mountain).participants,2)
 // Make the scheduled draw due in the disposable database.
 const sealPool=pool=>admins.query("update dao_peak.pools set opens=clock_timestamp()-interval '2 seconds',closes=clock_timestamp()-interval '1 second',draw_after=clock_timestamp(),expires=clock_timestamp()+interval '4 minutes',day=(clock_timestamp() at time zone 'Asia/Taipei')::date where id=$1",[pool])
 const {rows:[drawn]}=await admins.query(`select id from dao_peak.pools where mountain=$1 and not drawn`,[mountain])
 await sealPool(drawn.id)
 await live.runtime.query('select dao_peak.draw($1)',[drawn.id])
 const {rows:[peak]}=await admins.query('select id,red,black,turn_seconds from dao_peak.matches where pool=$1',[drawn.id])
 assert.equal(peak.turn_seconds,30)
 assert.equal((await live.runtime.query('select dao_peak.draw($1) matches',[drawn.id])).rows[0].matches,1)
 const claimant=await live.join(peak.red,peak.id,true),defender=await live.join(peak.black,peak.id,true)
 assert.deepEqual(claimant.room.state,defender.room.state)
 claimant.send({type:'action',code:peak.id,version:0,request:randomUUID(),intent:{kind:'MOVE',pieceId:'red-CANNON-1',to:{column:1,row:0}}})
 await Promise.all([claimant,defender].map(peer=>peer.take(packet=>packet.type==='change'&&packet.seq===1)))
 defender.send({type:'action',code:peak.id,version:1,request:randomUUID(),intent:{kind:'MOVE',pieceId:'black-ADVISOR-3',to:{column:4,row:1}}})
 await Promise.all([claimant,defender].map(peer=>peer.take(packet=>packet.type==='change'&&packet.seq===2)))
 claimant.send({type:'action',code:peak.id,version:2,request:randomUUID(),intent:{kind:'MOVE',pieceId:'red-CANNON-1',to:{column:4,row:0}}})
 await Promise.all([claimant,defender].map(peer=>peer.take(packet=>packet.type==='change'&&packet.seq===3)))
 const rewards=(await admins.query(`select amount,player from dao_game.stone_rewards where mode='peak' and match_id=$1`,[peak.id])).rows
 assert.equal(rewards.length,1)
 assert.equal(rewards[0].player,peak.red)
 assert.ok(rewards[0].amount>=1&&rewards[0].amount<=5)
 const matchRecord=await fetch(live.http+'/pvp/records?mode=peak',{headers:{Authorization:'Bearer '+peak.red}})
 assert.equal((await matchRecord.json()).summary.wins,1)
 const settlement=(await admins.query(`select finished,winner,end_reason from dao_peak.matches where id=$1`,[peak.id])).rows[0]
 assert.deepEqual(settlement,{finished:true,winner:peak.red,end_reason:'general-captured'})

 const {rows:[treasure]}=await admins.query('select owner,id from dao_market.items')
 assert.equal(treasure.owner,peak.red)
 await admins.query('insert into dao_game.stone_wallets(player,balance) values($1,20) on conflict(player) do update set balance=20',[peak.black])
 const listing={key:randomUUID(),itemId:treasure.id,startPrice:2,days:1}
 assert.equal((await marketCall('create',peak.black,listing)).status,409)
 const created=await marketCall('create',peak.red,listing)
 assert.equal(created.status,200)
 const {id:auction}=await created.json()
 const bid={key:randomUUID(),amount:6}
 assert.equal((await marketCall('bid/'+auction,peak.black,bid)).status,200)
 assert.equal((await marketCall('bid/'+auction,peak.black,bid)).status,200)
 assert.equal((await marketCall('bid/'+auction,peak.black,{...bid,key:randomUUID()})).status,409)
 const auctionFor=async player=>(await (await marketCall('auction/'+auction,player)).json()).auction
 assert.equal((await auctionFor(peak.red)).mine,null)
 assert.equal((await auctionFor(peak.black)).mine,6)
 assert.equal((await auctionFor(peak.red)).bidCount,1)
 await admins.query(`update dao_market.auctions set starts_at=now()-interval '2 days',ends_at=now()-interval '1 day' where id=$1`,[auction])
 await Promise.all(Array.from({length:3},()=>live.runtime.query('select dao_market.settle_due()')))
 assert.equal((await auctionFor(peak.black)).won,true)
 const {rows:[receipt]}=await admins.query(`select owner,(select count(*)::int from dao_market.postings where auction_id=$2) postings,
  (select balance from dao_game.stone_wallets where player=$3) as buyer_balance,
  (select balance from dao_game.stone_wallets where player=$4) as seller_balance from dao_market.items where id=$1`,
 [treasure.id,auction,peak.black,peak.red])
 assert.deepEqual(receipt,{owner:peak.black,postings:2,buyer_balance:'14',seller_balance:String(6+rewards[0].amount)})
 console.log('Isolated cloud market passed: peak draw, ownership, hidden bids, idempotent bidding and settlement without runtime table writes')

 const candidates=Array.from({length:22},()=>randomUUID())
 await admins.query("insert into auth.users(id,email,email_confirmed_at) select id,id||'@example.invalid',now() from unnest($1::uuid[]) id",[candidates])
 await admins.query("insert into auth.identities select id,'google' from unnest($1::uuid[]) id",[candidates])
 const admit=async player=>{
  await live.runtime.query("select dao_world.visit($1,null,'restore')",[player])
  await live.runtime.query("select dao_game.cloud_peak_operation($1,'enter',$2)",[player,mountain])
 }
 await Promise.all(candidates.map(admit))
 const {rows:[crowd]}=await admins.query('select id from dao_peak.pools where mountain=$1 and not drawn',[mountain])
 await sealPool(crowd.id)
 const concurrentDraws=await Promise.all(Array.from({length:4},()=>live.runtime.query('select dao_peak.draw($1) matches',[crowd.id])))
 for(const draw of concurrentDraws)assert.equal(draw.rows[0].matches,9)
 const {rows:[counts]}=await admins.query(`select count(*)::int as matches,
  (select count(distinct player)::int from dao_peak.seats where pool=$2) as drawn
  from dao_peak.matches where mountain=$1 and day=(clock_timestamp() at time zone 'Asia/Taipei')::date`,[mountain,crowd.id])
 assert.deepEqual(counts,{matches:10,drawn:18})
 await assert.rejects(live.runtime.query("select dao_game.cloud_peak_operation($1,'enter',$2)",[newcomer.id,mountain]),/Peak full/)
 console.log('Isolated cloud world passed: automatic names, intact identity and records, protected mountain, 30s match, single reward and a concurrent 10-match cap')
}finally{
 await Promise.all([...hosts].map(stopHost))
 await admins.end()
 run('pg_ctl',['-D',data,'-w','stop'])
}
