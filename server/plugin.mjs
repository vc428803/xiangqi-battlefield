import {peakApi} from './peak-api.mjs'
import pg from 'pg'
import {peakRooms} from './peak-rooms.mjs'
import {arenaAuthenticator} from './auth.mjs'
import {mkdirSync} from 'node:fs'
import {resolve} from 'node:path'
import {DatabaseSync} from 'node:sqlite'
import {loadEnv} from 'vite'
import {openRooms} from './rooms.mjs'
import {attachArena} from './socket.mjs'
import * as rules from '../src/game/online/turn.ts'

export function arenaPlugin(){
 let env
 function setup(server){
  if(!server.httpServer)return
  const root=resolve(process.env.DAO_PEAK_DATABASE_URL?'.local-ai/peak-acceptance/private-pvp':'.local-ai/pvp')
  mkdirSync(root,{recursive:true})
  // A second scheduler must never serve unsynchronised sockets against the same file.
  const owner=new DatabaseSync(resolve(root,'host.sqlite'))
  try{owner.exec('begin exclusive')}catch{
   owner.close()
   server.config.logger.warn('真人對戰由本專案另一個服務執行。請使用同一個對戰主機。')
   return
  }
  const rooms=openRooms(resolve(root,'matches.sqlite'),rules)
  const authenticate=arenaAuthenticator(env)
  const stop=attachArena(server.httpServer,rooms,authenticate)
  const target=server.config.command==='serve' && !server.config.isProduction &&
   server.config.server.host==='127.0.0.1' ? process.env.DAO_PEAK_DATABASE_URL : undefined
  if(target){
   const url=new URL(target)
   if(!['postgres:','postgresql:'].includes(url.protocol)||url.hostname!=='127.0.0.1'||url.search||url.pathname!=='/dao_peak_test')throw Error('本階段僅允許本機 dao_peak_test')
   const db=new pg.Pool({connectionString:target,max:8})
   server.middlewares.use(peakApi(db,authenticate))
   const closePeak=attachArena(server.httpServer,peakRooms(db,rules),authenticate,{formal:true})
   server.httpServer.once('close',()=>{closePeak();void db.end()})
  }
  server.httpServer.once('close',()=>{stop();rooms.close();owner.close()})
 }
 return {name:'dao-private-pvp',configResolved(config){env=loadEnv(config.mode,config.envDir,'VITE_SUPABASE_')},
  configureServer:setup,configurePreviewServer:setup}
}
