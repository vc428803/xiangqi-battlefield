import {arenaAuthenticator} from './auth.mjs'
import {checkPublicAssets} from './web-files.mjs'
import {resolve} from 'node:path'
import {loadEnv} from 'vite'
import {attachArena} from './socket.mjs'
import {computerStoneLedgerReady,connectGameDatabase,gameRecords,gameStones} from './game-db.mjs'
import {gameSession} from './local-game-config.mjs'
import {peakRooms} from './peak-rooms.mjs'
import {peakApi} from './peak-api.mjs'
import {postgresPrivate} from './postgres-private.mjs'
import {recordsApi} from './player-records.mjs'
import {stonesApi} from './spirit-stones.mjs'
import {computerStonesApi} from './computer-stones.mjs'
import {logTraffic} from './traffic.mjs'
import * as rules from '../src/game/online/turn.ts'
import {maxComputerVictoryMoves,verifyComputerVictory} from '../src/game/online/computerVictory.ts'

export function arenaPlugin(){
 let env
 async function setup(server,host){
  if(!server.httpServer)return
  const root=server.config.root??process.cwd()
  const selected=gameSession(resolve(root,'.local-ai/pvp/postgres-cutover.json'))
  if(!selected)throw Error('缺少本機 PostgreSQL 切換紀錄，真人對戰主機未啟動。請核對既有資料庫與備份。')
  if(![undefined,false,'localhost','127.0.0.1','::1'].includes(host)){
   throw Error('本機統一資料庫僅允許 loopback 遊戲主機')
  }
  const authenticate=arenaAuthenticator(env)
  const pool=await connectGameDatabase(resolve(root,'.local-ai/peak-acceptance'),selected)
  let owner
  try{
   owner=await pool.connect()
   const {rows:[{owns}]}=await owner.query('select pg_try_advisory_lock(19794031,2) owns')
   if(!owns)throw Error('另一個服務正在主持私人戰局')
   const peakEnabled=server.config.define?.['import.meta.env.VITE_PEAK_REGISTRATION']==='"enabled"'
   const computerWallet=peakEnabled&&await computerStoneLedgerReady(pool)
   server.middlewares.use(recordsApi({authenticate,read:gameRecords.bind(null,pool)}))
   server.middlewares.use(stonesApi(authenticate,pool,(db,player,params)=>gameStones(db,player,params,computerWallet)))
   server.middlewares.use(computerStonesApi({authenticate,pool:computerWallet?pool:null,
    verifyWin:verifyComputerVictory,maxMoves:maxComputerVictoryMoves}))
   const stop=attachArena(server.httpServer,postgresPrivate(pool,rules,Date.now,30_000),authenticate)
   let stopPeak
   if(peakEnabled){
    const peaks=peakRooms(pool,rules)
    server.middlewares.use(peakApi(pool,authenticate,peaks.entryCommitted))
    stopPeak=attachArena(server.httpServer,peaks,authenticate,{formal:true})
   }
   const close=()=>{stopPeak?.();stop();owner.release(true);void pool.end()}
   owner.once('error',()=>server.httpServer.close())
   server.httpServer.once('close',close)
   logTraffic(server.httpServer,authenticate,pool)
  }catch(error){owner?.release(true);await pool.end();throw error}
 }
 return {name:'dao-private-pvp',configResolved(config){
  if(config.publicDir)checkPublicAssets(config.publicDir)
  env=loadEnv(config.mode,config.envDir,'VITE_SUPABASE_')
 },
  configureServer:server=>setup(server,server.config.server.host),
  configurePreviewServer:server=>setup(server,server.config.preview.host)}
}


export {gameSession} from './local-game-config.mjs'
