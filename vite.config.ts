import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import { fileURLToPath, URL } from 'node:url'

export default defineConfig({
  // Served from the root of https://ssc-sslg.github.io/ (repo SSC-SSLG/ssc-sslg.github.io).
  // If you move it to a repo with any other name, set this to '/<repo-name>/'.
  base: '/',
  plugins: [react()],
  resolve: {
    alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) },
  },
  build: {
    // Keep output compatible with older Android Chrome / iOS Safari.
    target: ['es2020', 'chrome87', 'safari14', 'firefox78'],
  },
})
