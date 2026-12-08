import {describe,expect,it,vi} from 'vitest'
import {arenaAuthenticator,AuthCapacityError} from './auth.mjs'
import {hostTraffic} from './traffic.mjs'

const origin='https://lqdnhtnndsmwwsldbmnn.supabase.co'
const env={VITE_SUPABASE_URL:origin}
function fixture(signature){
 const claims={iss:origin+'/auth/v1',aud:'authenticated',role:'authenticated',sub:'member',exp:Math.floor(Date.now()/1000)+60}
 return 'test.'+Buffer.from(JSON.stringify(claims)).toString('base64url')+'.'+signature
}
const ok=body=>({ok:true,json:async()=>body})
const identity=ok({id:'member',identities:[{provider:'google'}]})
describe('upstream session verification',()=>{
 it('allows verified Google accounts to reach world onboarding before a profile exists',async()=>{
  const auth=arenaAuthenticator(env,vi.fn(async url=>url.endsWith('/auth/v1/user')?identity:ok([])))
  expect(await auth.identity(fixture('new-google'))).toMatchObject({id:'member',name:null})
  expect(await auth(fixture('new-google'))).toBeNull()
 })
 it('shares only an unfinished check, then revalidates the token on the next request',async()=>{
  let resume
  const upstream=vi.fn().mockImplementationOnce(()=>new Promise(resolve=>{resume=resolve}))
   .mockResolvedValueOnce(ok([{id:'member',display_name:'修士'}])).mockResolvedValueOnce({ok:false})
  const auth=arenaAuthenticator(env,upstream),token=fixture('one')
  const first=auth(token),second=auth(token)
  expect(upstream).toHaveBeenCalledTimes(1)
  resume(identity)
  const players=await Promise.all([first,second])
  expect(players[0].id).toBe('member')
  expect(players[1]).toEqual(players[0])
  expect(await auth(token)).toBeNull()
  expect(upstream).toHaveBeenCalledTimes(3)
 })
 it('limits concurrent upstream checks and releases slots after rejection',async()=>{
  let finish
  const blocked=new Promise(resolve=>{finish=resolve})
  const upstream=vi.fn(()=>blocked),auth=arenaAuthenticator(env,upstream)
  const pending=Array.from({length:16},(_,i)=>auth(fixture('check'+i)))
  await expect(auth(fixture('next'))).rejects.toBeInstanceOf(AuthCapacityError)
  expect(upstream).toHaveBeenCalledTimes(16)
  finish({ok:false})
  await Promise.all(pending)
  expect(await auth(fixture('next'))).toBeNull()
 })
 it('rejects oversized credentials locally',async()=>{
  const upstream=vi.fn(),auth=arenaAuthenticator(env,upstream)
  expect(await auth(fixture('x'.repeat(8192)))).toBeNull()
  expect(upstream).not.toHaveBeenCalled()
 })
 it('retains verification capacity for reconnects while HTTP checks are pending',async()=>{
  const released=[]
  const upstream=vi.fn(()=>new Promise(resolve=>released.push(resolve)))
  const auth=arenaAuthenticator(env,upstream)
  const pending=Array.from({length:12},(_,i)=>auth(fixture('http'+i),'http'))
  await expect(auth(fixture('http-extra'),'http')).rejects.toBeInstanceOf(AuthCapacityError)
  const ws=auth(fixture('ws'),'socket','peer')
  expect(upstream).toHaveBeenCalledTimes(13)
  for(const finish of released)finish({ok:false})
  await Promise.all([...pending,ws])
 })
 it('observes an upstream cooldown across both transports, then resumes normal verification',async()=>{
  let now=100
  const clock=vi.spyOn(performance,'now').mockImplementation(()=>now)
  try{
   const upstream=vi.fn().mockResolvedValueOnce({ok:false,status:429,headers:{get:()=> '12'}})
    .mockResolvedValueOnce(identity).mockResolvedValueOnce(ok([{id:'member',display_name:'修士'}]))
   const auth=arenaAuthenticator(env,upstream)
   await expect(auth(fixture('first'),'http')).rejects.toMatchObject({retryAfter:12})
   now+=11000
   await expect(auth(fixture('reconnect'),'socket','peer')).rejects.toMatchObject({retryAfter:1})
   expect(upstream).toHaveBeenCalledOnce()
   now+=1000
   expect((await auth(fixture('reconnect'),'socket','peer')).id).toBe('member')
   expect(hostTraffic(auth).metrics().upstream).toMatchObject({identity:{requests:2,failed:1},profile:{requests:1,failed:0}})
  }finally{clock.mockRestore()}
 })
})
