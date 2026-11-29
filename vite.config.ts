import react from '@vitejs/plugin-react'
import {defineConfig} from 'vitest/config'
import {loadEnv} from 'vite'
import {arenaPlugin,gameSession} from './server/plugin.mjs'
import {peakRouting} from './server/peak-routing.ts'

export default defineConfig(({command,mode,isPreview})=>{
 const flags=mode==='development'?loadEnv(mode,'.','DAO_LOCAL_PEAK_'):{}
 const routingMode=flags.DAO_LOCAL_PEAK_ACCEPTANCE==='1'?'peak-acceptance':flags.DAO_LOCAL_PEAK_RECORDS==='1'?'peak-records':mode
 const routes=peakRouting(command,routingMode,isPreview)
 const proxy=command==='serve'&&gameSession()?{}:routes
 return {
  plugins:[react(),arenaPlugin()],
  define:mode==='test'?{}:{'import.meta.env.VITE_PEAK_REGISTRATION':JSON.stringify(routes['^/peak/socket$']?'enabled':'closed')},
  server:{watch:{ignored:['**/.local-ai/**']},host:'127.0.0.1',port:5173,strictPort:true,proxy,fs:{deny:['.env','.env.*','*.{crt,pem}','**/.git/**','**/.local-ai/**','**/*.sqlite*']}},
  test:{environment:'jsdom',setupFiles:'./src/test/setup.ts'},
 }
})
