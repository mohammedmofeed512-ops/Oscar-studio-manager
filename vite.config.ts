import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import path from 'path';
import {defineConfig, loadEnv} from 'vite';
import { VitePWA } from 'vite-plugin-pwa';

export default defineConfig(({mode}) => {
  const env = loadEnv(mode, '.', '');
  const cloud = mode === 'cloud';
  return {
    base: cloud ? (env.CLOUD_BASE || '/Oscar-studio-manager/') : '/',
    plugins: [react(), tailwindcss(), ...(cloud ? [VitePWA({
      registerType: 'autoUpdate',
      injectRegister: 'auto',
      manifest: false,
      workbox: {
        globPatterns: ['**/*.{js,css,html,svg,png,ico,woff2,wasm,data,json}'],
        maximumFileSizeToCacheInBytes: 30 * 1024 * 1024,
        navigateFallback: 'index.html',
      },
    })] : [])],
    define: {
      'process.env.GEMINI_API_KEY': JSON.stringify(env.GEMINI_API_KEY),
      ...(cloud ? { 'import.meta.env.VITE_CLOUD': '"1"', 'process.env.SUPER_ADMIN_PASSWORD': 'undefined' } : {}),
    },
    resolve: {
      alias: [
        { find: '@', replacement: path.resolve(__dirname, './src') },
        ...(cloud ? [{ find: /^\.\/pgdb\.js$/, replacement: path.resolve(__dirname, './src/local/pgdb-browser.ts') }] : []),
      ],
    },
    optimizeDeps: { exclude: ['@electric-sql/pglite'] },
    build: cloud ? { outDir: 'dist-cloud', target: 'es2022' } : undefined,
    server: {
      host: '0.0.0.0',
      port: 5000,
      allowedHosts: true,
      hmr: process.env.DISABLE_HMR !== 'true',
      watch: {
        ignored: ['**/.local/**', '**/node_modules/**', '**/studio.db*'],
      },
    },
  };
});
