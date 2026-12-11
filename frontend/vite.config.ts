import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'

export default defineConfig({
  plugins: [react(), tailwindcss()],
  server: {
    proxy: {
      '/api': {
        target: process.env.STAFF_API_ORIGIN || 'http://localhost:3000',
        changeOrigin: true,
        configure(proxy) {
          // The development proxy submits to the same origin as the Docker app.
          proxy.on('proxyReq', (request) => {
            if (request.getHeader('origin')) {
              request.setHeader('origin', process.env.STAFF_API_ORIGIN || 'http://localhost:3000')
            }
          })
        },
      },
      '/healthz': process.env.STAFF_API_ORIGIN || 'http://localhost:3000',
    },
  },
  build: {
    rollupOptions: {
      output: {
        manualChunks: { charts: ['recharts'], vendor: ['react', 'react-dom', 'react-router-dom'] },
      },
    },
  },
})
