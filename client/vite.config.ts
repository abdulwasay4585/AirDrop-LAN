import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import basicSsl from '@vitejs/plugin-basic-ssl'
import { VitePWA } from 'vite-plugin-pwa'

// https://vite.dev/config/
export default defineConfig({
  plugins: [
    react(), 
    tailwindcss(), 
    basicSsl(),
    VitePWA({
      registerType: 'autoUpdate',
      includeAssets: ['pwa-icon.svg'],
      manifest: {
        name: 'AirDrop LAN',
        short_name: 'AirDrop',
        description: 'Secure, high-speed, local-network P2P file transfer platform.',
        theme_color: '#4F46E5',
        background_color: '#ffffff',
        display: 'standalone',
        icons: [
          {
            src: 'pwa-icon.svg',
            sizes: '192x192 512x512',
            type: 'image/svg+xml',
            purpose: 'any maskable'
          }
        ]
      }
    })
  ],
  server: {
    proxy: {
      '/api': {
        target: 'http://localhost:3009',
        changeOrigin: true,
      },
      // Ensure Socket.io WebSocket traffic is proxied dynamically to the new Node port!
      '/socket.io': {
        target: 'http://localhost:3009',
        ws: true,
      }
    },
  },
  define: {
    global: 'window',
    'process.env': {}
  }
})
