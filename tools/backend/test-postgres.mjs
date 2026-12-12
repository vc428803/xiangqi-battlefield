import {execFileSync} from 'node:child_process'
import {randomBytes} from 'node:crypto'
import {mkdirSync,mkdtempSync,writeFileSync,unlinkSync} from 'node:fs'
import {resolve,join} from 'node:path'
import {createServer} from 'node:net'
const root=resolve('.local-ai/dao-postgres-tests')
mkdirSync(root,{recursive:true})
const dir=mkdtempSync(join(root,'run-')), data=join(dir,'data'), pw=join(dir,'init.pass')
const socket=createServer()
await new Promise(resolve=>socket.listen(0,'127.0.0.1',resolve))
const port=socket.address().port
await new Promise(resolve=>socket.close(resolve))
const password=randomBytes(32).toString('hex')
const env={SystemRoot:process.env.SystemRoot,PATH:process.env.PATH,TEMP:dir,TMP:dir,PGPASSWORD:password,PGSSLMODE:'disable',PGCLIENTENCODING:'UTF8'}
const run=(bin,args)=>execFileSync(bin,args,{env,cwd:dir,stdio:['ignore','inherit','inherit'],windowsHide:true})
writeFileSync(pw,password,{mode:0o600})
try{run('initdb',['-D',data,'-U','dao_test_admin','--pwfile='+pw,'--auth=scram-sha-256','--encoding=UTF8','--locale=C'])}finally{unlinkSync(pw)}
const smoke=process.argv.includes('--peak-load-smoke')
const load=smoke||process.argv.includes('--peak-load')
// A low-memory initdb default can exhaust buffers during the concurrent test fixtures.
run('pg_ctl',['-D',data,'-l',join(dir,'server.log'),'-o','-h 127.0.0.1 -c max_connections=130 -c shared_buffers=16MB '+(load?'-c shared_preload_libraries=pg_stat_statements ':'')+'-p '+port,'-w','start'])
try{
 const files=['supabase/tests/local-auth-stub.sql','supabase/migrations/202611290001_identity.sql','supabase/migrations/202611290002_geography.sql','supabase/tests/policies.sql']
 files.push('supabase/dev/google-test-access.sql','supabase/tests/google-test-access.sql')
 files.push('supabase/migrations/202611290003_fixed_sects.sql','supabase/tests/fixed-sects.sql')
 for(const file of files)run('psql',['-X','-w','-h','127.0.0.1','-p',String(port),'-U','dao_test_admin','-d','postgres','-v','ON_ERROR_STOP=1','-f',resolve(file)])
 const connection=['-h','127.0.0.1','-p',String(port),'-U','dao_test_admin']
 run('pgbench',[...connection,'-n','-c','100','-j','8','-t','1','-f',resolve('supabase/tests/parallel-sects.sql'),'postgres'])
 const duplicate=join(dir,'multi-tab.sql')
 writeFileSync(duplicate,"begin; select set_config('request.jwt.claim.sub',public.fixture_player(5001)::text,true); set local role authenticated; insert into public.profiles(id,display_name) values(auth.uid(),'多頁弟子') on conflict(id) do nothing; commit;")
 run('pgbench',[...connection,'-n','-c','10','-t','1','-f',duplicate,'postgres'])
 run('psql',[...connection,'-d','postgres','-v','ON_ERROR_STOP=1','-c',`do $$ begin if (select max(member_count)-min(member_count)>1 or sum(member_count)<>101 from public.sect_directory) or (select count(*) from public.audit_logs)<>101 then raise exception 'Concurrent allocation mismatch'; end if; end $$; select name,member_count from public.sect_directory order by id`])
 const psql=(...args)=>run('psql',[...connection,'-X','-w','-d','postgres','-v','ON_ERROR_STOP=1',...args])
 psql('-f',resolve('supabase/migrations/202611290004_personal_peak_contests.sql'))
 psql('-f',resolve('supabase/tests/peak-setup.sql'))
 function peakBench(file,clients,transactions,variable){
  run('pgbench',[...connection,'-n','-c',String(clients),'-j','8','-t',String(transactions),'-D',variable,
   '-f',resolve('supabase/tests/'+file+'.sql'),'postgres'])
 }
 peakBench('peak-register',100,1,'peak=1')
 psql('-c','alter sequence peak_fixture_id restart with 1')
 peakBench('peak-register',50,100,'peak=2')
 psql('-c','call test_close(1);call test_close(2);')
 peakBench('peak-draw',32,1,'pool=1')
 peakBench('peak-draw',32,1,'pool=2')
 psql('-f',resolve('supabase/tests/peak-assert.sql'))
 run('pgbench',[...connection,'-n','-c','32','-j','8','-t','1','-f',resolve('supabase/tests/peak-race.sql'),'postgres'])
 psql('-f',resolve('supabase/tests/peak-race-result.sql'))
 psql('-f',resolve('supabase/migrations/202611290005_peak_lifecycle.sql'))
 psql('-f',resolve('supabase/migrations/202611290006_peak_validation_policy.sql'))
 psql('-f',resolve('supabase/migrations/202611290007_peak_ruleset.sql'))
 psql('-f',resolve('supabase/migrations/202611290008_capture_ruleset.sql'))
 psql('-f',resolve('supabase/migrations/202611290009_unified_game.sql'))
 psql('-f',resolve('supabase/migrations/202611290010_spirit_stones.sql'))
 // The lifecycle suite applies 011 with existing private reward history and an open game.
 run(process.execPath,[resolve('tools/backend/test-peak-lifecycle.mjs'),String(port)])
 const ledgerDump=join(dir,'stones.dump')
 run('pg_dump',[...connection,'-Fc','-f',ledgerDump,'postgres'])
 psql('-c','create database dao_stone_restore template template0')
 run('pg_restore',[...connection,'--exit-on-error','--single-transaction','-d','dao_stone_restore',ledgerDump])
 run('psql',[...connection,'-X','-w','-d','dao_stone_restore','-v','ON_ERROR_STOP=1','-c',
  "do $$ begin if (select count(*) from dao_game.stone_rewards where mode='private')<>22 then raise exception 'Legacy stone history missing after restore'; end if; end $$"])
 psql('-c','create database dao_peak_test template postgres')
 const acceptance=['psql',[...connection,'-X','-w','-d','dao_peak_test','-v','ON_ERROR_STOP=1']]
 for(const f of ['tools/backend/peak-acceptance.sql','supabase/tests/peak-mirror.sql'])run(acceptance[0],[...acceptance[1],'-f',resolve(f)])
 run(process.execPath,[resolve('tools/backend/test-peak-api.mjs'),String(port)])
 psql('-c','create database dao_midnight_test template postgres')
 run(process.execPath,[resolve('tools/backend/peak-midnight.mjs'),String(port)])
 if(load)run(process.execPath,[resolve('tools/backend/peak-load.mjs'),String(port),...(smoke?['--smoke']:[])])
}finally{run('pg_ctl',['-D',data,'-w','stop'])}
