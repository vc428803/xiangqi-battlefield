import {arenaAuthenticator} from './auth.mjs'
import {mkdirSync} from 'node:fs'
import {resolve} from 'node:path'
import {DatabaseSync} from 'node:sqlite'
import {loadEnv} from 'vite'
import {openRooms} from './rooms.mjs'
import {attachArena} from './socket.mjs'
import {archiveRecords} from './sqlite-archive.mjs'
import {connectPeakCluster} from '../tools/backend/peak-cluster.mjs'
import {gameSession} from './local-game-config.mjs'
import {peakRooms} from './peak-rooms.mjs'
import {peakApi} from './peak-api.mjs'
import {postgresPrivate} from './postgres-private.mjs'
import {postgresRecords,recordsApi} from './player-records.mjs'
import {recordsGateway} from './records-gateway.mjs'
import {stonesApi} from './spirit-stones.mjs'
import * as rules from '../src/game/online/turn.ts'

export function arenaPlugin(){
 let env
 async function setup(server){
  if(!server.httpServer)return
  const root=resolve('.local-ai/pvp')
  mkdirSync(root,{recursive:true})
  const authenticate=arenaAuthenticator(env)
  const selected=gameSession()
  if(selected){
   const pool=await connectPeakCluster(resolve('.local-ai/peak-acceptance'),selected)
   let owner
   try{
    await pool.query('select 1 from dao_game.player_results limit 0')
    owner=await pool.connect()
    const {rows:[{owns}]}=await owner.query('select pg_try_advisory_lock(19794031,2) owns')
    if(!owns)throw Error('另一個服務正在主持私人戰局')
    server.middlewares.use(recordsApi({authenticate,read:postgresRecords.bind(null,pool)}))
    server.middlewares.use(stonesApi(authenticate,pool))
    const stop=attachArena(server.httpServer,postgresPrivate(pool,rules,Date.now,30_000),authenticate)
    const peakEnabled=server.config.define?.['import.meta.env.VITE_PEAK_REGISTRATION']==='"enabled"'
    let stopPeak
    if(peakEnabled){
     server.middlewares.use(peakApi(pool,authenticate))
     stopPeak=attachArena(server.httpServer,peakRooms(pool,rules),authenticate,{formal:true})
    }
    const close=()=>{stopPeak?.();stop();owner.release(true);void pool.end()}
    owner.once('error',()=>server.httpServer.close())
    server.httpServer.once('close',close)
   }catch(error){owner?.release(true);await pool.end();throw error}
   return
  }
  let reader
  server.middlewares.use(stonesApi(authenticate,null))
  const localRecords=recordsApi({authenticate,read:(...args)=>{
   reader??=new DatabaseSync(resolve(root,'matches.sqlite'),{readOnly:true})
   return archiveRecords(reader,...args)
  }})
  server.httpServer.once('close',()=>reader?.close())
  const peakProxy=Object.keys(server.config.server.proxy??{}).some(route=>route.startsWith('^/pvp/records'))
  server.middlewares.use(recordsGateway(localRecords,peakProxy))
  // Reads do not require ownership of the singleton match scheduler.
  const owner=new DatabaseSync(resolve(root,'host.sqlite'))
  try{owner.exec('begin exclusive')}catch{
   owner.close()
   server.config.logger.warn('真人對戰由本專案另一個服務執行。請使用同一個對戰主機。')
   return
  }
  if(gameSession()){
   owner.close()
   throw Error('Database cutover completed during startup. Restart the game host.')
  }
  const rooms=openRooms(resolve(root,'matches.sqlite'),rules)
  const stop=attachArena(server.httpServer,rooms,authenticate)
  server.httpServer.once('close',()=>{stop();rooms.close();owner.close()})
 }
 return {name:'dao-private-pvp',configResolved(config){env=loadEnv(config.mode,config.envDir,'VITE_SUPABASE_')},
  configureServer:setup,configurePreviewServer:setup}
}


export {gameSession} from './local-game-config.mjs'
