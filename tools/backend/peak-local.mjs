import {loadEnv} from 'vite'
import {createServer} from 'node:http'
import {resolve} from 'node:path'
import {connectPeakCluster} from './peak-cluster.mjs'
import {rolldown} from 'rolldown'
import {peakRooms} from '../../server/peak-rooms.mjs'
import {attachArena} from '../../server/socket.mjs'
import {arenaAuthenticator} from '../../server/auth.mjs'
import {peakApi} from '../../server/peak-api.mjs'
import {logTraffic} from '../../server/traffic.mjs'
import {postgresRecords,recordsApi} from '../../server/player-records.mjs'
import {gameSession} from '../../server/local-game-config.mjs'
if(gameSession())throw Error('The unified 5173 service owns the verified database. Start that service instead.')
const pool=await connectPeakCluster(resolve('.local-ai/peak-acceptance'),process.env.DAO_PEAK_SESSION)
let server,stop
try{
 const bundle=await rolldown({input:'src/game/online/turn.ts',platform:'node'})
 const {output}=await bundle.generate({format:'es'});await bundle.close()
 const rules=await import('data:text/javascript;base64,'+Buffer.from(output[0].code).toString('base64'))
 const authenticate=arenaAuthenticator(loadEnv('development',resolve('.'),'VITE_SUPABASE_'))
 const peaks=peakRooms(pool,rules)
 const api=peakApi(pool,authenticate,peaks.entryCommitted)
 const records=recordsApi({authenticate,read:postgresRecords.bind(null,pool)})
 server=createServer((req,res)=>records(req,res,()=>api(req,res,()=>{res.writeHead(404);res.end()})))
 await new Promise((ok,fail)=>server.once('error',fail).listen(5176,'127.0.0.1',ok))
 stop=attachArena(server,peaks,authenticate,{formal:true})
 logTraffic(server,authenticate,pool)
 console.log('Isolated peak backend ready. Open http://localhost:5173 in peak-acceptance mode.')
 await new Promise(r=>{process.once('SIGINT',r);process.once('SIGTERM',r)})
}finally{
 stop?.()
 if(server?.listening)await new Promise(done=>server.close(done))
 await pool.end()
}
