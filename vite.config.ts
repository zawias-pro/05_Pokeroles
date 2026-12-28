import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

export default defineConfig({
  server: {
    port: 5180,
    host: true,
  },
  preview: {
    port: 5180,
  },
  plugins: [react()],
})
