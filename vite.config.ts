import react from '@vitejs/plugin-react'
import { defineConfig } from 'vitest/config'
import { arenaPlugin } from './server/plugin.mjs'

export default defineConfig({
  plugins: [react(), arenaPlugin()],
  server: {fs:{deny:['.env','.env.*','*.{crt,pem}','**/.git/**','**/.local-ai/**','**/*.sqlite*']}},
  test: {
    environment: 'jsdom',
    setupFiles: './src/test/setup.ts',
  },
})

