import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import { resolve } from 'node:path'

// Pages: index.html (original prototype, unchanged), tailor.html (tailor mode), supervisor.html (supervisor mode),
// admin.html (admin / owner mode).
export default defineConfig({
  plugins: [react()],
  base: './',
  build: {
    rollupOptions: {
      input: {
        main: resolve(import.meta.dirname, 'index.html'),
        tailor: resolve(import.meta.dirname, 'tailor.html'),
        supervisor: resolve(import.meta.dirname, 'supervisor.html'),
        admin: resolve(import.meta.dirname, 'admin.html'),
      },
    },
  },
  test: { environment: 'node' },
})
