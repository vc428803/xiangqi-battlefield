const project='https://lqdnhtnndsmwwsldbmnn.supabase.co'

export function arenaAuthenticator(env,request=fetch){
 return async token=>{
  if(env.VITE_SUPABASE_URL!==project)return null
  const parts=token.split('.')
  if(parts.length!==3||!parts[2])return null
  let claims
  try{claims=JSON.parse(Buffer.from(parts[1],'base64url'))}catch{return null}
  if(claims?.iss!==project+'/auth/v1'||typeof claims.sub!=='string'||
     claims.role!=='authenticated'||![claims.aud].flat().includes('authenticated')||
     !Number.isSafeInteger(claims.exp)||claims.exp*1000<=Date.now())return null
  const headers={apikey:env.VITE_SUPABASE_PUBLISHABLE_KEY,Authorization:'Bearer '+token}
  const get=path=>request(project+path,{headers,redirect:'error',signal:AbortSignal.timeout(6000)})
  // Auth verifies the signature. Nothing decoded locally can authorize a session.
  const auth=await get('/auth/v1/user')
  if(!auth.ok)return null
  const user=await auth.json()
  if(user.id!==claims.sub||!user.identities?.some(i=>i.provider==='google'))return null
  const profile=await get('/rest/v1/profiles?select=id,display_name&id=eq.'+encodeURIComponent(user.id))
  if(!profile.ok)return null
  const row=(await profile.json())[0]
  if(row?.id!==user.id)return null
  return {id:user.id,name:row.display_name,expires:claims.exp*1000}
 }
}
