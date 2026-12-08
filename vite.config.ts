import react from '@vitejs/plugin-react'
import {defineConfig} from 'vitest/config'
import {loadEnv} from 'vite'
import {arenaPlugin,gameSession} from './server/plugin.mjs'
import {cloudGameFeatureFlags,cloudGameFeatures,gameFeatureFlags,incarnationLab,unifiedWorldMode,worldMode} from './server/local-game-config.mjs'
import {privateFiles} from './server/web-files.mjs'
const headers={
 'X-Content-Type-Options':'nosniff','X-Frame-Options':'DENY',
 'Content-Security-Policy':"frame-ancestors 'none'; object-src 'none'; base-uri 'self'",
 'Referrer-Policy':'no-referrer',
}

export default defineConfig(({command,mode,isPreview})=>{
 const flags=mode==='development'?loadEnv(mode,'.','DAO_LOCAL_PEAK_'):{}
 const serve=command==='serve'&&!isPreview
 const lab=worldMode(mode)?incarnationLab(undefined,mode===unifiedWorldMode):null
 const featureFlags=mode==='cloud-playtest'&&command==='build'
  ?cloudGameFeatureFlags(cloudGameFeatures())
  :gameFeatureFlags({mode,serve,ready:serve&&Boolean(gameSession(lab?.record)),
   developmentPeak:flags.DAO_LOCAL_PEAK_ACCEPTANCE==='1'})
 return {
  plugins:[react(),arenaPlugin()],
  envPrefix:mode==='guest-release'?[]:'VITE_',
  define:mode==='test'?{}:featureFlags,
  server:{watch:{ignored:['**/.local-ai/**']},host:'127.0.0.1',port:5173,strictPort:true,headers,fs:{strict:true,deny:privateFiles}},
  preview:{headers},
  test:{environment:'jsdom',setupFiles:'./src/test/setup.ts'},
 }
})
