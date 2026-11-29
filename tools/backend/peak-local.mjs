// Local-only acceptance host: an isolated disposable database, real Google sign-in.
import {execFileSync} from 'node:child_process'
import {randomBytes} from 'node:crypto'
import {mkdirSync,mkdtempSync,writeFileSync,unlinkSync} from 'node:fs'
import {resolve,join} from 'node:path'
import {createServer as listener} from 'node:net'
import {build,preview,loadEnv} from 'vite'
import pg from 'pg'
import {rolldown} from 'rolldown'
import {peakRooms} from '../../server/peak-rooms.mjs'
import {attachArena} from '../../server/socket.mjs'
import {arenaAuthenticator} from '../../server/auth.mjs'
import {peakApi} from '../../server/peak-api.mjs'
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
let server,pool,stop
try{
 run('createdb',[env.PGDATABASE])
 for(const f of ['supabase/tests/local-auth-stub.sql',...['001_identity','002_geography','003_fixed_sects','004_personal_peak_contests','005_peak_lifecycle'].map(x=>'supabase/migrations/202611290'+x+'.sql'),'tools/backend/peak-acceptance.sql']){
  run('psql',['-X','-w','-v','ON_ERROR_STOP=1','-f',resolve(f)])
 }
 process.env.VITE_PEAK_REGISTRATION='enabled'
 const outDir=join(dir,'site')
 await build({build:{outDir},logLevel:'warn'})
 pool=new pg.Pool({host:'127.0.0.1',port,user:env.PGUSER,password,database:env.PGDATABASE,max:8})
 const bundle=await rolldown({input:'src/game/online/turn.ts',platform:'node'})
 const {output}=await bundle.generate({format:'es'});await bundle.close()
 const rules=await import('data:text/javascript;base64,'+Buffer.from(output[0].code).toString('base64'))
 const authenticate=arenaAuthenticator(loadEnv('development',resolve('.'),'VITE_SUPABASE_'))
 server=await preview({configFile:false,build:{outDir},preview:{host:'127.0.0.1',port:Number(process.env.DAO_PEAK_WEB_PORT??5174),strictPort:true},
  plugins:[{name:'isolated-peak-acceptance',configurePreviewServer(host){
   host.middlewares.use(peakApi(pool,authenticate))
   stop=attachArena(host.httpServer,peakRooms(pool,rules),authenticate,{formal:true})
  }}]})
 server.printUrls()
 await new Promise(r=>{process.once('SIGINT',r);process.once('SIGTERM',r)})
}finally{stop?.();await server?.close();await pool?.end();run('pg_ctl',['-D',data,'-w','stop'])}
