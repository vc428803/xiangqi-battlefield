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
run('pg_ctl',['-D',data,'-l',join(dir,'server.log'),'-o','-h 127.0.0.1 -p '+port,'-w','start'])
try{
 const files=['supabase/tests/local-auth-stub.sql','supabase/migrations/202611290001_identity.sql','supabase/migrations/202611290002_geography.sql','supabase/tests/policies.sql']
 files.push('supabase/dev/google-test-access.sql','supabase/tests/google-test-access.sql')
 for(const file of files)run('psql',['-X','-w','-h','127.0.0.1','-p',String(port),'-U','dao_test_admin','-d','postgres','-v','ON_ERROR_STOP=1','-f',resolve(file)])
}finally{run('pg_ctl',['-D',data,'-w','stop'])}
