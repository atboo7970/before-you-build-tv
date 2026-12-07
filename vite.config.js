import { defineConfig } from 'vite';
import { svelte } from '@sveltejs/vite-plugin-svelte';

// relative base so the same build works on GitHub Pages project sites
export default defineConfig({
  base: './',
  plugins: [svelte()],
  build: {
    target: 'es2020',
    assetsInlineLimit: 0,
    outDir: 'docs',
    emptyOutDir: true,
    rollupOptions: {
      input: {
        main: 'index.html',
        portfolio: 'portfolio/index.html'
      }
    }
  }
});
