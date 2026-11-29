// Local-only acceptance host: an isolated disposable database, real Google sign-in.
import {execFileSync} from 'node:child_process'
import {randomBytes} from 'node:crypto'
import {mkdirSync,mkdtempSync,writeFileSync,unlinkSync} from 'node:fs'
import {resolve,join} from 'node:path'
import {createServer as listener} from 'node:net'
import {loadEnv} from 'vite'
import {createServer} from 'node:http'
import pg from 'pg'
import {rolldown} from 'rolldown'
import {peakRooms} from '../../server/peak-rooms.mjs'
import {attachArena} from '../../server/socket.mjs'
import {arenaAuthenticator} from '../../server/auth.mjs'
import {peakApi} from '../../server/peak-api.mjs'
import {DatabaseSync} from 'node:sqlite'
import {privateRecords,peakRecords,recordsApi} from '../../server/player-records.mjs'
const root=resolve('.local-ai/peak-acceptance')
mkdirSync(root,{recursive:true})
const dir=mkdtempSync(join(root,'session-')),data=join(dir,'data'),pw=join(dir,'password')
const socket=listener()
await new Promise(r=>socket.listen(0,'127.0.0.1',r))
const port=socket.address().port
await new Promise(r=>socket.close(r))
const password=randomBytes(32).toString('hex')
const env={...process.env,PGHOST:'127.0.0.1',PGPORT:String(port),PGUSER:'dao_peak_local',PGPASSWORD:password,PGDATABASE:'dao_peak_test'}
function run(bin,args){execFileSync(bin,args,{env,stdio:['ignore','inherit','inherit'],windowsHide:true})}
writeFileSync(pw,password,{mode:0o600})
try{run('initdb',['-D',data,'-U',env.PGUSER,'--pwfile='+pw,'--auth=scram-sha-256','--encoding=UTF8','--locale=C'])}finally{unlinkSync(pw)}
run('pg_ctl',['-D',data,'-l',join(dir,'postgres.log'),'-o','-h 127.0.0.1 -p '+port,'-w','start'])
let server,pool,stop,privateDb
try{
 run('createdb',[env.PGDATABASE])
 for(const f of ['supabase/tests/local-auth-stub.sql',...['001_identity','002_geography','003_fixed_sects','004_personal_peak_contests','005_peak_lifecycle','006_peak_validation_policy','007_peak_ruleset','008_capture_ruleset'].map(x=>'supabase/migrations/202611290'+x+'.sql'),'tools/backend/peak-acceptance.sql']){
  run('psql',['-X','-w','-v','ON_ERROR_STOP=1','-f',resolve(f)])
 }
 pool=new pg.Pool({host:'127.0.0.1',port,user:env.PGUSER,password,database:env.PGDATABASE,max:8})
 const bundle=await rolldown({input:'src/game/online/turn.ts',platform:'node'})
 const {output}=await bundle.generate({format:'es'});await bundle.close()
 const rules=await import('data:text/javascript;base64,'+Buffer.from(output[0].code).toString('base64'))
 const authenticate=arenaAuthenticator(loadEnv('development',resolve('.'),'VITE_SUPABASE_'))
 const api=peakApi(pool,authenticate)
 const records=recordsApi({authenticate,peakSource:peakRecords.bind(null,pool),privateSource:(...args)=>{
  privateDb??=new DatabaseSync(resolve('.local-ai/pvp/matches.sqlite'),{readOnly:true})
  return privateRecords(privateDb,...args)
 }})
 server=createServer((req,res)=>records(req,res,()=>api(req,res,()=>{res.writeHead(404);res.end()})))
 stop=attachArena(server,peakRooms(pool,rules),authenticate,{formal:true})
 await new Promise((ok,fail)=>server.once('error',fail).listen(5176,'127.0.0.1',ok))
 console.log('Isolated peak backend ready. Open http://localhost:5173 in peak-acceptance mode.')
 await new Promise(r=>{process.once('SIGINT',r);process.once('SIGTERM',r)})
}finally{stop?.();await server?.close();privateDb?.close();await pool?.end();run('pg_ctl',['-D',data,'-w','stop'])}
