import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import { VitePWA } from 'vite-plugin-pwa';

export default defineConfig({
  base: '/km-exam/',
  plugins: [
    react(),
    tailwindcss(),
    VitePWA({
      registerType: 'prompt',
      includeAssets: ['pwa-icon.svg'],
      pwaAssets: { config: true, overrideManifestIcons: true },
      manifest: {
        name: 'IKMI Prüfungs-App',
        short_name: 'IKMI Prüfung',
        description: 'Prüfungs-App für Krav-Maga IKMI',
        lang: 'de',
        theme_color: '#192a3d',
        background_color: '#192a3d',
        display: 'standalone',
        start_url: '/km-exam/',
        scope: '/km-exam/',
        icons: [
          {
            src: '/km-exam/pwa-icon.svg',
            sizes: 'any',
            type: 'image/svg+xml',
            purpose: 'any maskable',
          },
        ],
      },
    }),
  ],
});