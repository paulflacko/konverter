import { defineConfig } from 'vitest/config';
import { VitePWA } from 'vite-plugin-pwa';

export default defineConfig({
  base: process.env.BASE_PATH ?? '/',
  plugins: [
    VitePWA({
      registerType: 'autoUpdate',
      workbox: {
        // Große WASM-Bibliotheken nicht vorab laden, sondern beim ersten Gebrauch cachen
        globIgnores: ['**/*.wasm', 'ocr/**'],
        maximumFileSizeToCacheInBytes: 3 * 1024 * 1024,
        runtimeCaching: [
          {
            urlPattern: ({ url }) => url.pathname.endsWith('.wasm') || url.pathname.includes('/ocr/'),
            handler: 'CacheFirst',
            options: { cacheName: 'wasm', expiration: { maxEntries: 10 } },
          },
        ],
      },
      includeAssets: ['icon-192.png', 'icon-512.png'],
      manifest: {
        name: 'Konverter – Dateien umwandeln',
        short_name: 'Konverter',
        description: 'Bilder, PDFs und mehr im Browser umwandeln – ohne Upload.',
        lang: 'de',
        theme_color: '#8e44ad',
        background_color: '#0f141a',
        display: 'standalone',
        icons: [
          { src: 'icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: 'icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'any maskable' },
        ],
      },
    }),
  ],
  test: { include: ['tests/**/*.test.ts'] },
});
