import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { federation } from '@module-federation/vite';
import tailwindcss from '@tailwindcss/vite';
import path from 'path';
import { federationDts, sharedFederationConfig, sharedOptimizeDeps } from '../../vite.federation';
import { sentryPlugins } from '../../vite.sentry';

const PORT = 4204;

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
      name: 'planning',
      filename: 'remoteEntry.js',
      exposes: {
        './App': './src/App.tsx',
        './routes': './src/routes.tsx',
        './navigation': './src/navigation.ts',
        './notificationTargets': './src/notificationTargets.ts',
        './CalendarWidget': './src/components/CalendarWidget/CalendarWidget.tsx',
        './BudgetSummaryWidget': './src/components/BudgetSummaryWidget/BudgetSummaryWidget.tsx',
        './BudgetTransactionsWidget': './src/components/BudgetTransactionsWidget/BudgetTransactionsWidget.tsx',
        './BudgetPlannerWidget': './src/components/BudgetPlannerWidget/BudgetPlannerWidget.tsx',
        './SplitsWidget': './src/components/SplitsWidget/SplitsWidget.tsx',
        './WaitingItems': './src/components/WaitingItems/WaitingItems.tsx',
        './AddEventForm': './src/components/AddEventForm/AddEventForm.tsx',
        './AddExpenseForm': './src/components/AddExpenseForm/AddExpenseForm.tsx',
        './AddSettlementForm': './src/components/AddSettlementForm/AddSettlementForm.tsx',
        './SplitGroupCheck': './src/components/SplitGroupCheck/SplitGroupCheck.tsx',
      },
      shared: sharedFederationConfig,
      dts: federationDts,
    }),
    react(),
    sentryPlugins(),
  ],
});
