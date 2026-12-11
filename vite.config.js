import { defineConfig } from 'vite';
const proxy = { '/api/ocr': { target: 'http://127.0.0.1:5182', changeOrigin: true } };
export default defineConfig({ server: { host: '127.0.0.1', port: 5180, strictPort: true, proxy }, preview: { host: '127.0.0.1', port: 5180, strictPort: true, proxy } });
