import {readdirSync} from 'node:fs'
import {join} from 'node:path'

export const privateFiles=[
 '.env','.env.*','.npmrc','.pgpass','pgpass.conf','*.{crt,pem,key,pfx,p12,credential,dump}','*.sqlite*',
 '**/{.git,.local-ai,.codex,.codex-attachments,.aws}/**','**/supabase/{.temp,.branches}/**',
 '**/art/{source,reference,local,third-party}/**','**/docs/art-reference/**',
 '**/docs/{art03,art03_1}/*.jpg','**/docs/art03_1/portable/**','**/fixtures/art03_1-local/**',
]

// Vite serves public/ as-is. Inspect its file names before starting the host or a build.
export const publicInformationPages=new Set(['about.html','privacy.html','terms.html'])
const publishedAsset=/^(?:_headers|_redirects|avatars\/[\w-]+\.svg|models\/(?:[\w-]+\/)*[\w-]+\.glb|portraits\/[\w-]+\/[\w-]+\.(?:webp|png)|world\/(?:[\w-]+\/)*[\w-]+\.(?:i16|bits))$/
export function checkPublicAssets(root,folder=''){
 for(const item of readdirSync(join(root,folder),{withFileTypes:true})){
  const path=folder?folder+'/'+item.name:item.name
  if(item.isDirectory())checkPublicAssets(root,path)
  else if(!item.isFile()||(!publishedAsset.test(path)&&!publicInformationPages.has(path)&&path!=='playtest-information.css'))throw Error('Unapproved public asset: '+path)
 }
}
