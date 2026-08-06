import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import path from 'path'

// https://vitejs.dev/config/
export default defineConfig({
  plugins: [react()],
  build: {
    cssCodeSplit: true,
    sourcemap: false,
    chunkSizeWarningLimit: 750,
    rollupOptions: {
      output: {
        manualChunks(id) {
          if (!id.includes("node_modules")) return;

          if (/[\\/]node_modules[\\/](react|react-dom|react-router|react-router-dom)[\\/]/.test(id)) {
            return "vendor-react";
          }

          if (/[\\/]node_modules[\\/](@tanstack[\\/]react-query|axios|zustand)[\\/]/.test(id)) {
            return "vendor-query";
          }

          if (/[\\/]node_modules[\\/]@radix-ui[\\/]/.test(id)) {
            return "vendor-ui";
          }

          if (/[\\/]node_modules[\\/]recharts[\\/]/.test(id)) {
            return "vendor-charts";
          }

          if (/[\\/]node_modules[\\/](react-markdown|remark-|rehype-|micromark|unified)[\\/]/.test(id)) {
            return "vendor-markdown";
          }
        },
      },
    },
  },
  resolve: {
    alias: {
      '@': path.resolve(__dirname, './src'),
    },
  },
  server: {
    host: '0.0.0.0',
    port: 5173,
    proxy: {
      // Host-reachable target: `npm run dev` runs outside the Docker
      // network, so the `backend` container hostname doesn't resolve here.
      // Keeping API calls same-origin (relative /api/v1, proxied) instead of
      // cross-origin is what lets the httpOnly auth cookie work under `npm
      // run dev` the same way it does behind Traefik in Docker/production.
      '/api': {
        target: 'http://localhost:8000',
        changeOrigin: true,
      },
    },
  },
})
