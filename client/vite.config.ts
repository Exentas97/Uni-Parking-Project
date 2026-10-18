import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import { fileURLToPath, URL } from 'node:url';

export default defineConfig({
  plugins: [react(), tailwindcss()],
  resolve: {
    alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) },
    // Guarantee a single React instance even when the dep optimizer re-runs.
    dedupe: ['react', 'react-dom'],
  },
  optimizeDeps: { include: ['gsap', 'gsap/ScrollTrigger', 'gsap/MotionPathPlugin', '@gsap/react', 'motion/react'] },
  server: {
    port: 5173,
    // Same-origin API calls in development: cookies and CSRF behave exactly as in production.
    proxy: { '/api': { target: 'http://localhost:4000', changeOrigin: false } },
  },
  build: {
    chunkSizeWarningLimit: 700,
  },
});
