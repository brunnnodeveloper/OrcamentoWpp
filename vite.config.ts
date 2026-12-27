import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwind from '@tailwindcss/vite'
import { VitePWA } from 'vite-plugin-pwa'

export default defineConfig({
  base: './',
  plugins: [react(), tailwind(), VitePWA({
    registerType: 'autoUpdate',
    includeAssets: ['marca.svg'],
    manifest: {
      id: './',
      name: 'OrcamentoWpp',
      short_name: 'OrcamentoWpp',
      description: 'Orçamentos, recibos e Pix para prestadores de serviço.',
      lang: 'pt-BR',
      start_url: './',
      display: 'standalone',
      theme_color: '#122628',
      background_color: '#f4f6f4',
      icons: [
        { src: 'icone-192.png', sizes: '192x192', type: 'image/png', purpose: 'any' },
        { src: 'icone-512.png', sizes: '512x512', type: 'image/png', purpose: 'any maskable' },
      ],
    },
    workbox: {
      globPatterns: ['**/*.{html,js,css,png,svg}'],
      navigateFallbackDenylist: [/\/demonstracao(?:\/|$)/],
    },
  })],
})
