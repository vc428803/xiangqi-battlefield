import {arenaAuthenticator} from './auth.mjs'
import {mkdirSync} from 'node:fs'
import {resolve} from 'node:path'
import {DatabaseSync} from 'node:sqlite'
import {loadEnv} from 'vite'
import {openRooms} from './rooms.mjs'
import {attachArena} from './socket.mjs'
import {privateRecords,recordsApi} from './player-records.mjs'
import {recordsGateway} from './records-gateway.mjs'
import * as rules from '../src/game/online/turn.ts'

export function arenaPlugin(){
 let env
 function setup(server){
  if(!server.httpServer)return
  const root=resolve('.local-ai/pvp')
  mkdirSync(root,{recursive:true})
  const authenticate=arenaAuthenticator(env)
  let reader
  const localRecords=recordsApi({authenticate,privateSource:(...args)=>{
   reader??=new DatabaseSync(resolve(root,'matches.sqlite'),{readOnly:true})
   return privateRecords(reader,...args)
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
  const rooms=openRooms(resolve(root,'matches.sqlite'),rules)
  const stop=attachArena(server.httpServer,rooms,authenticate)
  server.httpServer.once('close',()=>{stop();rooms.close();owner.close()})
 }
 return {name:'dao-private-pvp',configResolved(config){env=loadEnv(config.mode,config.envDir,'VITE_SUPABASE_')},
  configureServer:setup,configurePreviewServer:setup}
}
