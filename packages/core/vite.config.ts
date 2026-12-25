import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { federation } from '@module-federation/vite';
import { VitePWA } from 'vite-plugin-pwa';
import tailwindcss from '@tailwindcss/vite';
import path from 'path';
import { federationDts, sharedFederationConfig, sharedOptimizeDeps } from '../../vite.federation';
import { sentryPlugins } from '../../vite.sentry';

const PORT = 4200;

export default defineConfig({
  envDir: path.resolve(__dirname, '../../'),
  resolve: {
    alias: {
      '@': path.resolve(__dirname, './src'),
    },
  },
  server: {
    port: PORT,
    strictPort: true,
    host: '0.0.0.0',
    cors: true,
    // The MF dts plugin extracts remote types here (~850 dirs) while the remotes start; watching
    // them leaves the watcher rescanning nonstop, pegs the CPU and slows every request (#219).
    // Nothing imports them at runtime.
    watch: { ignored: ['**/@mf-types/**'] },
    headers: {
      // Set to unsafe-none to completely bypass COOP restrictions on localhost,
      // which eliminates the browser console error regarding window.closed.
      'Cross-Origin-Opener-Policy': 'unsafe-none',
    },
  },
  preview: { port: PORT, strictPort: true, host: '0.0.0.0', cors: true },
  build: { target: 'chrome89' },
  // The grid library loads only in edit mode
  optimizeDeps: { ...sharedOptimizeDeps, include: [...sharedOptimizeDeps.include, 'react-grid-layout'] },
  plugins: [
    tailwindcss(),
    federation({
      name: 'core',
      // No build-time `remotes:` block - the consumer registers them at
      // runtime in src/mf.ts at module load time.
      shared: sharedFederationConfig,
      dts: federationDts,
    }),
    react(),
    VitePWA({
      strategies: 'injectManifest',
      srcDir: 'src',
      filename: 'sw.ts',
      registerType: 'prompt',
      injectRegister: false,
      manifest: false, // Using public/manifest.json directly
      injectManifest: {
        globPatterns: ['**/*.{js,css,html,svg,png,ico,woff,woff2}'],
        maximumFileSizeToCacheInBytes: 4 * 1024 * 1024, // 4MB
      },
      devOptions: {
        enabled: false,
        navigateFallback: 'index.html',
        type: 'module',
      },
    }),
    sentryPlugins(),
  ],
});
