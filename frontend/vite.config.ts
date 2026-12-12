import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

export default defineConfig({
  plugins: [react()],
  base: './',
  build: { chunkSizeWarningLimit: 900 },
  server: {
    port: 5173,
    // Forward API calls to the ASP.NET Core backend during development.
    proxy: { '/api': 'http://localhost:5080' },
    // Allow importing the shared seed file from ../backend for demo mode.
    fs: { allow: ['..'] },
  },
})
