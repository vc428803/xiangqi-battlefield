import react from '@vitejs/plugin-react'
import {defineConfig} from 'vitest/config'
import {loadEnv} from 'vite'
import {arenaPlugin,gameSession} from './server/plugin.mjs'
import {peakRouting} from './server/peak-routing.ts'
import {privateFiles} from './server/web-files.mjs'
const headers={
 'X-Content-Type-Options':'nosniff','X-Frame-Options':'DENY',
 'Content-Security-Policy':"frame-ancestors 'none'; object-src 'none'; base-uri 'self'",
 'Referrer-Policy':'no-referrer',
}

export default defineConfig(({command,mode,isPreview})=>{
 const flags=mode==='development'?loadEnv(mode,'.','DAO_LOCAL_PEAK_'):{}
 const routingMode=flags.DAO_LOCAL_PEAK_ACCEPTANCE==='1'?'peak-acceptance':flags.DAO_LOCAL_PEAK_RECORDS==='1'?'peak-records':mode
 const routes=peakRouting(command,routingMode,isPreview)
 const proxy=command==='serve'&&gameSession()?{}:routes
 return {
  plugins:[react(),arenaPlugin()],
  define:mode==='test'?{}:{'import.meta.env.VITE_PEAK_REGISTRATION':JSON.stringify(routes['^/peak/socket$']?'enabled':'closed')},
  server:{watch:{ignored:['**/.local-ai/**']},host:'127.0.0.1',port:5173,strictPort:true,proxy,headers,fs:{strict:true,deny:privateFiles}},
  preview:{headers},
  test:{environment:'jsdom',setupFiles:'./src/test/setup.ts'},
 }
})
