// Explicit provisioning for a fresh isolated environment, never invoked by the application.
import {execFileSync} from 'node:child_process'
import {mkdirSync,mkdtempSync,writeFileSync,unlinkSync} from 'node:fs'
import {resolve,basename,join} from 'node:path'
import {createServer as listener} from 'node:net'
import {fileURLToPath} from 'node:url'
const project=fileURLToPath(new URL('../../',import.meta.url))
const password=process.env.PGPASSWORD
if(!password||/[\r\n]/.test(password))throw Error('Supply a local cluster credential in the process environment before provisioning')
const root=resolve('.local-ai/peak-acceptance')
mkdirSync(root,{recursive:true})
const dir=mkdtempSync(join(root,'session-')),data=join(dir,'data')
const socket=listener()
await new Promise(r=>socket.listen(0,'127.0.0.1',r))
const port=socket.address().port
await new Promise(r=>socket.close(r))
const env={...process.env,PGHOST:'127.0.0.1',PGPORT:String(port),PGUSER:'dao_peak_local',PGPASSWORD:password,PGDATABASE:'dao_peak_test'}
function run(bin,args){execFileSync(bin,args,{env,stdio:['ignore','inherit','inherit'],windowsHide:true})}
const pw=join(dir,'init.pass')
writeFileSync(pw,password,{mode:0o600,flag:'wx'})
try{run('initdb',['-D',data,'-U',env.PGUSER,'--pwfile='+pw,'--auth=scram-sha-256','--encoding=UTF8','--locale=C'])}
finally{unlinkSync(pw)}
run('pg_ctl',['-D',data,'-l',join(dir,'postgres.log'),'-o','-h 127.0.0.1 -p '+port,'-w','start'])
try{
 run('createdb',[env.PGDATABASE])
 for(const f of ['supabase/tests/local-auth-stub.sql',...['001_identity','002_geography','003_fixed_sects','004_personal_peak_contests','005_peak_lifecycle','006_peak_validation_policy','007_peak_ruleset','008_capture_ruleset','009_unified_game','010_spirit_stones','011_peak_only_stones'].map(x=>'supabase/migrations/202611290'+x+'.sql'),'supabase/migrations/202612130001_peak_rewards_require_play.sql','tools/backend/peak-acceptance.sql']){
  run('psql',['-X','-w','-v','ON_ERROR_STOP=1','-f',resolve(project,f)])
 }
 console.log('Provisioned local cluster '+basename(dir)+'. Game host activation and runtime role provisioning are separate operator steps.')
}catch(error){
 run('pg_ctl',['-D',data,'-w','stop'])
 throw error
}
