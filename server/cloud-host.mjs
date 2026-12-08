import {createServer} from 'node:http'
import {resolve} from 'node:path'
import pg from 'pg'
import {arenaAuthenticator} from './auth.mjs'
import {cloudConfig} from './cloud-config.mjs'
import {cloudStatic} from './cloud-static.mjs'
import {bindGameHost} from './local-game-host.mjs'
import * as rules from '../src/game/online/turn.ts'

export async function checkCloudDatabase(pool,projectRef){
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
}

export async function createCloudHost({origin,pool,verify,dist}){
 const serve=await cloudStatic(dist)
 const headers=new URL(origin)
 const middleware=[]
 const http=createServer((req,res)=>{
  res.setHeader('Referrer-Policy','no-referrer')
  res.setHeader('X-Content-Type-Options','nosniff')
  res.setHeader('X-Frame-Options','DENY')
  res.setHeader('Content-Security-Policy',"frame-ancestors 'none'; object-src 'none'; base-uri 'self'")
  if(req.url==='/healthz'&&(req.method==='GET'||req.method==='HEAD')){res.writeHead(204).end();return}
  if(req.headers.host!==headers.host){res.writeHead(421).end();return}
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
 await bindGameHost({httpServer:http,config:{},middlewares:{use:handler=>middleware.push(handler)}},{
  pool,verify,rules,recordScope:'cloud',
  privateOptions:{maxClients:64,acceptsOrigin:request=>request.host===headers.host&&request.origin===origin},
 })
 return http
}

export async function startCloud(env){
 const config=cloudConfig(env)
 const pool=new pg.Pool({connectionString:config.connectionString,ssl:config.ssl,max:8,
  connectionTimeoutMillis:5000,statement_timeout:8000,application_name:'dao-private-cloud'})
 pool.on('error',()=>console.error('Idle cloud database connection failed'))
 let http
 try{
  await checkCloudDatabase(pool,config.projectRef)
  const verify=arenaAuthenticator(env,fetch,{project:config.project,async allowUser(user){
   if(!user.email_confirmed_at||typeof user.email!=='string')return false
   const {rows:[result]}=await pool.query('select dao_game.cloud_email_invited($1) allowed',[user.email])
   return result.allowed
  }})
  http=await createCloudHost({origin:config.origin,pool,verify,dist:resolve('dist')})
  await new Promise((ok,fail)=>http.once('error',fail).listen(config.port,'0.0.0.0',ok))
 }catch(error){
  if(http)http.close()
  else if(!pool.ending)await pool.end()
  throw error
 }
 const stop=()=>http.close()
 process.once('SIGINT',stop)
 process.once('SIGTERM',stop)
 console.log('Cloud private game host ready')
}
