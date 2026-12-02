import react from '@vitejs/plugin-react'
import { defineConfig, loadEnv } from 'vite'

// The browser talks to this dev server only. It forwards /api and /auth to your
// backend, so the backend does not need to allow this address (no CORS changes).
export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), '')
  const target = env.VITE_PROXY_TARGET || 'http://127.0.0.1:8000'
  return {
    plugins: [react()],
    server: {
      port: 5174,
      strictPort: true,
      proxy: { '/api': target, '/auth': target },
    },
  }
})
