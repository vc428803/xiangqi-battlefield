import {arenaAuthenticator} from './auth.mjs'
import {checkPublicAssets} from './web-files.mjs'
import {resolve} from 'node:path'
import {loadEnv} from 'vite'
import {connectGameDatabase} from './game-db.mjs'
import {gameSession,incarnationLab,unifiedWorldMode,worldMode} from './local-game-config.mjs'
import {bindLocalGameHost} from './local-game-host.mjs'
import * as rules from '../src/game/online/turn.ts'

export function arenaPlugin(){
 let env, game
 async function setup(server,host){
  if(!server.httpServer)return
  if(![undefined,false,'localhost','127.0.0.1','::1'].includes(host)){
   throw Error('本機統一資料庫僅允許 loopback 遊戲主機')
  }
  const root=server.config.root??process.cwd()
  const mode=server.config.mode
  const lab=worldMode(mode)?incarnationLab(root,mode===unifiedWorldMode):null
  const selected=gameSession(lab?.record??resolve(root,'.local-ai/pvp/postgres-cutover.json'))
  if(!selected)throw Error('缺少本機 PostgreSQL 切換紀錄，真人對戰主機未啟動。請核對既有資料庫與備份。')
  const verify=arenaAuthenticator(env)
  const pool=await connectGameDatabase(lab?.root??resolve(root,'.local-ai/peak-acceptance'),selected)
  game=await bindLocalGameHost(server,{pool,verify,rules})
 }
 return {name:'dao-private-pvp',configResolved(config){
  if(config.publicDir)checkPublicAssets(config.publicDir)
  env=loadEnv(config.mode,config.envDir,'VITE_SUPABASE_')
 },
  configureServer:server=>setup(server,server.config.server.host),
  configurePreviewServer:server=>setup(server,server.config.preview.host),
  closeBundle(){game?.closeStreams()},
 }
}


export {gameSession} from './local-game-config.mjs'
