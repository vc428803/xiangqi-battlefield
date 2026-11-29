// Local-only acceptance host: an isolated disposable database, real Google sign-in.
import {execFileSync} from 'node:child_process'
import {randomBytes} from 'node:crypto'
import {mkdirSync,mkdtempSync,writeFileSync,unlinkSync} from 'node:fs'
import {resolve,join} from 'node:path'
import {createServer as listener} from 'node:net'
import {createServer as vite} from 'vite'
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
let server
try{
 run('createdb',[env.PGDATABASE])
 for(const f of ['supabase/tests/local-auth-stub.sql',...['001_identity','002_geography','003_fixed_sects','004_personal_peak_contests','005_peak_lifecycle'].map(x=>'supabase/migrations/202611290'+x+'.sql'),'tools/backend/peak-acceptance.sql']){
  run('psql',['-X','-w','-v','ON_ERROR_STOP=1','-f',resolve(f)])
 }
 process.env.DAO_PEAK_DATABASE_URL='postgresql://'+env.PGUSER+':'+password+'@127.0.0.1:'+port+'/'+env.PGDATABASE
 process.env.VITE_PEAK_REGISTRATION='enabled'
 server=await vite({server:{host:'127.0.0.1',port:Number(process.env.DAO_PEAK_WEB_PORT??5174),strictPort:true}})
 await server.listen()
 server.printUrls()
 await new Promise(r=>{process.once('SIGINT',r);process.once('SIGTERM',r)})
}finally{await server?.close();run('pg_ctl',['-D',data,'-w','stop'])}
