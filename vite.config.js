import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import { resolve } from 'node:path'

// Two pages: index.html (original prototype, unchanged) and tailor.html (tailor mode).
export default defineConfig({
  plugins: [react()],
  base: './',
  build: {
    rollupOptions: {
      input: {
        main: resolve(import.meta.dirname, 'index.html'),
        tailor: resolve(import.meta.dirname, 'tailor.html'),
      },
    },
  },
  test: { environment: 'node' },
})
