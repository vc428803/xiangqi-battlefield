import {describe,expect,it} from 'vitest'
import {devAuthProject} from './auth.mjs'
import {cloudConfig} from './cloud-config.mjs'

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
