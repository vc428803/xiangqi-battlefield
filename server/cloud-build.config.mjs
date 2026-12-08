import {defineConfig} from 'vite'

export default defineConfig({
 envDir:false,
 publicDir:false,
 build:{
  ssr:'server/cloud-start.mjs',
  outDir:'.local-ai/cloud-package',
  emptyOutDir:true,
 },
})
