import {readdir,stat,readFile} from 'node:fs/promises'
import {join,relative} from 'node:path'
import {publicInformationPages} from '../../server/web-files.mjs'
const files=[]
async function walk(dir){for(const e of await readdir(dir,{withFileTypes:true})){const p=join(dir,e.name);if(e.isDirectory())await walk(p);else files.push(p)}}
await walk('dist')
if(files.length>20000)throw Error('Pages file count exceeded')
let largest={path:'',bytes:0}
for(const p of files){
 const path=relative('dist',p).replaceAll('\\','/'),bytes=(await stat(p)).size
 if(bytes>largest.bytes)largest={path,bytes}
 if(bytes>25*1024**2||/(^|\/)(fixtures?|tools|supabase|\.env)(\/|$)/i.test(path)||(/\.html$/.test(path)&&path!=='index.html'&&!publicInformationPages.has(path)))throw Error('Unexpected release file: '+path)
 if(!/\.(js|html|json|css|map)$/.test(path))continue
 const body=await readFile(p,'utf8')
 if(/mirror_verified_player|DAO_PEAK_DATABASE_URL|dao_peak_local|dao_acceptance\./.test(body))throw Error('Acceptance backend in release: '+path)
 if(/sb_secret_[A-Za-z0-9_-]{12,}|-----BEGIN [A-Z ]*PRIVATE KEY-----|GOCSPX-[\w-]{12,}|postgres(?:ql)?:\/\/[^\s/]+:[^\s/@]+@/.test(body))throw Error('Credential pattern in '+path)
 for(const token of body.matchAll(/eyJ[\w-]+\.([\w-]+)\.[\w-]+/g)){
  if(Buffer.from(token[1],'base64url').toString().includes('service_role'))throw Error('Privileged JWT in '+path)
 }
}
console.log(JSON.stringify({files:files.length,largest}))
