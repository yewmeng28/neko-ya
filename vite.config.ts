import { configDefaults, defineConfig } from 'vitest/config';

// Relative base so the build works under any GitHub Pages project path.
export default defineConfig({
  base: './',
  // Phaser alone is about 1.2 MB; supabase-js adds about 230 kB. A known cost, not a surprise (see docs/CLOUD.md).
  build: { chunkSizeWarningLimit: 1800 },
  // .preview/ is local scratch space (git-ignored): never pick up tests copied in there.
  test: { exclude: [...configDefaults.exclude, '.preview/**'] },
});
