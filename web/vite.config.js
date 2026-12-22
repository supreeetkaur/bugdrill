import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

export default defineConfig({
  plugins: [react()],
  worker: { format: 'es' },
  server: {
    proxy: { '/api': 'http://localhost:8000' }, // while developing, send API requests to Python
    fs: { allow: ['..'] }, // engine.py and the samples are one folder up
  },
})
