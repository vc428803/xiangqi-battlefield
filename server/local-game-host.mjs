import {attachArena} from './socket.mjs'
import {gameRecords,gameStones} from './game-db.mjs'
import {peakRooms} from './peak-rooms.mjs'
import {peakApi} from './peak-api.mjs'
import {postgresPrivate} from './postgres-private.mjs'
import {recordsApi} from './player-records.mjs'
import {stonesApi} from './spirit-stones.mjs'
import {logTraffic} from './traffic.mjs'
import {listenPeakDraws,marketApi,marketEvents,marketRepository,startMarketWorker} from './auction.mjs'
import {gameWithIncarnation,incarnationApi,requireWorldHost,startIncarnationWorker,worldRepository} from './incarnation.mjs'

// The Vite plugin and isolated end-to-end test attach the same adapters and workers.
export async function bindGameHost(server,{pool,verify,rules,privateOptions,peakOptions,peakOperations,recordScope=true,ownerSignal}){
 const enabled=key=>server.config.define?.['import.meta.env.VITE_'+key]==='"enabled"'
 const http=server.httpServer
 let owner,stopWorld,stopPrivate,stopPeak,stopMarket
 const close=()=>{
  stopWorld?.()
  stopMarket?.()
  stopPeak?.()
  stopPrivate?.()
  owner?.release(true)
 }
 try{
  owner=await pool.connect()
  const {rows:[{owns}]}=await owner.query('select pg_try_advisory_lock(19794031,2) owns')
  if(ownerSignal&&(ownerSignal.aborted||!owns)){
   owner.release(owns)
   return null
  }
  if(!owns)throw Error('另一個服務正在主持私人戰局')
  const world=enabled('WORLD_INCARNATION')?worldRepository(pool):null
  if(world&&(await world.population()).total!==5000)throw Error('固定世界名冊尚未完成隔離初始化')
  const authenticate=world?gameWithIncarnation(verify,world):verify
  const market=enabled('MARKET_AUCTION')?marketRepository(pool):null
  if(market)await market.verifySealedSchema()
  const journey=!!(world&&market&&(await pool.query(`select
   to_regprocedure('dao_market.peak_journey_receipt(uuid,uuid)') is not null as ready`)).rows[0].ready)
  if(world){
   server.middlewares.use(incarnationApi(world,verify))
   stopWorld=startIncarnationWorker(world)
  }
  server.middlewares.use(recordsApi({authenticate,read:(player,mode,cursor)=>gameRecords(pool,player,mode,cursor,recordScope)}))
  server.middlewares.use(stonesApi(authenticate,pool,(db,player,params)=>gameStones(db,player,params,journey)))
  const guard=world?requireWorldHost:undefined
  stopPrivate=attachArena(http,postgresPrivate(pool,rules,Date.now,30_000,guard),authenticate,privateOptions)
  if(enabled('PEAK_REGISTRATION')){
   const peaks=peakRooms(pool,rules,{incarnations:!!world})
   server.middlewares.use(peakApi(pool,authenticate,peaks.entryCommitted,guard,!!world,peakOperations))
   stopPeak=attachArena(http,peaks,authenticate,{...peakOptions,formal:true})
  }
  if(market){
   const events=marketEvents()
   const worker=startMarketWorker(market,events.publish)
   let stopDraws
   stopMarket=()=>{stopDraws?.();worker.close();events.close()}
   stopDraws=await listenPeakDraws(owner,events.publishDraw)
   server.middlewares.use(marketApi(market,authenticate,events,worker.wake))
  }
  owner.once('error',()=>http.close())
  http.once('close',()=>{close();void pool.end()})
  logTraffic(http,verify,pool)
  return {closeStreams:()=>stopMarket?.()}
 }catch(error){
  close()
  await pool.end()
  throw error
 }
}

export const bindLocalGameHost=bindGameHost
