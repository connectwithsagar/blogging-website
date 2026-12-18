import { defineConfig } from 'vite';
export default defineConfig({
  server: { host: '127.0.0.1', proxy: { '/api': { target: 'http://127.0.0.1:4000', changeOrigin: true } } },
  preview: { host: '127.0.0.1', proxy: { '/api': { target: 'http://127.0.0.1:4000', changeOrigin: true } } }
});
