import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'
import { apiLocale } from './dev/apiLocale'

export default defineConfig({
  plugins: [react(), tailwindcss(), apiLocale()],
  server: { host: true },
  test: { environment: 'node', include: ['tests/**/*.test.ts'] }
} as any)
