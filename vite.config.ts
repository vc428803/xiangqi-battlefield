import react from '@vitejs/plugin-react'
import {defineConfig} from 'vitest/config'
import {loadEnv} from 'vite'
import {arenaPlugin,gameSession} from './server/plugin.mjs'
import {privateFiles} from './server/web-files.mjs'
const headers={
 'X-Content-Type-Options':'nosniff','X-Frame-Options':'DENY',
 'Content-Security-Policy':"frame-ancestors 'none'; object-src 'none'; base-uri 'self'",
 'Referrer-Policy':'no-referrer',
}

export default defineConfig(({command,mode,isPreview})=>{
 const flags=mode==='development'?loadEnv(mode,'.','DAO_LOCAL_PEAK_'):{}
 const acceptanceRequested=mode==='peak-acceptance'||flags.DAO_LOCAL_PEAK_ACCEPTANCE==='1'
 const peakEnabled=command==='serve'&&!isPreview&&acceptanceRequested&&Boolean(gameSession())
 return {
  plugins:[react(),arenaPlugin()],
  define:mode==='test'?{}:{'import.meta.env.VITE_PEAK_REGISTRATION':JSON.stringify(peakEnabled?'enabled':'closed')},
  server:{watch:{ignored:['**/.local-ai/**']},host:'127.0.0.1',port:5173,strictPort:true,headers,fs:{strict:true,deny:privateFiles}},
  preview:{headers},
  test:{environment:'jsdom',setupFiles:'./src/test/setup.ts'},
 }
})
