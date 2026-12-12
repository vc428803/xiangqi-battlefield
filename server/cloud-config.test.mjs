import {describe,expect,it} from 'vitest'
import {devAuthProject} from './auth.mjs'
import {cloudConfig} from './cloud-config.mjs'
import {cloudGameFeatures,cloudGameFeatureFlags} from './local-game-config.mjs'

const ref='isolatedcloudfixture'
const environment={
 VITE_SUPABASE_URL:'https://'+ref+'.supabase.co',
 VITE_SUPABASE_PUBLISHABLE_KEY:'sb_publishable_fixture',
 RENDER_EXTERNAL_URL:'https://dao-fixture.onrender.com',
 DAO_CLOUD_DATABASE_URL:'postgresql://dao_cloud_runtime.'+ref+':fixture@aws-0-ap-northeast-1.pooler.supabase.com:5432/postgres',
}

describe('Cloud private deployment configuration',()=>{
 it('requires SSL verification on a fixed HTTPS origin and a session pool',()=>{
  expect(cloudConfig(environment)).toMatchObject({projectRef:ref,origin:environment.RENDER_EXTERNAL_URL,
   port:10000,ssl:{rejectUnauthorized:true}})
 })
 it('declines the existing development project and missing production configuration',()=>{
  expect(()=>cloudConfig({...environment,VITE_SUPABASE_URL:devAuthProject})).toThrow(/dedicated Supabase/)
  expect(()=>cloudConfig({...environment,RENDER_EXTERNAL_URL:'http://localhost:5173'})).toThrow(/HTTPS origin/)
  expect(()=>cloudConfig({...environment,DAO_CLOUD_DATABASE_URL:undefined})).toThrow(/required/)
 })
 it('requires a runtime role and the same project as the public Auth settings',()=>{
  expect(()=>cloudConfig({...environment,DAO_CLOUD_DATABASE_URL:environment.DAO_CLOUD_DATABASE_URL.replace('dao_cloud_runtime','postgres')}))
   .toThrow(/least-privilege/)
  expect(()=>cloudConfig({...environment,VITE_SUPABASE_URL:'https://anothercloudfixture1.supabase.co'}))
   .toThrow(/least-privilege/)
 })
})

it('publishes the market only on the dedicated playtest after explicit activation',()=>{
 const playtest={RENDER_EXTERNAL_URL:'https://dao-battlefield-playtest.onrender.com',
  VITE_SUPABASE_URL:'https://xpdzspepqouaxtogpfhd.supabase.co'}
 const flag=env=>cloudGameFeatureFlags(cloudGameFeatures(env))['import.meta.env.VITE_MARKET_AUCTION']
 expect(flag(playtest)).toBe('"closed"')
 expect(flag({...playtest,DAO_CLOUD_MARKET:'enabled'})).toBe('"enabled"')
 expect(flag({...playtest,DAO_CLOUD_MARKET:'enabled',IS_PULL_REQUEST:'true'})).toBe('"closed"')
 expect(flag({...playtest,DAO_CLOUD_MARKET:'enabled',VITE_SUPABASE_URL:devAuthProject})).toBe('"closed"')
 expect(()=>flag({...playtest,DAO_CLOUD_MARKET:'enabled',DAO_CLOUD_PEAK:'closed'})).toThrow(/requires mountain battles/)
})

it('leaves cloud computer games on the practice path without requesting stone rewards',()=>{
 const flags=cloudGameFeatureFlags({world:true,peak:true,market:true})
 expect(flags['import.meta.env.VITE_PEAK_REGISTRATION']).toBe('"enabled"')
 expect(flags['import.meta.env.VITE_COMPUTER_STONES']).toBe('"closed"')
})
