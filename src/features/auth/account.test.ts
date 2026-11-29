import {describe,it,expect,vi} from 'vitest'
import {accountStore,type Gateway} from './account'
import {validName} from '../profile/profile'
import {territoryAccess} from '../sect/membership'
function fixture(){
 let changed=(id:string|null)=>{void id}
 const api={subscribe:(listener:typeof changed)=>{changed=listener;return ()=>{}},restore:vi.fn<Gateway['restore']>().mockResolvedValue('player-a'),
  load:vi.fn<Gateway['load']>().mockResolvedValue({profile:null,membership:null}),save:vi.fn<Gateway['save']>().mockResolvedValue(undefined),
  login:vi.fn<Gateway['login']>().mockResolvedValue(undefined),logout:vi.fn<Gateway['logout']>().mockResolvedValue(undefined)}
 const model=accountStore(api)
 return {api,model,state:model.store.getState,event:(id:string|null)=>changed(id)}
}
const tick=()=>new Promise(resolve=>setTimeout(resolve,0))
describe('Dao player account',()=>{
 it('shows loading until restoration and ignores late profile reads after switching players',async()=>{
  const f=fixture()
  let finishA=()=>{}
  f.api.load.mockImplementation(id=>id==='player-a'
   ?new Promise(resolve=>{finishA=()=>resolve({profile:{display_name:'測試甲',avatar_url:null},membership:null})})
   :Promise.resolve({profile:{display_name:'測試乙',avatar_url:null},membership:null}))
  f.model.start()
  expect(f.state()).toMatchObject({phase:'loading',profile:null})
  await tick()
  f.event(null)
  expect(f.state()).toMatchObject({phase:'guest',id:null,profile:null})
  f.event('player-b')
  await tick()
  finishA();await tick()
  expect(f.state()).toMatchObject({phase:'ready',id:'player-b',profile:{display_name:'測試乙'}})
  expect(f.api.load.mock.calls).toEqual([['player-a'],['player-b']])
 })
 it('permits offline guests and separates rehearsal from online territory authority',()=>{
  const m=accountStore(null);m.start();expect(m.connected).toBe(false);expect(m.store.getState().id).toBeNull()
  expect(territoryAccess(null,null)).toContain('訪客');expect(territoryAccess('player-a',null)).toContain('尚無宗門')
 })
 it('validates names and rejects email addresses',()=>{
  for(const s of ['青泉','Dao27','山'.repeat(16)])expect(validName(s)).toBe(true)
  for(const s of ['山',' ','a@b.co','松/柏','x'.repeat(17)])expect(validName(s)).toBe(false)
 })
 it('restores the provider identity without creating a profile or sect',async()=>{
  const f=fixture();f.model.start();await tick()
  expect(f.state()).toMatchObject({id:'player-a',phase:'new',membership:null});expect(f.api.save).not.toHaveBeenCalled()
 })
 it('guards concurrent profile creation and reuses the stored profile upon refresh',async()=>{
  const f=fixture();f.model.start();await tick()
  f.api.load.mockResolvedValue({profile:{display_name:'青泉',avatar_url:null},membership:null})
  await Promise.all([f.model.create('青泉',null),f.model.create('青泉',null)])
  f.event('player-a');await f.model.create('新名',null)
  expect(f.api.save).toHaveBeenCalledTimes(1);expect(f.state()).toMatchObject({phase:'ready',profile:{display_name:'青泉'}})
 })
 it('clears a session on expiration even with an outstanding profile request',async()=>{
  const f=fixture();let complete:()=>void=()=>{}
  f.api.load.mockImplementation(()=>new Promise(resolve=>{complete=()=>resolve({membership:null,profile:{display_name:'舊名',avatar_url:null}})}))
  f.model.start();await tick();f.event(null);complete();await tick()
  expect(f.state()).toMatchObject({id:null,phase:'guest',profile:null})
 })
 it('signs out locally and handles OAuth failure without exposing provider details',async()=>{
  const f=fixture();f.model.start();await tick();f.api.login.mockRejectedValue(Error('private diagnostic'))
  await f.model.login();expect(f.state().message).not.toContain('private');expect(f.state().message).toContain('Google')
  await f.model.logout();expect(f.api.logout).toHaveBeenCalledOnce();expect(f.state().phase).toBe('guest')
 })
 it('recovers profile reads without mistakenly onboarding a returning player',async()=>{
  const f=fixture();f.api.load.mockRejectedValueOnce(Error());f.model.start();await tick();expect(f.state().phase).toBe('error')
  await f.model.retry();expect(f.state().phase).toBe('new')
 })
})
