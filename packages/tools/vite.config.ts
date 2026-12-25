import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { federation } from '@module-federation/vite';
import tailwindcss from '@tailwindcss/vite';
import path from 'path';
import { federationDts, sharedFederationConfig, sharedOptimizeDeps } from '../../vite.federation';
import { sentryPlugins } from '../../vite.sentry';

const PORT = 4205;

export default defineConfig({
  envDir: '../../',
  server: {
    port: PORT,
    strictPort: true,
    host: '0.0.0.0',
    cors: true,
  },
  preview: { port: PORT, strictPort: true, host: '0.0.0.0', cors: true },
  build: { target: 'chrome89' },
  optimizeDeps: sharedOptimizeDeps,
  resolve: {
    alias: {
      '@': path.resolve(__dirname, './src'),
    },
  },
  plugins: [
    tailwindcss(),
    federation({
      name: 'tools',
      filename: 'remoteEntry.js',
      exposes: {
        './App': './src/App.tsx',
        './routes': './src/routes.tsx',
        './navigation': './src/navigation.ts',
        './SpoolerWidget': './src/components/SpoolerWidget/SpoolerWidget.tsx',
        './RecordPrintForm': './src/components/RecordPrintForm/RecordPrintForm.tsx',
        './AddSpoolForm': './src/components/AddSpoolForm/AddSpoolForm.tsx',
        './ActiveSpoolCheck': './src/components/ActiveSpoolCheck/ActiveSpoolCheck.tsx',
        './TemplateCheck': './src/components/TemplateCheck/TemplateCheck.tsx',
      },
      shared: sharedFederationConfig,
      dts: federationDts,
    }),
    react(),
    sentryPlugins(),
  ],
});
