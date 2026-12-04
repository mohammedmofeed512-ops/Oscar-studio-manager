import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import path from 'path';
import {defineConfig, loadEnv} from 'vite';
import { VitePWA } from 'vite-plugin-pwa';
import fs from 'fs';

// version shown in the app: package.json version + build stamp
const pkg = JSON.parse(fs.readFileSync(new URL('./package.json', import.meta.url), 'utf8'));
const stamp = new Date().toISOString().slice(0, 16).replace(/[-:T]/g, '').replace(/^(\d{8})(\d{4})$/, '$1.$2');
const APP_VERSION = `${pkg.version} (${stamp})`;
const versionFile = () => ({
  name: 'oscar-version-file',
  generateBundle(this: any) { this.emitFile({ type: 'asset', fileName: 'version.json', source: JSON.stringify({ version: APP_VERSION }) }); },
});

export default defineConfig(({mode}) => {
  const env = loadEnv(mode, '.', '');
  const cloud = mode === 'cloud';
  return {
    base: cloud ? (env.CLOUD_BASE || '/Oscar-studio-manager/') : '/',
    plugins: [react(), tailwindcss(), versionFile(), ...(cloud ? [VitePWA({
      registerType: 'autoUpdate',
      injectRegister: 'auto',
      manifest: false,
      workbox: {
        globPatterns: ['**/*.{js,css,html,svg,png,ico,woff2,wasm,data}', 'manifest.json'],
        maximumFileSizeToCacheInBytes: 30 * 1024 * 1024,
        navigateFallback: 'index.html',
      },
    })] : [])],
    define: {
      'process.env.GEMINI_API_KEY': JSON.stringify(env.GEMINI_API_KEY),
      __APP_VERSION__: JSON.stringify(APP_VERSION),
      ...(cloud ? { 'import.meta.env.VITE_CLOUD': '"1"', 'process.env.SUPER_ADMIN_PASSWORD': 'undefined' } : {}),
    },
    resolve: {
      alias: [
        { find: '@', replacement: path.resolve(__dirname, './src') },
        ...(cloud ? [{ find: /^\.\/pgdb\.js$/, replacement: path.resolve(__dirname, './src/local/pgdb-browser.ts') }] : []),
      ],
    },
    optimizeDeps: { exclude: ['@electric-sql/pglite'] },
    worker: { format: 'es' },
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
