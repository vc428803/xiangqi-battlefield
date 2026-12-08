import {buckets,hostTraffic,TrafficBusy} from './traffic.mjs'
export const devAuthProject='https://lqdnhtnndsmwwsldbmnn.supabase.co'
const allowVerifiedUser=()=>true

export class AuthCapacityError extends Error {
 constructor(message,retryAfter=1){super(message);this.retryAfter=retryAfter}
}

export function respondIfLimited(res,error){
 if(!(error instanceof TrafficBusy||error instanceof AuthCapacityError))return false
 res.statusCode=error.status??503
 res.setHeader('Retry-After',String(error.retryAfter??1))
 res.setHeader('Content-Type','application/json')
 res.end(JSON.stringify({code:'TRY_LATER'}))
 return true
}

export function arenaAuthenticator(env,request=fetch,{project=devAuthProject,allowUser=allowVerifiedUser}={}){
 // HTTP and both sockets share this instance. Retain only unfinished verifications.
 const pending=new Map()
 let tokens=32,last=performance.now(),retryAt=0
 const socketSource=buckets(12,2,()=>performance.now())
 const traffic=hostTraffic(authenticate)
 authenticate.identity=verifySession
 return authenticate
 async function authenticate(token,lane='socket',source){
  const user=await verifySession(token,lane,source)
  return user?.name?user:null
 }
 async function verifySession(token,lane='http',source){
  if(env.VITE_SUPABASE_URL!==project||typeof token!=='string'||token.length>8192)return null
  const parts=token.split('.')
  if(parts.length!==3||!parts[2])return null
  let claims
  try{claims=JSON.parse(Buffer.from(parts[1],'base64url'))}catch{return null}
  if(claims?.iss!==project+'/auth/v1'||typeof claims.sub!=='string'||
     claims.role!=='authenticated'||![claims.aud].flat().includes('authenticated')||
     !Number.isSafeInteger(claims.exp)||claims.exp*1000<=Date.now())return null
  if(lane==='socket'&&source)socketSource(source)
  if(pending.has(token))return pending.get(token)
  const now=performance.now()
  if(now<retryAt)throw new AuthCapacityError('登入服務忙碌',Math.ceil((retryAt-now)/1000))
  tokens=Math.min(32,tokens+(now-last)/100);last=now
  // HTTP must leave four burst credits and four verification slots for (re)connecting players.
  if(pending.size>=(lane==='http'?12:16)||tokens<(lane==='http'?5:1))throw new AuthCapacityError('登入查驗忙碌')
  tokens--
  const checking=verify(token,claims)
  pending.set(token,checking)
  try{return await checking}finally{pending.delete(token)}
 }
 async function verify(token,claims){
  const headers={apikey:env.VITE_SUPABASE_PUBLISHABLE_KEY,Authorization:'Bearer '+token}
  async function get(kind,path){
   const start=performance.now()
   let response
   try{
    response=await request(project+path,{headers,redirect:'error',signal:AbortSignal.timeout(6000)})
    if(response.status===429||response.status===408||response.status>=500){
     const header=response.headers?.get('retry-after')
     const seconds=header&&/^\d+$/.test(header)?Number(header):(Date.parse(header??'')-Date.now())/1000
     const wait=Number.isFinite(seconds)?Math.max(1,Math.ceil(seconds)):5
     retryAt=Math.max(retryAt,performance.now()+wait*1000)
     throw new AuthCapacityError('登入服務忙碌',wait)
    }
    return response
   }catch(error){
    if(error instanceof AuthCapacityError)throw error
    retryAt=Math.max(retryAt,performance.now()+5000)
    throw new AuthCapacityError('登入服務暫時無法連線',5)
   }finally{traffic.recordUpstream(kind,response?.ok,performance.now()-start)}
  }
  // Auth verifies the signature. Nothing decoded locally can authorize a session.
  const auth=await get('identity','/auth/v1/user')
  if(!auth.ok)return null
  const user=await auth.json()
  if(user.id!==claims.sub||!user.identities?.some(i=>i.provider==='google')||!await allowUser(user))return null
  const profile=await get('profile','/rest/v1/profiles?select=id,display_name&id=eq.'+encodeURIComponent(user.id))
  if(!profile.ok)return null
  const row=(await profile.json())[0]
  if((row&&row.id!==user.id)||claims.exp*1000<=Date.now())return null
  return {id:user.id,name:row?.display_name??null,expires:claims.exp*1000}
 }
}
