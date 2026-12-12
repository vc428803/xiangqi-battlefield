import {createServer} from 'node:http'
import {resolve} from 'node:path'
import pg from 'pg'
import {arenaAuthenticator} from './auth.mjs'
import {cloudConfig} from './cloud-config.mjs'
import {cloudStatic} from './cloud-static.mjs'
import {recordRequestAddress,trustedProxySource} from './request-source.mjs'
import {cloudGameFeatureFlags,cloudGameFeatures} from './local-game-config.mjs'
import {bindGameHost} from './local-game-host.mjs'
import {cloudPeakOperations} from './peak-api.mjs'
import * as rules from '../src/game/online/turn.ts'

export async function checkCloudDatabase(pool,projectRef,{world=false,peak=false,market=false}={}){
 const {rows:[status]}=await pool.query(`select current_user=session_user and r.rolname='dao_cloud_runtime' and r.rolcanlogin
  and not (r.rolsuper or r.rolbypassrls or r.rolcreaterole or r.rolcreatedb or r.rolreplication or r.rolinherit)
  and not exists(select from pg_auth_members where member=r.oid)
  and not has_schema_privilege(r.oid,'dao_game','CREATE')
  and not has_any_column_privilege(r.oid,'public.profiles','INSERT,UPDATE')
  and not has_table_privilege(r.oid,'public.profiles','DELETE,TRUNCATE')
  and not has_any_column_privilege(r.oid,'dao_game.stone_rewards','INSERT,UPDATE')
  and not has_any_column_privilege(r.oid,'dao_game.stone_wallets','INSERT,UPDATE')
  and not has_table_privilege(r.oid,'dao_game.stone_rewards','DELETE,TRUNCATE')
  and not has_table_privilege(r.oid,'dao_game.stone_wallets','DELETE,TRUNCATE')
  and exists(select from dao_game.private_cloud_release where project_ref=$1)
  as ready from pg_roles r where r.rolname=current_user`,[projectRef])
 if(!status?.ready)throw Error('Cloud database target or permissions failed verification')
 if(world){
  const {rows:[onboarding]}=await pool.query(`select
   has_function_privilege(current_user,'dao_world.visit(uuid,text,text)','EXECUTE')
   and not has_any_column_privilege('authenticated','public.profiles','INSERT')
   and not has_column_privilege('authenticated','public.profiles','display_name','UPDATE')
   as ready`)
  if(!onboarding.ready)throw Error('Cloud world onboarding permissions are incomplete')
 }
 if(peak){
  const {rows:[mountains]}=await pool.query(`select
   has_function_privilege(current_user,'dao_game.cloud_peak_operation(uuid,text,text)','EXECUTE')
   and not has_function_privilege('authenticated','public.dao_enter_peak(text)','EXECUTE')
   and not has_function_privilege('anon','public.dao_peak_status(text)','EXECUTE')
   as ready`)
  if(!mountains.ready)throw Error('Cloud mountain admission permissions are incomplete')
 }
 if(market){
  const {rows:[auction]}=await pool.query(`select
   has_schema_privilege(current_user,'dao_market','USAGE')
   and not has_schema_privilege(current_user,'dao_market','CREATE')
   and not has_schema_privilege('authenticated','dao_market','USAGE')
   and not has_schema_privilege('anon','dao_market','USAGE')
   and bool_and(has_function_privilege(current_user,signature,'EXECUTE'))
   as ready from unnest(array[
    'dao_market.create_listing(uuid,text,uuid,uuid,integer,integer)', 'dao_market.place_bid(uuid,uuid,uuid,integer)',
    'dao_market.settle_due()', 'dao_market.next_due()', 'dao_market.snapshot(uuid,uuid)',
    'dao_market.catalog_snapshot(uuid,text,text,uuid)', 'dao_market.listing_items_page(uuid,text,uuid)',
    'dao_market.my_auctions_page(uuid,text,text,uuid)', 'dao_market.treasure_collection(uuid,text,uuid,uuid)',
    'dao_market.peak_draw_directory(uuid)', 'dao_market.peak_draw_directory(uuid,text)',
    'dao_market.peak_draw_roster(uuid,text,bigint)', 'dao_market.peak_journey_receipt(uuid,uuid)'
   ]) signature`)
  if(!auction?.ready)throw Error('Cloud sealed auction permissions are incomplete')
 }
}

