import react from '@vitejs/plugin-react'
import { defineConfig } from 'vitest/config'
import {loadEnv} from 'vite'
import { arenaPlugin } from './server/plugin.mjs'
import {peakRouting} from './server/peak-routing.ts'

export default defineConfig(({command,mode,isPreview})=>{
 const localFlag=mode==='development'&&loadEnv(mode,'.','DAO_LOCAL_PEAK_').DAO_LOCAL_PEAK_ACCEPTANCE==='1'
 const proxy=peakRouting(command,localFlag?'peak-acceptance':mode,isPreview)
 return {
  plugins: [react(), arenaPlugin()],
  define:mode==='test'?{}:{'import.meta.env.VITE_PEAK_REGISTRATION':JSON.stringify(Object.keys(proxy).length?'enabled':'closed')},
  server: {watch:{ignored:['**/.local-ai/**']},host:'127.0.0.1',port:5173,strictPort:true,proxy,fs:{deny:['.env','.env.*','*.{crt,pem}','**/.git/**','**/.local-ai/**','**/*.sqlite*']}},
  test: {
    environment: 'jsdom',
    setupFiles: './src/test/setup.ts',
  },
 }})

