import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import { VitePWA } from 'vite-plugin-pwa'

export default defineConfig({
  base: process.env.VITE_BASE_URL || '/tourist-route-optimizer/',
  plugins: [
    react(),
    VitePWA({
      registerType: 'autoUpdate',
      includeAssets: ['*.png', '*.jpg', '*.webp'],
      manifest: {
        name: 'YatraAI — AI Travel Planner for India',
        short_name: 'YatraAI',
        description: 'AI-powered travel planner for cities across India using Search, CSP, Decision Theory & Probabilistic Reasoning',
        theme_color: '#4f46e5',
        background_color: '#ffffff',
        display: 'standalone',
        orientation: 'any',
        start_url: '/tourist-route-optimizer/',
        icons: [
          { src: '/tourist-route-optimizer/icon-192x192.png', sizes: '192x192', type: 'image/png' },
          { src: '/tourist-route-optimizer/icon-512x512.png', sizes: '512x512', type: 'image/png', purpose: 'any maskable' }
        ]
      },
      workbox: {
        globPatterns: ['**/*.{js,css,html,ico,png,svg,webp,woff2}'],
        runtimeCaching: [
          { urlPattern: /^https:\/\/router\.project-osrm\.org\/.*/i, handler: 'NetworkFirst', options: { cacheName: 'osrm-routes', expiration: { maxEntries: 50, maxAgeSeconds: 60 * 60 } } },
          { urlPattern: /^https:\/\/tile\.openstreetmap\.org\/.*/i, handler: 'CacheFirst', options: { cacheName: 'osm-tiles', expiration: { maxEntries: 1000, maxAgeSeconds: 7 * 24 * 60 * 60 }, cacheableResponse: { statuses: [0, 200] } } }
        ]
      }
    })
  ],
  build: {
    rollupOptions: {
      output: {
        manualChunks: {
          'leaflet': ['leaflet', 'react-leaflet'],
          'recharts': ['recharts'],
          'vendor': ['react', 'react-dom', 'react-router-dom'],
        }
      }
    },
    chunkSizeWarningLimit: 1000
  },
  server: {
    port: parseInt(process.env.VITE_PORT || '5173', 10),
    // Allow external tunnel hosts (e.g. *.trycloudflare.com) when sharing a dev server
    allowedHosts: process.env.VITE_ALLOWED_HOSTS ? process.env.VITE_ALLOWED_HOSTS.split(',') : undefined,
    proxy: {
      '/api': { target: process.env.VITE_API_TARGET || 'http://127.0.0.1:8000', changeOrigin: true }
    },
  },
})