export async function createCloudHost({origin,pool,verify,dist,features={world:false,peak:false},identifySource=trustedProxySource()}){
 const serve=await cloudStatic(dist)
 const headers=new URL(origin)
 const middleware=[]
 const ownership=new AbortController()
 let game, retry
 const http=createServer((req,res)=>{
  res.setHeader('Referrer-Policy','no-referrer')
  res.setHeader('X-Content-Type-Options','nosniff')
  res.setHeader('X-Frame-Options','DENY')
  res.setHeader('Content-Security-Policy',"frame-ancestors 'none'; object-src 'none'; base-uri 'self'")
  if(req.url==='/healthz'&&(req.method==='GET'||req.method==='HEAD')){res.writeHead(204).end();return}
  if(req.headers.host!==headers.host){res.writeHead(421).end();return}
  recordRequestAddress(req,identifySource(req))
  if(!game&&/^\/(pvp|peak-api|world-api|market-api)\//.test(req.url??'')){
   res.writeHead(503,{'Cache-Control':'no-store','Retry-After':'2','Content-Type':'application/json'}).end('{}')
   return
  }
  let nextIndex=0
  const next=()=>{
   const handler=middleware[nextIndex++]
   if(!handler)return serve(req,res)
   return handler(req,res,next)
  }
  Promise.resolve().then(next).catch(()=>{
   if(res.headersSent)res.destroy()
   else res.writeHead(500,{'Cache-Control':'no-store'}).end()
  })
 })
 // Render checks the HTTP listener before retiring the former instance. Only
 // the instance holding the database lock may start the game handlers.
 const define=cloudGameFeatureFlags(features)
 const peakOperations=features.peak?cloudPeakOperations(pool):undefined
 const arenaOptions={maxClients:features.peak?32:64,
  acceptsOrigin:request=>request.host===headers.host&&request.origin===origin,sourceAddress:identifySource}
 async function claimGame(){
  game=await bindGameHost({httpServer:http,config:{define},middlewares:{use:handler=>middleware.push(handler)}},{
   pool,verify,rules,recordScope:'cloud',ownerSignal:ownership.signal,
   privateOptions:arenaOptions,peakOptions:arenaOptions,peakOperations,
  })
  if(game||ownership.signal.aborted)return
  retry=setTimeout(()=>void claimGame().catch(()=>{
   if(ownership.signal.aborted)return
   console.error('Cloud game host failed during database takeover')
   process.exitCode=1
   http.close()
  }),2000)
  retry.unref()
 }
 await claimGame()
 http.once('close',()=>{
  ownership.abort()
  clearTimeout(retry)
  if(!game&&!pool.ending)void pool.end()
 })
 return http
}

export async function startCloud(env){
 const config=cloudConfig(env)
 const features=cloudGameFeatures(env)
 const identifySource=trustedProxySource(env.DAO_TRUSTED_PROXY_IPS)
 const pool=new pg.Pool({connectionString:config.connectionString,ssl:config.ssl,max:8,
  connectionTimeoutMillis:5000,statement_timeout:8000,application_name:'dao-private-cloud'})
 pool.on('error',()=>console.error('Idle cloud database connection failed'))
 let http
 try{
  await checkCloudDatabase(pool,config.projectRef,features)
  const verify=arenaAuthenticator(env,fetch,{project:config.project,async allowUser(user){
   if(!user.email_confirmed_at||typeof user.email!=='string')return false
   const {rows:[result]}=await pool.query('select dao_game.cloud_email_invited($1) allowed',[user.email])
   return result.allowed
  }})
  http=await createCloudHost({origin:config.origin,pool,verify,dist:resolve('dist'),features,identifySource})
  await new Promise((ok,fail)=>http.once('error',fail).listen(config.port,'0.0.0.0',ok))
 }catch(error){
  if(http)http.close()
  else if(!pool.ending)await pool.end()
  throw error
 }
 const stop=()=>http.close()
 process.once('SIGINT',stop)
 process.once('SIGTERM',stop)
 console.log('Cloud private HTTP host listening')
}
