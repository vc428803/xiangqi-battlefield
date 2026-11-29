import assert from 'node:assert/strict'
import {arenaAuthenticator} from '../../server/auth.mjs'
const origin='https://lqdnhtnndsmwwsldbmnn.supabase.co'
const claims={iss:origin+'/auth/v1',aud:'authenticated',role:'authenticated',sub:'test-player',exp:Math.floor(Date.now()/1000)+60}
const user={id:claims.sub,identities:[{provider:'google'}]}
const env={VITE_SUPABASE_URL:origin}
async function check(change={},auth=user,profiles=[{id:user.id}],verified=true){
 const fn=arenaAuthenticator(env,async url=>({ok:verified,json:async()=>url.endsWith('/user')?auth:profiles}))
 return fn('test.'+Buffer.from(JSON.stringify({...claims,...change})).toString('base64url')+'.fixture')
}
assert.equal((await check()).id,user.id)
for(const bad of [{iss:'other'},{sub:'another'},{aud:'other'},{role:'anon'},{exp:1}])assert.equal(await check(bad),null)
assert.equal(await check({},user,[],false),null)
assert.equal(await check({},user,[]),null)
assert.equal(await check({},{...user,identities:[]}),null)
console.log('Auth claims, upstream rejection, identity binding and profile checks passed (isolated responses).')
