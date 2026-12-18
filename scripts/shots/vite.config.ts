import { defineConfig } from 'vite';
export default defineConfig({ root: __dirname, publicDir: '../../public', build: { outDir: '/tmp/tapline-shots', emptyOutDir: true }, base: './'});
