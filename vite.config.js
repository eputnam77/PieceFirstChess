import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

// https://vite.dev/config/
const __filename = fileURLToPath(import.meta.url)
const __dirname = path.dirname(__filename)

export default defineConfig(({ command }) => ({
  // GitHub Pages serves the site under the repository's name.
  base: command === 'build' ? '/PieceFirstChess/' : '/',
  plugins: [react(), tailwindcss()],
  // The voice worker loads its parts as it needs them.
  worker: { format: 'es' },
  optimizeDeps: { include: ['kokoro-js'] },
  resolve: {
    alias: {
      '@': path.resolve(__dirname, 'src'),
      '@hooks': path.resolve(__dirname, 'src/hooks'),
      '@lib': path.resolve(__dirname, 'src/lib'),
      // Everything written for PieceFirst, as opposed to inherited.
      '@pf': path.resolve(__dirname, 'src/pf'),
      '@context': path.resolve(__dirname, 'src/lib/context'),
      '@pages': path.resolve(__dirname, 'src/pages'),
      '@constants': path.resolve(__dirname, 'src/lib/constants'),
      '@api': path.resolve(__dirname, 'src/services/api'),
      '@query': path.resolve(__dirname, 'src/services/query'),
      '@store': path.resolve(__dirname, 'src/services/store'),
      '@public': path.resolve(__dirname, 'public/images'),
      '@assets': path.resolve(__dirname, 'assets'),
    },
  },
}))
