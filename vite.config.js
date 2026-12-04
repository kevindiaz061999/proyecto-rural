import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { VitePWA } from 'vite-plugin-pwa';

export default defineConfig({
  plugins: [
    react(),
    VitePWA({
      registerType: 'autoUpdate',
      includeAssets: ['logo.png', 'icon-192.png', 'icon-512.png'],
      manifest: {
        name: 'MEDUCATORS · La academia del futuro',
        short_name: 'MEDUCATORS',
        description: 'Simulacros gratuitos CACES 2027, Ferias y cursos MEDUCATORS.',
        lang: 'es-EC',
        start_url: '/',
        display: 'standalone',
        background_color: '#f3f6fa',
        theme_color: '#034c8c',
        icons: [
          { src: '/icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: '/icon-512.png', sizes: '512x512', type: 'image/png' },
          { src: '/icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' }
        ]
      },
      workbox: {
        navigateFallback: '/index.html',
        globPatterns: ['**/*.{js,css,html,png,svg,woff2}'],
        runtimeCaching: [{
          urlPattern: ({ url }) => url.origin.includes('fonts.g'),
          handler: 'CacheFirst',
          options: { cacheName: 'fonts', expiration: { maxEntries: 20 } }
        }]
      }
    })
  ]
});
