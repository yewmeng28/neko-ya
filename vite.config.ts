import { defineConfig } from 'vite';

// Relative base so the build works under any GitHub Pages project path.
export default defineConfig({
  base: './',
  build: { chunkSizeWarningLimit: 1500 },
});
