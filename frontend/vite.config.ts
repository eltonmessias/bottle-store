import react from '@vitejs/plugin-react';
import { VitePWA } from 'vite-plugin-pwa';
import { defineConfig } from 'vitest/config';

export default defineConfig({
  plugins: [
    react(),
    VitePWA({
      registerType: 'autoUpdate',
      includeAssets: ['favicon.svg', 'icone.svg'],
      manifest: {
        name: 'Big Brother — Gestão e Vendas',
        short_name: 'Big Brother',
        description: 'Registo de vendas e controlo de stock da Big Brother.',
        lang: 'pt',
        start_url: '/',
        scope: '/',
        display: 'standalone',
        orientation: 'portrait',
        background_color: '#101828',
        theme_color: '#2544e4',
        icons: [
          { src: 'icone.svg', sizes: 'any', type: 'image/svg+xml', purpose: 'any' },
          { src: 'icone.svg', sizes: 'any', type: 'image/svg+xml', purpose: 'maskable' },
        ],
      },
      workbox: {
        // Só os ficheiros da app. Os dados vêm da API e ficam na base local,
        // por isso não se guardam respostas da API em cache do service worker.
        globPatterns: ['**/*.{js,css,html,svg,woff2}'],
        /*
         * A biblioteca do PDF fica de fora da instalacao.
         *
         * Sao perto de 800 KB que so servem para o dono tirar um relatorio,
         * e o `globPatterns` acima arrastava-os para dentro do pacote que
         * TODOS os telemoveis descarregam -- incluindo o do caixa, que nem
         * ve o ecra de Relatorios. A instalacao passava de 800 KB para
         * 1,6 MB, e o carregamento a pedido deixava de servir para nada.
         *
         * O preco e que o primeiro PDF precisa de ligacao. E uma troca
         * justa: tira-se um relatorio uma vez por mes, e abre-se a aplicacao
         * dezenas de vezes por dia.
         */
        globIgnores: [
          '**/jspdf*.js',
          '**/jspdf*.js.map',
          '**/html2canvas-*.js',
          '**/purify*.js',
          '**/index.es-*.js',
        ],
        navigateFallback: '/index.html',
        cleanupOutdatedCaches: true,
      },
    }),
  ],
  server: {
    port: 5173,
  },
  test: {
    environment: 'jsdom',
    // Sem isto o Vitest devolve CSS vazio, e o teste que confere as classes
    // do sistema de desenho contra a folha de estilo não via nada.
    css: true,
    // Vinte ficheiros a correr ao mesmo tempo fazem um ecrã demorar segundos
    // numa máquina ocupada. O limite não é para esconder lentidão real: é
    // para um teste correto não falhar por azar.
    testTimeout: 15000,
    globals: true,
    setupFiles: ['./src/testes/configuracao.ts'],
    include: ['src/**/*.test.{ts,tsx}'],
  },
});
