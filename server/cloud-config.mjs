import {devAuthProject} from './auth.mjs'

export function cloudConfig(env){
 const project=env.VITE_SUPABASE_URL
 const projectRef=/^https:\/\/([a-z0-9]{20})\.supabase\.co$/.exec(project??'')?.[1]
 if(!projectRef||project===devAuthProject||!/^sb_publishable_[A-Za-z0-9_-]+$/.test(env.VITE_SUPABASE_PUBLISHABLE_KEY??''))
  throw Error('A dedicated Supabase project and publishable key are required')

 const origin=env.RENDER_EXTERNAL_URL??env.DAO_CLOUD_ORIGIN
 if(!/^https:\/\/[a-z0-9-]+\.onrender\.com$/.test(origin??''))
  throw Error('An exact Render HTTPS origin is required')
 const port=Number(env.PORT??10000)
 if(!Number.isInteger(port)||port<1||port>65535)throw Error('Invalid listen port')

 const connectionString=env.DAO_CLOUD_DATABASE_URL
 let database
 try{database=new URL(connectionString)}catch{throw Error('Cloud database connection is required')}
 if(database.protocol!=='postgresql:'||database.username!=='dao_cloud_runtime.'+projectRef||
    !/^[a-z0-9.-]+\.pooler\.supabase\.com$/.test(database.hostname)||database.port!=='5432'||
    database.pathname!=='/postgres'||database.search||database.hash||!database.password)
  throw Error('Use the dedicated least-privilege session pooler on port 5432')
 return {
  project,projectRef,origin,port,connectionString,
  ssl:{rejectUnauthorized:true,...(env.DAO_CLOUD_DATABASE_CA?{ca:env.DAO_CLOUD_DATABASE_CA}: {})},
 }
}
