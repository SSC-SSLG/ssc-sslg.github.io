import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import { fileURLToPath, URL } from 'node:url'

export default defineConfig({
  // ⚠️ CHANGE THIS to your GitHub repository name, with slashes on both sides.
  // Example: if your repo is github.com/you/school-attendance, use '/school-attendance/'.
  base: '/qr-attendance/',
  plugins: [react()],
  resolve: {
    alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) },
  },
  build: {
    // Keep output compatible with older Android Chrome / iOS Safari.
    target: ['es2020', 'chrome87', 'safari14', 'firefox78'],
  },
})
