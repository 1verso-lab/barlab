import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import { VitePWA } from 'vite-plugin-pwa';

export default defineConfig({
  plugins: [
    react(),
    tailwindcss(),
    VitePWA({
      registerType: 'autoUpdate',
      includeAssets: ['favicon.svg', 'data/vn-rhymes.json', 'data/prompts.json'],
      manifest: {
        name: 'BarLab — Rap Lyric & Brainstorm Studio',
        short_name: 'BarLab',
        description: 'Phòng thu nháp lời rap tối giản phong cách retro: tìm vần tiếng Việt, đếm âm tiết, beat loop, ghi âm nháp và đồng bộ Cloudflare.',
        theme_color: '#141311',
        background_color: '#141311',
        display: 'standalone',
        lang: 'vi',
        icons: [
          {
            src: '/favicon.svg',
            sizes: 'any',
            type: 'image/svg+xml',
            purpose: 'any maskable',
          },
        ],
      },
      workbox: {
        skipWaiting: true,
        clientsClaim: true,
        cleanupOutdatedCaches: true,
        globPatterns: ['**/*.{js,css,html,svg,json,woff2}'],
        runtimeCaching: [
          {
            urlPattern: ({ url }) => url.pathname.startsWith('/api/'),
            handler: 'NetworkOnly',
          },
        ],
      },
    }),
  ],
  server: {
    port: 5173,
  },
  build: {
    outDir: 'dist',
    sourcemap: false,
  },
});
