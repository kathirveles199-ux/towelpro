import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import { resolve } from 'node:path'

// Pages: index.html (one sign-in for everyone: it opens the right mode), tailor.html (tailor mode),
// supervisor.html (supervisor mode), admin.html (owner mode), prototype.html (the original prototype, unchanged).
export default defineConfig({
  plugins: [react()],
  base: './',
  build: {
    rollupOptions: {
      input: {
        main: resolve(import.meta.dirname, 'index.html'),
        prototype: resolve(import.meta.dirname, 'prototype.html'),
        tailor: resolve(import.meta.dirname, 'tailor.html'),
        supervisor: resolve(import.meta.dirname, 'supervisor.html'),
        admin: resolve(import.meta.dirname, 'admin.html'),
      },
    },
  },
  // Development with the server (npm run dev:factory): screens on Vite, /api sent to the local TOWEL PRO server.
  server: { proxy: { '/api': 'http://127.0.0.1:3000' } },
  test: { environment: 'node' },
})
